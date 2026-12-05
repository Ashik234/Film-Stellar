"""Step 1: fetch the catalog from TMDB into an on-disk cache and write normalised films.json.

    python -m pipeline.fetch --media movie [--limit N] [--refresh]
"""
from __future__ import annotations

import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date
from typing import Callable

import requests

from . import config
from .io import read_json, write_json_atomic
from .media import ADAPTERS, MediaAdapter
from .tmdb import TmdbClient

FIRST_YEAR = 1880
MAX_PAGES = 500  # TMDB discover hard cap


def split_year_ranges(count: Callable[[int, int], int], lo: int, hi: int, cap: int = 9500) -> list[tuple[int, int]]:
    """Split [lo, hi] into contiguous year ranges whose result counts are each <= cap."""
    if lo >= hi or count(lo, hi) <= cap:
        return [(lo, hi)]
    mid = (lo + hi) // 2
    return split_year_ranges(count, lo, mid, cap) + split_year_ranges(count, mid + 1, hi, cap)


def _discover(client: TmdbClient, adapter: MediaAdapter, params: dict, lo: int, hi: int, page: int) -> dict:
    return client.get(
        adapter.discover_path,
        include_adult="false",
        sort_by="vote_count.desc",
        page=page,
        **{"primary_release_date.gte": f"{lo}-01-01", "primary_release_date.lte": f"{hi}-12-31"},
        **params,
    )


def discover_ids(client: TmdbClient, adapter: MediaAdapter, params: dict, today: date, limit: int | None) -> list[int]:
    hi = today.year
    if limit is not None:
        ranges = [(FIRST_YEAR, hi)]
    else:
        ranges = split_year_ranges(
            lambda a, b: _discover(client, adapter, params, a, b, 1)["total_results"], FIRST_YEAR, hi
        )
    ids: list[int] = []
    for lo_y, hi_y in ranges:
        first = _discover(client, adapter, params, lo_y, hi_y, 1)
        pages = min(first["total_pages"], MAX_PAGES)
        results = list(first["results"])
        page = 2
        while page <= pages and (limit is None or len(results) < limit):
            results += _discover(client, adapter, params, lo_y, hi_y, page)["results"]
            page += 1
        ids += [m["id"] for m in results]
    return ids[:limit] if limit is not None else ids


def fetch_details(
    client: TmdbClient,
    adapter: MediaAdapter,
    ids: list[int],
    refresh: bool,
    workers: int = 16,
    subdir: str = "tmdb",
    append: str = "credits,keywords",
    transform: Callable[[dict], dict] | None = None,
) -> Counter:
    """Fetch detail responses into cache/<media>/<subdir>/<id>.json (optionally trimmed by `transform`)."""
    raw_dir = config.cache_dir(adapter.key) / subdir
    raw_dir.mkdir(parents=True, exist_ok=True)
    stats: Counter = Counter()
    todo = [i for i in ids if refresh or not (raw_dir / f"{i}.json").exists()]
    stats["cached"] = len(ids) - len(todo)

    def one(i: int) -> str:
        try:
            raw = client.get(adapter.detail_path(i), append_to_response=append)
        except requests.HTTPError as e:
            if e.response is not None and e.response.status_code == 404:
                return "missing"
            print(f"  failed {i}: {e}", flush=True)
            return "failed"
        except RuntimeError as e:  # retries exhausted; a rerun will try again
            print(f"  failed {i}: {e}", flush=True)
            return "failed"
        write_json_atomic(raw_dir / f"{i}.json", transform(raw) if transform else raw)
        return "fetched"

    pool = ThreadPoolExecutor(workers)
    try:
        futures = [pool.submit(one, i) for i in todo]
        for n, f in enumerate(as_completed(futures), 1):
            stats[f.result()] += 1
            if n % 250 == 0:
                print(f"  details {n}/{len(todo)}", flush=True)
    except KeyboardInterrupt:
        # Don't drain thousands of queued requests on Ctrl-C; finished files are already cached atomically.
        pool.shutdown(wait=False, cancel_futures=True)
        raise
    pool.shutdown()
    return stats


def run(media: str, limit: int | None = None, refresh: bool = False, today: date | None = None) -> list:
    adapter = ADAPTERS[media]
    today = today or date.today()
    client = TmdbClient(config.api_key())
    ids: list[int] = []
    for pool in adapter.pools():
        pool_limit = None if limit is None else (limit if pool["name"] == "A" else max(1, limit // 8))
        got = discover_ids(client, adapter, pool["params"], today, pool_limit)
        print(f"pool {pool['name']}: {len(got)} ids")
        ids += got
    ids = list(dict.fromkeys(ids))  # de-dupe, keep order

    stats = fetch_details(client, adapter, ids, refresh)
    print(f"details: cached {stats['cached']}, fetched {stats['fetched']}, missing {stats['missing']}, failed {stats['failed']}")

    raw_dir = config.cache_dir(media) / "tmdb"
    films, dropped = [], Counter()
    for i in ids:
        p = raw_dir / f"{i}.json"
        if not p.exists():
            continue
        film = adapter.normalise(read_json(p))
        ok, reason = adapter.keep(film, today)
        if ok:
            films.append(film)
        else:
            dropped[reason] += 1
    films.sort(key=lambda f: (-f["vote_count"], f["id"]))
    write_json_atomic(config.cache_dir(media) / "films.json", films)
    print(f"kept {len(films)} films; dropped {dict(dropped)}")
    return films


NEW_FIELDS = {"country": "", "country_name": "", "language_name": "", "collection": None}


def renormalise(media: str) -> list:
    """Re-run normalise on every cached film from its raw TMDB response, keeping films.json's order and set.

    No network. Used by `build --export-only` when normalise gains fields, so the layout cache stays valid.
    """
    adapter = ADAPTERS[media]
    cache = config.cache_dir(media)
    raw_dir = cache / "tmdb"
    films = []
    for old in read_json(cache / "films.json"):
        p = raw_dir / f"{old['id']}.json"
        films.append(adapter.normalise(read_json(p)) if p.exists() else {**NEW_FIELDS, **old})
    write_json_atomic(cache / "films.json", films)
    return films


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--media", default="movie", choices=sorted(ADAPTERS))
    ap.add_argument("--limit", type=int)
    ap.add_argument("--refresh", action="store_true")
    a = ap.parse_args()
    run(a.media, a.limit, a.refresh)


if __name__ == "__main__":
    main()
