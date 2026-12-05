"""Run the whole pipeline.

    python -m pipeline.build --media movie [--limit N] [--skip-fetch]
"""
from __future__ import annotations

import argparse
import sys

import numpy as np

from . import config, embed, fetch, layout, locations
from .export import export
from .io import read_json
from .neighbours import top_k_cosine
from .people import build_people
from .vectors import quantise


def run(media: str, limit: int | None, skip_fetch: bool) -> None:
    if not skip_fetch:
        print("== fetch")
        fetch.run(media, limit)
    print("== embed")
    vecs = embed.run(media)
    print("== layout")
    lay = layout.run(media)
    cache = config.cache_dir(media)
    films = read_json(cache / "films.json")
    print("== neighbours / vectors / people")
    nb_idx, nb_sim = top_k_cosine(vecs, k=20)
    q, scale = quantise(vecs, dim=64)
    people = build_people(films)
    print(f"people: {len(people['directors'])} directors, {len(people['actors'])} actors (2+ films)")
    print("== locations")
    try:
        locations.run(media)
    except Exception as e:  # Wikidata being down must not block a build; keep any cached result
        print(f"locations step failed ({e}); using cached locations if present")
    loc_path = cache / "locations.json"
    locs = read_json(loc_path) if loc_path.exists() else {}
    print("== export")
    export(media, films, lay, nb_idx, nb_sim, people, q, scale, locations=locs)


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--media", default="movie")
    ap.add_argument("--limit", type=int)
    ap.add_argument("--skip-fetch", action="store_true")
    a = ap.parse_args()
    np.random.seed(42)
    run(a.media, a.limit, a.skip_fetch)


if __name__ == "__main__":
    main()
