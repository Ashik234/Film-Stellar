import pytest

from pipeline.locations import collect, parse_point


def row(tmdb, name, coord):
    return {"tmdb": {"value": str(tmdb)}, "locLabel": {"value": name}, "coord": {"value": coord}}


def test_parse_point_valid():
    assert parse_point("Point(-118.2437 34.0522)") == (34.0522, -118.2437)
    assert parse_point("Point(2.35 48.85)") == (48.85, 2.35)


@pytest.mark.parametrize("bad", ["", "Point()", "Point(1)", "POLYGON((1 2))", "Point(a b)", "Point(10 95)"])
def test_parse_point_raises_on_malformed(bad):
    with pytest.raises(ValueError):
        parse_point(bad)


def test_collect_ignores_unknown_ids_and_dedupes():
    rows = [
        row(603, "Sydney", "Point(151.2093 -33.8688)"),
        row(603, "Sydney", "Point(151.2100 -33.8700)"),  # same name
        row(603, "Sydney Harbour", "Point(151.20935 -33.86885)"),  # within 1e-4
        row(603, "Chicago", "Point(-87.6298 41.8781)"),
        row(999999, "Nowhere", "Point(0 0)"),  # not in catalog
    ]
    out = collect(rows, {"603": 0})
    assert list(out) == [0]
    assert [p["name"] for p in out[0]] == ["Sydney", "Chicago"]
    assert out[0][0] == {"name": "Sydney", "lat": -33.8688, "lon": 151.2093}


def test_collect_skips_off_earth_points():
    moon = "<http://www.wikidata.org/entity/Q405> Point(23.47 0.67)"
    out = collect([row(1, "Tranquility Base", moon), row(1, "Houston", "Point(-95.36 29.76)")], {"1": 5})
    assert [p["name"] for p in out[5]] == ["Houston"]


def test_collect_caps_at_25_and_names_qids():
    rows = [row(1, f"Place {k}", f"Point({k} {k / 10})") for k in range(40)]
    rows.append(row(2, "Q123456", "Point(1 1)"))
    out = collect(rows, {"1": 0, "2": 1})
    assert len(out[0]) == 25
    assert out[1][0]["name"] == "Filming location"
