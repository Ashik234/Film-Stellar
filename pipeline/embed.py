"""Step 2: one text per film -> 384-d L2-normalised bge-small embedding.

    python -m pipeline.embed --media movie
"""
from __future__ import annotations

import argparse
import hashlib
import os
from pathlib import Path

import numpy as np

from . import config
from .io import read_json

MODEL = "BAAI/bge-small-en-v1.5"
DIM = 384
MAX_CAST = 5
MAX_KEYWORDS = 20


def build_text(film: dict) -> str:
    parts = [f"{film['title']} ({film['year']})." if film.get("year") else f"{film['title']}."]
    if film.get("genres"):
        parts.append(f"Genres: {', '.join(film['genres'])}.")
    if film.get("keywords"):
        parts.append(f"Keywords: {', '.join(film['keywords'][:MAX_KEYWORDS])}.")
    if film.get("directors"):
        parts.append(f"Directed by {', '.join(d['name'] for d in film['directors'])}.")
    if film.get("cast"):
        parts.append(f"Starring {', '.join(c['name'] for c in film['cast'][:MAX_CAST])}.")
    overview = " ".join((film.get("overview") or "").split())
    if overview:
        parts.append(overview)
    return " ".join(parts)


def embed(texts: list[str]) -> np.ndarray:
    from sentence_transformers import SentenceTransformer

    model = SentenceTransformer(MODEL, device="cpu")
    vecs = model.encode(texts, batch_size=64, normalize_embeddings=True, show_progress_bar=True)
    return np.asarray(vecs, dtype=np.float32)


def _key(text: str) -> str:
    return hashlib.sha1(text.encode("utf-8")).hexdigest()


def load_store(path: Path) -> dict[str, np.ndarray]:
    with np.load(path) as z:
        return dict(zip(z["keys"].tolist(), z["vecs"]))


def save_store(path: Path, store: dict[str, np.ndarray]) -> None:
    """Write the text-hash → vector cache atomically, so an interrupted run never leaves a corrupt .npz."""
    tmp = path.with_name(path.name + ".tmp")
    try:
        with open(tmp, "wb") as fh:  # a handle stops numpy appending ".npz" to the temp name
            np.savez(fh, keys=np.array(list(store.keys())), vecs=np.stack(list(store.values())))
        os.replace(tmp, path)
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise


def run(media: str) -> np.ndarray:
    cache = config.cache_dir(media)
    films = read_json(cache / "films.json")
    texts = [build_text(f) for f in films]
    keys = [_key(t) for t in texts]

    store_path = cache / "embed_cache.npz"
    store: dict[str, np.ndarray] = {}
    if store_path.exists():
        store = load_store(store_path)
    missing = [i for i, k in enumerate(keys) if k not in store]
    print(f"embed: {len(texts)} films, {len(texts) - len(missing)} cached, {len(missing)} to encode")
    if missing:
        new = embed([texts[i] for i in missing])
        for i, v in zip(missing, new):
            store[keys[i]] = v
        save_store(store_path, store)

    vecs = np.stack([store[k] for k in keys]).astype(np.float32)
    np.save(cache / "embeddings.npy", vecs)
    return vecs


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--media", default="movie")
    run(ap.parse_args().media)


if __name__ == "__main__":
    main()
