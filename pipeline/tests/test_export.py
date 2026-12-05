import json

import numpy as np
import pytest

from pipeline import export as ex

GENRES = ["Action", "Drama", "Horror", "Comedy"]


def fixture(n=30):
    films = []
    for i in range(n):
        films.append({
            "id": 1000 + i,
            "title": f"Film {i}",
            "original_title": f"Film {i}",
            "year": 1960 + i,
            "release_date": f"{1960 + i}-01-01",
            "runtime": 90 + i,
            "language": "en",
            "genres": [GENRES[i % 4], GENRES[(i + 1) % 4]] if i % 3 else [GENRES[i % 4]],
            "overview": f"Overview {i}",
            "keywords": [],
            "directors": [{"id": 1, "name": "Dee"}] if i % 2 else [],
            "cast": [{"id": 50 + i, "name": f"P{i}", "order": 0}],
            "poster": f"/p{i}.jpg" if i % 5 else "",
            "vote_average": 5 + (i % 10) * 0.4,
            "vote_count": 300 + i * 100,
            "popularity": 1.0,
        })
    layout = {
        "xy": [[i * 10.0, 1000 - i * 10.0] for i in range(n)],
        "cluster": [i % 3 for i in range(n)],
        "clusters": [{"name": f"C{c}", "x": 1.0, "y": 2.0} for c in range(3)],
    }
    nb_idx = np.array([[(i + j + 1) % n for j in range(20)] for i in range(n)], dtype=np.int32)
    nb_sim = np.tile(np.linspace(0.9, 0.5, 20, dtype=np.float32), (n, 1))
    people = {"directors": [{"id": 1, "name": "Dee", "films": [1, 3]}], "actors": []}
    q = np.zeros((n, 64), dtype=np.int8)
    return films, layout, nb_idx, nb_sim, people, q


def run_export(tmp_path, **kw):
    films, layout, nb_idx, nb_sim, people, q = fixture()
    kw.setdefault("built", "2026-12-05T00:00:00Z")
    return ex.export("movie", films, layout, nb_idx, nb_sim, people, q, 0.01, out=tmp_path, **kw), films


def test_export_schema_roundtrip(tmp_path):
    _, films = run_export(tmp_path)
    m = json.loads((tmp_path / "map.json").read_text(encoding="utf-8"))
    assert m["v"] == 1 and m["media"] == "movie" and m["count"] == 30
    for col, values in m["films"].items():
        assert len(values) == 30, col
    for i, f in enumerate(films):
        decoded = [g for b, g in enumerate(m["genres"]) if m["films"]["genres"][i] >> b & 1]
        assert sorted(decoded) == sorted(f["genres"])
    assert m["films"]["rating"][0] == 50
    assert "poster" not in m["films"]  # posters live in details (keeps first paint small)
    assert m["films"]["director"][1] == "Dee" and m["films"]["director"][0] == ""
    assert all(0 <= s <= 1 for s in m["films"]["size"])
    d0 = json.loads((tmp_path / "details" / "00.json").read_text(encoding="utf-8"))
    assert list(d0) == ["0"]
    assert d0["0"]["tmdbId"] == 1000 and len(d0["0"]["neighbours"]) == 20
    assert d0["0"]["genres"] == films[0]["genres"]  # TMDB order, not alphabetical
    assert d0["0"]["poster"] == ""
    d1 = json.loads((tmp_path / "details" / "01.json").read_text(encoding="utf-8"))
    assert d1["1"]["poster"] == "/p1.jpg"
    assert all(0 <= j < 30 for j in d0["0"]["neighbours"])
    assert (tmp_path / "vectors.bin").exists()
    assert json.loads((tmp_path / "people.json").read_text())["directors"][0]["name"] == "Dee"
    assert json.loads((tmp_path / "locations.json").read_text()) == {}


def test_gem_thresholds_are_percentiles():
    g = ex.gem_thresholds(list(range(1, 101)), list(range(1, 101)))
    assert g == {"minRating": 8.5, "maxVotes": 35}


def gem_film(**over):
    base = {"genres": ["Drama"], "keywords": [], "year": 1990, "vote_count": 300}
    base.update(over)
    return base


def test_gem_eligible_rules():
    assert ex.gem_eligible(gem_film(), build_year=2026)
    assert not ex.gem_eligible(gem_film(vote_count=120), build_year=2026)  # too few votes to trust the rating
    assert not ex.gem_eligible(gem_film(year=2025), build_year=2026)  # too new, rating not settled
    assert not ex.gem_eligible(gem_film(genres=["Music", "Documentary"]), build_year=2026)  # concert film
    assert not ex.gem_eligible(gem_film(keywords=["Concert Film"]), build_year=2026)
    assert not ex.gem_eligible(gem_film(keywords=["stand-up comedy"]), build_year=2026)
    assert not ex.gem_eligible(gem_film(genres=["TV Movie", "Drama"]), build_year=2026)


def test_gem_column_combines_thresholds_and_eligibility(tmp_path):
    _, films = run_export(tmp_path)
    m = json.loads((tmp_path / "map.json").read_text(encoding="utf-8"))
    g = m["gems"]
    for i, f in enumerate(films):
        expect = (
            round(f["vote_average"] * 10) >= round(g["minRating"] * 10)
            and f["vote_count"] <= g["maxVotes"]
            and ex.gem_eligible(f, build_year=2026)
        )
        assert m["films"]["gem"][i] == int(expect)
    assert sum(m["films"]["gem"]) > 0


def test_size_is_mostly_votes():
    s = ex.star_sizes(np.array([300, 300, 30000]), np.array([50, 90, 50]))
    assert s[0] == 0.0 and s[2] > s[1] > s[0] and s.max() <= 1.0


def test_export_fails_over_budget(tmp_path, monkeypatch):
    monkeypatch.setattr(ex, "MAP_GZ_BUDGET", 1)
    with pytest.raises(SystemExit):
        run_export(tmp_path)
