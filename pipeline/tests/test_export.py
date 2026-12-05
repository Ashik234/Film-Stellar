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
            "country": ["US", "KR", "FR"][i % 3] if i < 27 else "",
            "country_name": ["United States", "South Korea", "France"][i % 3] if i < 27 else "",
            "language": ["en", "ko", "fr"][i % 3],
            "language_name": ["English", "Korean", "French"][i % 3],
            "collection": {"id": 7, "name": "Saga"} if i in (12, 4, 8) else ({"id": 9, "name": "Lonely"} if i == 5 else None),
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


def test_world_columns_and_tables_roundtrip(tmp_path):
    _, films = run_export(tmp_path)
    m = json.loads((tmp_path / "map.json").read_text(encoding="utf-8"))
    countries, languages = m["countries"], m["languages"]
    assert {c["code"] for c in countries} == {"US", "KR", "FR"}
    assert countries[0]["code"] == "US"  # 9 films each: most films first, ties by first appearance (votes order)
    by_code = {c["code"]: c["name"] for c in countries}
    assert by_code["KR"] == "South Korea"
    for i, f in enumerate(films):
        ci, li = m["films"]["country"][i], m["films"]["lang"][i]
        assert (countries[ci]["code"] if ci >= 0 else "") == f["country"]
        assert languages[li]["code"] == f["language"]
    assert m["films"]["country"][28] == -1
    assert {l["code"]: l["name"] for l in languages}["ko"] == "Korean"


def test_world_tables_sorted_by_film_count():
    films = [{"country": c, "country_name": c} for c in ["FR", "US", "US", "KR", "US", "KR"]]
    table, col = ex.lookup_table(films, "country", "country_name")
    assert [t["code"] for t in table] == ["US", "KR", "FR"]
    assert col == [2, 0, 0, 1, 0, 1]


def test_collections_keep_two_plus_films_ordered_by_year(tmp_path):
    run_export(tmp_path)
    cols = json.loads((tmp_path / "collections.json").read_text(encoding="utf-8"))
    assert cols == [{"id": 7, "name": "Saga", "films": [4, 8, 12]}]  # "Lonely" has one film: dropped
    d = json.loads((tmp_path / "details" / "12.json").read_text(encoding="utf-8"))
    assert d["12"]["collection"] == 7
    d = json.loads((tmp_path / "details" / "05.json").read_text(encoding="utf-8"))
    assert d["5"]["collection"] is None  # single-film collection isn't linkable


def test_graph_bin_layout(tmp_path):
    films, layout, nb_idx, nb_sim, people, q = fixture()
    ex.export("movie", films, layout, nb_idx, nb_sim, people, q, 0.01, out=tmp_path, built="2026-12-05T00:00:00Z")
    b = (tmp_path / "graph.bin").read_bytes()
    assert b[:4] == b"FSG1"
    n, k = np.frombuffer(b[4:12], dtype="<u4")
    assert (n, k) == (30, 20)
    idx = np.frombuffer(b[12:12 + n * k * 2], dtype="<u2").reshape(n, k)
    sim = np.frombuffer(b[12 + n * k * 2:], dtype=np.uint8).reshape(n, k)
    assert len(b) == 12 + n * k * 3
    assert (idx == nb_idx).all()
    assert (sim == np.round(nb_sim.astype(np.float64) * 255)).all()
    assert sim[0, 0] in (229, 230) and sim[0, -1] in (127, 128)


def test_language_names_fall_back_for_codes_tmdb_never_names():
    films = [{"language": "xx", "language_name": ""}, {"language": "lv", "language_name": ""}, {"language": "zz", "language_name": ""}]
    table, _ = ex.lookup_table(films, "language", "language_name", ex.LANGUAGE_NAMES)
    assert [t["name"] for t in table] == ["No language", "Latvian", "ZZ"]
