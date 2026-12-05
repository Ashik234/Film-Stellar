from pipeline.embed import build_text

FILM = {
    "id": 329865,
    "title": "Arrival",
    "year": 2016,
    "genres": ["Drama", "Science Fiction"],
    "keywords": ["alien", "linguistics"],
    "directors": [{"id": 137427, "name": "Denis Villeneuve"}],
    "cast": [
        {"id": 9273, "name": "Amy Adams", "order": 0},
        {"id": 17604, "name": "Jeremy Renner", "order": 1},
    ],
    "overview": "Linguist Louise Banks leads an elite team.",
}


def test_build_text_full():
    t = build_text(FILM)
    assert t.startswith("Arrival (2016).")
    assert "Genres: Drama, Science Fiction." in t and "Keywords: alien, linguistics." in t
    assert "Directed by Denis Villeneuve." in t and "Starring Amy Adams, Jeremy Renner." in t
    assert t.endswith("Linguist Louise Banks leads an elite team.")


def test_build_text_skips_empty_fields():
    t = build_text({**FILM, "keywords": [], "directors": [], "overview": ""})
    assert "Keywords" not in t and "Directed by" not in t and "  " not in t
    assert not t.endswith(" ")


def test_build_text_caps_cast_at_5_and_keywords_at_20():
    cast = [{"id": i, "name": f"A{i}", "order": i} for i in range(10)]
    kws = [f"k{i}" for i in range(30)]
    t = build_text({**FILM, "cast": cast, "keywords": kws})
    assert "Starring A0, A1, A2, A3, A4." in t and "A5" not in t
    assert "k19" in t and "k20" not in t
