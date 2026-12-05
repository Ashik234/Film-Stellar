import json

from pipeline import extras as xt


def vid(key, type_="Trailer", name="Trailer", official=True, site="YouTube", size=1080):
    return {"key": key, "site": site, "type": type_, "name": name, "official": official, "size": size}


def offers(**kinds):
    return {kind: [{"provider_id": pid, "provider_name": f"P{pid}", "logo_path": f"/l{pid}.jpg", "display_priority": prio}
                   for pid, prio in lst] for kind, lst in kinds.items()}


RAW = {
    "id": 27205,
    "title": "Inception",
    "overview": "dropped by trim",
    "videos": {"results": [
        vid("tease", "Teaser", "Teaser"),
        vid("vimeo1", site="Vimeo"),
        vid("clip", "Clip", "Clip"),
        vid("trl", name="Trailer 2"),
        vid("off", name="Official Trailer"),
    ]},
    "watch/providers": {"results": {
        "US": {"link": "https://www.themoviedb.org/movie/27205-inception/watch?locale=US",
               **offers(flatrate=[(8, 2), (337, 1)], rent=[(2, 5)], buy=[(2, 5), (3, 1)])},
        "IN": {"link": "x", **offers(flatrate=[(119, 3)])},
        "ZZ": {"link": "x", **offers(flatrate=[(1, 1)])},
        "GB": {"link": "x"},
    }},
}


def test_trim_keeps_only_youtube_trailers_and_providers():
    t = xt.trim(RAW)
    assert set(t) == {"videos", "providers"}
    assert [v["key"] for v in t["videos"]] == ["tease", "trl", "off"]
    assert set(t["providers"]) == {"US", "IN", "ZZ", "GB"}


def test_trailer_priority_official_trailer_then_trailer_then_teaser():
    assert xt.pick_trailer(xt.trim(RAW)["videos"]) == "off"
    assert xt.pick_trailer([vid("a", name="Trailer 2", official=False), vid("b", "Teaser", "Teaser")]) == "a"
    assert xt.pick_trailer([vid("t", "Teaser", "Teaser 2"), vid("u", "Teaser", "Official Teaser")]) == "u"
    assert xt.pick_trailer([]) is None


def test_country_offers_sorted_by_display_priority_and_empty_countries_dropped():
    p = xt.trim(RAW)["providers"]
    assert xt.country_offers(p["US"]) == {"s": [337, 8], "r": [2], "b": [3, 2]}
    assert xt.country_offers(p["IN"]) == {"s": [119]}
    assert xt.country_offers(p["GB"]) is None


def test_watch_entry_only_for_chosen_markets():
    e = xt.watch_entry(xt.trim(RAW), ["US", "IN", "GB", "DE"])
    assert e == {"t": "off", "w": {"US": {"s": [337, 8], "r": [2], "b": [3, 2]}, "IN": {"s": [119]}}}
    assert xt.watch_entry({"videos": [], "providers": {}}, ["US"]) is None


def test_provider_table_collects_names_and_logos():
    table = xt.provider_table([xt.trim(RAW)], ["US", "IN"])
    assert table["8"] == {"name": "P8", "logo": "/l8.jpg"}
    assert "1" not in table  # ZZ is not a chosen market


def test_write_watch_chunks_schema(tmp_path):
    trimmed = {0: xt.trim(RAW), 1: {"videos": [], "providers": {}}, 101: xt.trim(RAW)}
    xt.write_watch(tmp_path, 102, trimmed, ["US", "IN"])
    c0 = json.loads((tmp_path / "watch" / "00.json").read_text(encoding="utf-8"))
    c1 = json.loads((tmp_path / "watch" / "01.json").read_text(encoding="utf-8"))
    assert set(c0) == {"0"}  # film 1 has nothing: no entry
    assert c1["101"]["t"] == "off"
    provs = json.loads((tmp_path / "providers.json").read_text(encoding="utf-8"))
    assert provs["337"]["name"] == "P337"
    assert len(list((tmp_path / "watch").glob("*.json"))) == 100  # every chunk exists, even if empty


def test_each_kind_capped_to_the_top_providers():
    many = offers(rent=[(pid, pid) for pid in range(1, 12)])
    assert xt.country_offers(many) == {"r": [1, 2, 3, 4, 5, 6]}


def test_provider_table_lists_only_exported_providers():
    t = {"videos": [], "providers": {"US": offers(rent=[(pid, pid) for pid in range(1, 12)])}}
    assert sorted(map(int, xt.provider_table([t], ["US"]))) == [1, 2, 3, 4, 5, 6]


def test_no_providers_file_when_no_offers_were_fetched(tmp_path):
    xt.write_watch(tmp_path, 3, {}, ["US"])
    assert not (tmp_path / "providers.json").exists()  # the site hides the section instead of saying "not streaming"


def test_export_uses_extras_only_when_some_were_cached(tmp_path, monkeypatch):
    from pipeline import build, config

    monkeypatch.setattr(config, "cache_dir", lambda media: tmp_path)
    films = [{"id": 1}, {"id": 2}]
    assert build._extras("movie", films) is None  # never fetched
    (tmp_path / "extras").mkdir()
    assert build._extras("movie", films) is None  # a run that created the folder but cached nothing
    (tmp_path / "extras" / "2.json").write_text('{"videos": [], "providers": {}}', encoding="utf-8")
    assert set(build._extras("movie", films)) == {1}
