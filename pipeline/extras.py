"""Where to watch + trailers: a separate fetch, so refreshing providers never re-embeds or moves the layout.

    python -m pipeline.extras --media movie            # fetch what's missing, then re-export
    python -m pipeline.extras --media movie --refresh  # monthly: refetch everything (providers go stale)
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from . import config
from .io import read_json

# Owner decision (2026-12-05): about fifteen markets.
MARKETS = ["IN", "US", "GB", "CA", "AU", "DE", "FR", "ES", "IT", "BR", "MX", "JP", "KR", "NL", "SE"]
CHUNKS = 100
KINDS = {"flatrate": "s", "rent": "r", "buy": "b"}  # stream / rent / buy
MAX_PER_KIND = 6  # the panel shows one row of logos per kind; TMDB's display priority picks which


def trim(raw: dict) -> dict:
    """What the cache keeps from /movie/{id}?append_to_response=videos,watch/providers."""
    videos = [
        {"key": v["key"], "name": v.get("name") or "", "type": v["type"], "official": bool(v.get("official"))}
        for v in (raw.get("videos") or {}).get("results") or []
        if v.get("site") == "YouTube" and v.get("type") in ("Trailer", "Teaser") and v.get("key")
    ]
    return {"videos": videos, "providers": (raw.get("watch/providers") or {}).get("results") or {}}


def pick_trailer(videos: list[dict]) -> str | None:
    """'Official Trailer' first, then any trailer (official ones first), then a teaser."""
    def rank(k_v):
        k, v = k_v
        return (
            0 if v["type"] == "Trailer" else 1,
            0 if "official" in v["name"].lower() else 1,
            0 if v["official"] else 1,
            k,
        )
    best = min(enumerate(videos), key=rank, default=None)
    return best[1]["key"] if best else None


def _top(c: dict, kind: str) -> list[dict]:
    """A country's providers of one kind, by TMDB display priority, capped to MAX_PER_KIND."""
    return sorted(c.get(kind) or [], key=lambda p: (p.get("display_priority", 999), p["provider_id"]))[:MAX_PER_KIND]


def country_offers(c: dict) -> dict | None:
    """{s|r|b: [provider ids by TMDB display priority]} for one country, or None when nothing is offered."""
    out = {}
    for kind, short in KINDS.items():
        lst = _top(c, kind)
        if lst:
            out[short] = [p["provider_id"] for p in lst]
    return out or None


def watch_entry(t: dict, markets: list[str]) -> dict | None:
    """One film's chunk entry: trailer key + offers per chosen market; None when there is neither."""
    w = {}
    for cc in markets:
        o = country_offers(t["providers"].get(cc) or {})
        if o:
            w[cc] = o
    trailer = pick_trailer(t["videos"])
    if not w and not trailer:
        return None
    return {"t": trailer, "w": w}


def provider_table(trimmed: list[dict], markets: list[str]) -> dict[str, dict]:
    table: dict[str, dict] = {}
    for t in trimmed:
        for cc in markets:
            for kind in KINDS:
                for p in _top(t["providers"].get(cc) or {}, kind):
                    table.setdefault(str(p["provider_id"]), {"name": p.get("provider_name") or "", "logo": p.get("logo_path") or ""})
    return table


def _dump(obj) -> str:
    return json.dumps(obj, separators=(",", ":"), ensure_ascii=False)


def write_watch(out: Path, count: int, trimmed: dict[int, dict], markets: list[str] = MARKETS) -> dict:
    """watch/NN.json chunks (index % 100, every chunk written) + providers.json. Returns a size summary."""
    wdir = Path(out) / "watch"
    wdir.mkdir(parents=True, exist_ok=True)
    for old in wdir.glob("*.json"):
        old.unlink()
    chunks: dict[int, dict] = {c: {} for c in range(CHUNKS)}
    with_offers = with_trailer = 0
    for i in range(count):
        t = trimmed.get(i)
        e = watch_entry(t, markets) if t else None
        if e:
            chunks[i % CHUNKS][str(i)] = e
            with_offers += bool(e["w"])
            with_trailer += bool(e["t"])
    for c, body in chunks.items():
        (wdir / f"{c:02d}.json").write_text(_dump(body), encoding="utf-8")
    table = provider_table(list(trimmed.values()), markets)
    prov = Path(out) / "providers.json"
    if table:
        prov.write_text(_dump(table), encoding="utf-8")
    elif prov.exists():
        prov.unlink()  # no offers at all: the site hides the section rather than claim "not streaming"
    print(f"watch: {with_offers} films with offers in {len(markets)} markets, {with_trailer} with a trailer")
    return {"offers": with_offers, "trailers": with_trailer}


def load_trimmed(media: str, films: list[dict]) -> dict[int, dict]:
    """Cached extras by catalog index (films missing from the cache are skipped)."""
    xdir = config.cache_dir(media) / "extras"
    out = {}
    for i, f in enumerate(films):
        p = xdir / f"{f['id']}.json"
        if p.exists():
            out[i] = read_json(p)
    return out


def run(media: str, refresh: bool = False, export: bool = True) -> None:
    from .fetch import fetch_details
    from .media import ADAPTERS
    from .tmdb import TmdbClient

    films = read_json(config.cache_dir(media) / "films.json")
    client = TmdbClient(config.api_key())
    stats = fetch_details(
        client, ADAPTERS[media], [f["id"] for f in films], refresh,
        subdir="extras", append="videos,watch/providers", transform=trim,
    )
    print(f"extras: cached {stats['cached']}, fetched {stats['fetched']}, missing {stats['missing']}, failed {stats['failed']}")
    if stats["failed"]:
        # Films without a cached response would be published as "not streaming". Rerun to fill the gaps.
        print(f"NOT exporting: {stats['failed']} films failed. Rerun the same command (cached films are skipped).")
        return
    if export:
        from .build import export_only
        export_only(media)


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--media", default="movie")
    ap.add_argument("--refresh", action="store_true", help="refetch every film (providers go stale)")
    ap.add_argument("--no-export", action="store_true")
    a = ap.parse_args()
    run(a.media, a.refresh, not a.no_export)


if __name__ == "__main__":
    main()
