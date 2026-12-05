import json
from datetime import date

import pytest

from pipeline import io as pio
from pipeline.fetch import split_year_ranges
from pipeline.media import MovieAdapter


def raw_movie(**over):
    crew = [
        {"id": 1, "name": "Lana Wachowski", "job": "Director"},
        {"id": 2, "name": "Lilly Wachowski", "job": "Director"},
        {"id": 3, "name": "Bill Pope", "job": "Director of Photography"},
    ]
    orders = [5, 0, 13, 2, 9, 1, 11, 3, 7, 12, 4, 8, 6, 10]
    cast = [{"id": 100 + o, "name": f"Actor {o}", "order": o} for o in orders]
    raw = {
        "id": 603,
        "title": "The Matrix",
        "original_title": "The Matrix",
        "release_date": "1999-03-31",
        "runtime": 136,
        "original_language": "en",
        "genres": [{"id": 28, "name": "Action"}, {"id": 878, "name": "Science Fiction"}],
        "overview": "A hacker learns the truth.",
        "keywords": {"keywords": [{"id": 1, "name": "simulated reality"}, {"id": 2, "name": "hacker"}]},
        "credits": {"cast": cast, "crew": crew},
        "poster_path": "/p.jpg",
        "vote_average": 8.2,
        "vote_count": 25000,
        "popularity": 80.5,
        "adult": False,
    }
    raw.update(over)
    return raw


def test_split_year_ranges_bisects_until_under_cap():
    counts = {y: 400 for y in range(1900, 2027)}  # 50,800 total
    count = lambda a, b: sum(counts[y] for y in range(a, b + 1))
    ranges = split_year_ranges(count, 1900, 2026, cap=9500)
    assert all(count(a, b) <= 9500 for a, b in ranges)
    assert ranges[0][0] == 1900 and ranges[-1][1] == 2026
    assert all(ranges[i][1] + 1 == ranges[i + 1][0] for i in range(len(ranges) - 1))


def test_split_year_ranges_single_year_over_cap_is_kept():
    ranges = split_year_ranges(lambda a, b: 20000, 2020, 2020, cap=9500)
    assert ranges == [(2020, 2020)]


def test_normalise_movie_extracts_directors_and_top10_cast():
    film = MovieAdapter().normalise(raw_movie())
    assert [d["name"] for d in film["directors"]] == ["Lana Wachowski", "Lilly Wachowski"]
    assert len(film["cast"]) == 10
    assert [c["order"] for c in film["cast"]] == list(range(10))
    assert film["year"] == 1999 and film["genres"] == ["Action", "Science Fiction"]
    assert film["keywords"] == ["simulated reality", "hacker"]
    assert film["poster"] == "/p.jpg" and film["language"] == "en"


def test_keep_rejects_short_standup_future_and_missing_year():
    a = MovieAdapter()
    today = date(2026, 12, 4)
    assert a.keep(a.normalise(raw_movie(runtime=45)), today) == (False, "short")
    standup = raw_movie(keywords={"keywords": [{"id": 9716, "name": "stand-up comedy"}]})
    assert a.keep(a.normalise(standup), today) == (False, "standup")
    assert a.keep(a.normalise(raw_movie(release_date="2027-01-10")), today) == (False, "unreleased")
    assert a.keep(a.normalise(raw_movie(release_date="")), today) == (False, "no_year")
    assert a.keep(a.normalise(raw_movie()), today) == (True, "")


def test_keep_allows_unknown_runtime():
    a = MovieAdapter()
    assert a.keep(a.normalise(raw_movie(runtime=0)), date(2026, 12, 4)) == (True, "")


def test_atomic_write_leaves_no_partial_file(tmp_path, monkeypatch):
    target = tmp_path / "x.json"

    def boom(obj, fh, **kw):
        fh.write('{"partial":')
        raise RuntimeError("disk full")

    monkeypatch.setattr(pio.json, "dump", boom)
    with pytest.raises(RuntimeError):
        pio.write_json_atomic(target, {"a": 1})
    assert not target.exists()
    assert list(tmp_path.iterdir()) == []


def test_atomic_write_roundtrip(tmp_path):
    target = tmp_path / "sub" / "x.json"
    pio.write_json_atomic(target, {"a": [1, 2]})
    assert pio.read_json(target) == {"a": [1, 2]}
    assert json.loads(target.read_text(encoding="utf-8")) == {"a": [1, 2]}


class FakeClient:
    def __init__(self, fail_ids=(), interrupt_id=None):
        self.fail_ids = set(fail_ids)
        self.interrupt_id = interrupt_id
        self.calls = 0

    def get(self, path, **params):
        self.calls += 1
        i = int(path.rsplit("/", 1)[1])
        if i == self.interrupt_id:
            raise KeyboardInterrupt
        if i in self.fail_ids:
            raise RuntimeError(f"TMDB request failed after retries: {path}")
        return {"id": i}


def test_fetch_details_counts_persistent_failures_and_continues(tmp_path, monkeypatch):
    from pipeline import config, fetch

    monkeypatch.setattr(config, "cache_dir", lambda media: tmp_path / media)
    client = FakeClient(fail_ids={2})
    stats = fetch.fetch_details(client, MovieAdapter(), [1, 2, 3], refresh=False, workers=2)
    assert stats["failed"] == 1 and stats["fetched"] == 2
    assert sorted(p.name for p in (tmp_path / "movie" / "tmdb").iterdir()) == ["1.json", "3.json"]


def test_fetch_details_ctrl_c_cancels_queued_requests(tmp_path, monkeypatch):
    from pipeline import config, fetch

    monkeypatch.setattr(config, "cache_dir", lambda media: tmp_path / media)
    client = FakeClient(interrupt_id=1)
    with pytest.raises(KeyboardInterrupt):
        fetch.fetch_details(client, MovieAdapter(), list(range(1, 200)), refresh=False, workers=1)
    assert client.calls < 20  # queued work was cancelled, not drained
