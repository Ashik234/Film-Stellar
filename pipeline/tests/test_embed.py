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


def test_save_store_is_atomic(tmp_path, monkeypatch):
    import numpy as np
    import pytest

    from pipeline import embed

    path = tmp_path / "embed_cache.npz"
    embed.save_store(path, {"a": np.ones(3, dtype=np.float32)})
    good = path.read_bytes()

    def boom(fh, **kw):
        fh.write(b"PK\x03\x04 partial")
        raise RuntimeError("interrupted")

    monkeypatch.setattr(embed.np, "savez", boom)
    with pytest.raises(RuntimeError):
        embed.save_store(path, {"b": np.zeros(3, dtype=np.float32)})
    assert path.read_bytes() == good  # previous cache untouched
    assert [p.name for p in tmp_path.iterdir()] == ["embed_cache.npz"]  # no temp left behind
    assert set(embed.load_store(path)) == {"a"}
