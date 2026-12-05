"""Step 5: write the split static files the site loads (public/data/<media>/)."""
from __future__ import annotations

import gzip
import json
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

from . import config
from .extras import write_watch
from .vectors import write_vectors_bin

MAP_GZ_BUDGET = 1_000_000  # hard fail above this
CHUNKS = 100

# Hidden gems: high rating + low vote count, minus the kinds of film whose low-vote ratings are
# fan-inflated rather than overlooked (concerts, music docs, stand-up, TV movies, brand-new releases).
GEM_MIN_VOTES = 150
GEM_MIN_AGE_YEARS = 2
GEM_EXCLUDED_KEYWORDS = {
    "concert film", "concert", "live performance", "music documentary", "stand-up comedy",
    "stand up comedy", "comedy special", "k-pop", "boy band",
}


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


def gem_eligible(f: dict, build_year: int) -> bool:
    g = set(f["genres"])
    if "Music" in g and "Documentary" in g:
        return False
    if "TV Movie" in g:
        return False
    if any(k.lower() in GEM_EXCLUDED_KEYWORDS for k in f["keywords"]):
        return False
    if f["vote_count"] < GEM_MIN_VOTES:
        return False
    return (f["year"] or 0) <= build_year - GEM_MIN_AGE_YEARS


# Codes TMDB uses as original_language but never names in spoken_languages.
LANGUAGE_NAMES = {"xx": "No language", "lv": "Latvian", "sh": "Serbo-Croatian", "cn": "Cantonese"}


def lookup_table(
    films: list[dict], code_key: str, name_key: str, fallback: dict[str, str] | None = None
) -> tuple[list[dict], list[int]]:
    """A {code, name} table (most films first, ties by first appearance) and each film's index into it (-1 = none)."""
    counts: dict[str, int] = {}
    first: dict[str, int] = {}
    names: dict[str, str] = {}
    for i, f in enumerate(films):
        code = f.get(code_key) or ""
        if not code:
            continue
        counts[code] = counts.get(code, 0) + 1
        first.setdefault(code, i)
        if f.get(name_key) and code not in names:
            names[code] = f[name_key]
    order = sorted(counts, key=lambda c: (-counts[c], first[c]))
    pos = {c: k for k, c in enumerate(order)}
    fallback = fallback or {}
    table = [{"code": c, "name": names.get(c) or fallback.get(c) or c.upper()} for c in order]
    return table, [pos.get(f.get(code_key) or "", -1) for f in films]


def build_collections(films: list[dict]) -> list[dict]:
    """TMDB collections with 2+ catalog films, each film list in release order (year, then index)."""
    groups: dict[int, dict] = {}
    for i, f in enumerate(films):
        c = f.get("collection")
        if c:
            groups.setdefault(c["id"], {"id": c["id"], "name": c["name"], "films": []})["films"].append(i)
    out = []
    for g in groups.values():
        if len(g["films"]) >= 2:
            g["films"].sort(key=lambda i: (films[i]["year"] or 0, i))
            out.append(g)
    out.sort(key=lambda g: (-len(g["films"]), g["id"]))
    return out


def write_graph_bin(path: Path, nb_idx: np.ndarray, nb_sim: np.ndarray) -> None:
    """FSG1 | uint32 n | uint32 k | n*k uint16 neighbour indices | n*k uint8 similarity (x255)."""
    n, k = nb_idx.shape
    if n > 0xFFFF:
        raise SystemExit(f"graph.bin stores uint16 indices; {n} films is too many")
    sims = np.clip(np.round(np.asarray(nb_sim, dtype=np.float64) * 255), 0, 255).astype(np.uint8)
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "wb") as fh:
        fh.write(b"FSG1")
        fh.write(np.array([n, k], dtype="<u4").tobytes())
        fh.write(np.asarray(nb_idx, dtype="<u2").tobytes())
        fh.write(sims.tobytes())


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
    extras: dict[int, dict] | None = None,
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
        "director": [f["directors"][0]["name"] if f["directors"] else "" for f in films],
    }
    countries, cols["country"] = lookup_table(films, "country", "country_name")
    languages, cols["lang"] = lookup_table(films, "language", "language_name", LANGUAGE_NAMES)
    collections = build_collections(films)
    linked = {i: g["id"] for g in collections for i in g["films"]}
    gems = gem_thresholds(ratings, votes)
    build_year = int(built[:4])
    cols["gem"] = [
        int(r >= round(gems["minRating"] * 10) and v <= gems["maxVotes"] and gem_eligible(f, build_year))
        for f, r, v in zip(films, ratings.tolist(), votes.tolist())
    ]
    map_json = {
        "v": 1,
        "media": media,
        "built": built,
        "count": len(films),
        "genres": genres,
        "clusters": layout["clusters"],
        "gems": gems,
        "countries": countries,
        "languages": languages,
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
            "poster": f["poster"],
            "directors": f["directors"],
            "cast": f["cast"],
            "neighbours": nb_idx[i].tolist(),
            "sims": [round(float(s), 3) for s in nb_sim[i]],
            "collection": linked.get(i),
        }

    map_text = _dump(map_json)
    _write(out / "map.json", map_text)
    for c, body in chunks.items():
        _write(details_dir / f"{c:02d}.json", _dump(body))
    _write(out / "people.json", _dump(people))
    _write(out / "locations.json", _dump(locations or {}))
    _write(out / "collections.json", _dump(collections))
    write_vectors_bin(out / "vectors.bin", q, scale)
    write_graph_bin(out / "graph.bin", nb_idx, nb_sim)
    if extras is not None:
        write_watch(out, len(films), extras)

    report = _size_report(out)
    print(f"gems: {gems} + eligibility -> {sum(cols['gem'])} films")
    if report["map.json"][1] > MAP_GZ_BUDGET:
        raise SystemExit(f"map.json is {report['map.json'][1]} bytes gzipped; budget {MAP_GZ_BUDGET}")
    return report


def _size_report(out: Path) -> dict:
    report = {}
    for name in ["map.json", "people.json", "locations.json", "collections.json", "vectors.bin", "graph.bin"]:
        b = (out / name).read_bytes()
        report[name] = (len(b), len(gzip.compress(b, 9)))
    det = [p.read_bytes() for p in (out / "details").glob("*.json")]
    report["details/*"] = (sum(map(len, det)), sum(len(gzip.compress(b, 9)) for b in det))
    w = [p.read_bytes() for p in (out / "watch").glob("*.json")]
    if w:
        report["watch/*"] = (sum(map(len, w)), sum(len(gzip.compress(b, 9)) for b in w))
    print("size report (raw / gzip):")
    for k, (raw, gz) in report.items():
        print(f"  {k:16s} {raw / 1024:9.1f} KB / {gz / 1024:8.1f} KB")
    return report
