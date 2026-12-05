"""Step 5: write the split static files the site loads (public/data/<media>/)."""
from __future__ import annotations

import gzip
import json
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

from . import config
from .vectors import write_vectors_bin

MAP_GZ_BUDGET = 1_000_000  # hard fail above this
CHUNKS = 100


def _dump(obj) -> str:
    return json.dumps(obj, separators=(",", ":"), ensure_ascii=False)


def _write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def gem_thresholds(ratings_x10, votes) -> dict:
    return {
        "minRating": float(np.percentile(ratings_x10, 85, method="lower")) / 10,
        "maxVotes": int(np.percentile(votes, 35, method="lower")),
    }


def _norm(a: np.ndarray) -> np.ndarray:
    span = a.max() - a.min()
    return (a - a.min()) / span if span > 0 else np.zeros_like(a, dtype=np.float64)


def star_sizes(votes: np.ndarray, ratings_x10: np.ndarray) -> np.ndarray:
    s = 0.75 * _norm(np.log10(np.asarray(votes, dtype=np.float64))) + 0.25 * _norm(np.asarray(ratings_x10, dtype=np.float64))
    return np.round(np.clip(s, 0, 1), 2)


def export(
    media: str,
    films: list[dict],
    layout: dict,
    nb_idx: np.ndarray,
    nb_sim: np.ndarray,
    people: dict,
    q: np.ndarray,
    scale: float,
    out: Path | None = None,
    locations: dict | None = None,
    built: str | None = None,
) -> dict:
    out = Path(out or config.out_dir(media))
    built = built or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    genres = sorted({g for f in films for g in f["genres"]})
    gbit = {g: i for i, g in enumerate(genres)}
    ratings = np.array([round(f["vote_average"] * 10) for f in films], dtype=np.int64)
    votes = np.array([f["vote_count"] for f in films], dtype=np.int64)

    cols = {
        "id": [f["id"] for f in films],
        "title": [f["title"] for f in films],
        "year": [f["year"] for f in films],
        "x": [p[0] for p in layout["xy"]],
        "y": [p[1] for p in layout["xy"]],
        "cluster": layout["cluster"],
        "size": star_sizes(votes, ratings).tolist(),
        "genres": [sum(1 << gbit[g] for g in f["genres"]) for f in films],
        "rating": ratings.tolist(),
        "votes": votes.tolist(),
        "poster": [f["poster"] for f in films],
        "director": [f["directors"][0]["name"] if f["directors"] else "" for f in films],
    }
    map_json = {
        "v": 1,
        "media": media,
        "built": built,
        "count": len(films),
        "genres": genres,
        "clusters": layout["clusters"],
        "gems": gem_thresholds(ratings, votes),
        "films": cols,
    }

    details_dir = out / "details"
    if details_dir.exists():
        for old in details_dir.glob("*.json"):
            old.unlink()
    chunks: dict[int, dict] = {}
    for i, f in enumerate(films):
        chunks.setdefault(i % CHUNKS, {})[str(i)] = {
            "tmdbId": f["id"],
            "overview": f["overview"],
            "runtime": f["runtime"],
            "language": f["language"],
            "originalTitle": f["original_title"],
            "genres": f["genres"],
            "directors": f["directors"],
            "cast": f["cast"],
            "neighbours": nb_idx[i].tolist(),
            "sims": [round(float(s), 3) for s in nb_sim[i]],
        }

    map_text = _dump(map_json)
    _write(out / "map.json", map_text)
    for c, body in chunks.items():
        _write(details_dir / f"{c:02d}.json", _dump(body))
    _write(out / "people.json", _dump(people))
    _write(out / "locations.json", _dump(locations or {}))
    write_vectors_bin(out / "vectors.bin", q, scale)

    report = _size_report(out)
    print(f"gems: {map_json['gems']} -> {int(((ratings >= map_json['gems']['minRating'] * 10) & (votes <= map_json['gems']['maxVotes'])).sum())} films")
    if report["map.json"][1] > MAP_GZ_BUDGET:
        raise SystemExit(f"map.json is {report['map.json'][1]} bytes gzipped; budget {MAP_GZ_BUDGET}")
    return report


def _size_report(out: Path) -> dict:
    report = {}
    for name in ["map.json", "people.json", "locations.json", "vectors.bin"]:
        b = (out / name).read_bytes()
        report[name] = (len(b), len(gzip.compress(b, 9)))
    det = [p.read_bytes() for p in (out / "details").glob("*.json")]
    report["details/*"] = (sum(map(len, det)), sum(len(gzip.compress(b, 9)) for b in det))
    print("size report (raw / gzip):")
    for k, (raw, gz) in report.items():
        print(f"  {k:16s} {raw / 1024:9.1f} KB / {gz / 1024:8.1f} KB")
    return report
