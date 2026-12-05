"""Step 7: filming locations from Wikidata (P915 filming location → P625 coordinates), matched on TMDB id.

    python -m pipeline.locations --media movie [--refresh]
"""
from __future__ import annotations

import argparse
import re

import requests

from . import config
from .io import read_json, write_json_atomic
from .media import ADAPTERS

ENDPOINT = "https://query.wikidata.org/sparql"
USER_AGENT = "Filmstellar-pipeline/0.1"
MAX_PER_FILM = 25
_POINT = re.compile(r"^Point\(\s*(-?\d+(?:\.\d+)?(?:[eE]-?\d+)?)\s+(-?\d+(?:\.\d+)?(?:[eE]-?\d+)?)\s*\)$")
_QID = re.compile(r"^Q\d+$")


def query_for(prop: str) -> str:
    return f"""
SELECT ?tmdb ?locLabel ?coord WHERE {{
  ?film wdt:{prop} ?tmdb; wdt:P915 ?loc.
  ?loc wdt:P625 ?coord.
  SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }}
}}"""


def parse_point(wkt: str) -> tuple[float, float]:
    """'Point(lon lat)' → (lat, lon). Raises ValueError for anything else, including other globes."""
    m = _POINT.match(wkt.strip())
    if not m:
        raise ValueError(f"not an Earth WKT point: {wkt!r}")
    lon, lat = float(m.group(1)), float(m.group(2))
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise ValueError(f"coordinates out of range: {wkt!r}")
    return lat, lon


def collect(rows: list[dict], tmdb_to_index: dict[str, int]) -> dict[int, list[dict]]:
    out: dict[int, list[dict]] = {}
    for r in rows:
        idx = tmdb_to_index.get(r["tmdb"]["value"])
        if idx is None:
            continue
        try:
            lat, lon = parse_point(r["coord"]["value"])
        except ValueError:
            continue
        name = r.get("locLabel", {}).get("value", "")
        if not name or _QID.match(name):
            name = "Filming location"
        pins = out.setdefault(idx, [])
        if len(pins) >= MAX_PER_FILM:
            continue
        if any(p["name"] == name or (abs(p["lat"] - lat) < 1e-4 and abs(p["lon"] - lon) < 1e-4) for p in pins):
            continue
        pins.append({"name": name, "lat": round(lat, 5), "lon": round(lon, 5)})
    return out


def fetch_rows(media: str, refresh: bool) -> list[dict]:
    cache = config.cache_dir(media) / "wikidata_locations.json"
    if cache.exists() and not refresh:
        return read_json(cache)
    prop = ADAPTERS[media].wikidata_tmdb_prop
    r = requests.post(
        ENDPOINT,
        data={"query": query_for(prop)},
        headers={"User-Agent": USER_AGENT, "Accept": "application/sparql-results+json"},
        timeout=180,
    )
    r.raise_for_status()
    rows = r.json()["results"]["bindings"]
    write_json_atomic(cache, rows)
    return rows


def run(media: str, refresh: bool = False) -> dict[int, list[dict]]:
    films = read_json(config.cache_dir(media) / "films.json")
    rows = fetch_rows(media, refresh)
    out = collect(rows, {str(f["id"]): i for i, f in enumerate(films)})
    write_json_atomic(config.cache_dir(media) / "locations.json", {str(k): v for k, v in out.items()})
    print(f"locations: {len(rows)} wikidata rows -> {len(out)}/{len(films)} films with pins ({len(out) / max(len(films), 1):.0%})")
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--media", default="movie")
    ap.add_argument("--refresh", action="store_true")
    a = ap.parse_args()
    run(a.media, a.refresh)


if __name__ == "__main__":
    main()
