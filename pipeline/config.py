"""Paths and secrets for the pipeline."""
from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent


def cache_dir(media: str) -> Path:
    return ROOT / "pipeline" / "cache" / media


def out_dir(media: str) -> Path:
    return ROOT / "public" / "data" / media


def api_key() -> str:
    load_dotenv(ROOT / ".env")
    key = (os.environ.get("TMDB_API_KEY") or "").strip().strip('"')
    if not key:
        raise RuntimeError("TMDB_API_KEY missing")
    return key
