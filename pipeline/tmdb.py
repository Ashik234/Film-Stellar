"""Thread-safe TMDB client with a global rate limit and 429/5xx retries."""
from __future__ import annotations

import threading
import time

import requests

BASE = "https://api.themoviedb.org/3"


class RateLimiter:
    def __init__(self, rps: float):
        self.interval = 1.0 / rps
        self.next_at = 0.0
        self.lock = threading.Lock()

    def wait(self) -> None:
        with self.lock:
            now = time.monotonic()
            at = max(now, self.next_at)
            self.next_at = at + self.interval
        delay = at - now
        if delay > 0:
            time.sleep(delay)


class TmdbClient:
    def __init__(self, api_key: str, rps: float = 20, max_retries: int = 5):
        self.limiter = RateLimiter(rps)
        self.max_retries = max_retries
        self.local = threading.local()
        # 32-char hex = v3 key (query param); anything else = v4 read token (bearer).
        if len(api_key) == 32:
            self.auth_params, self.auth_headers = {"api_key": api_key}, {}
        else:
            self.auth_params, self.auth_headers = {}, {"Authorization": f"Bearer {api_key}"}

    def _session(self) -> requests.Session:
        s = getattr(self.local, "s", None)
        if s is None:
            s = self.local.s = requests.Session()
            s.headers.update({"Accept": "application/json", **self.auth_headers})
        return s

    def get(self, path: str, **params) -> dict:
        last: Exception | None = None
        for attempt in range(self.max_retries + 1):
            self.limiter.wait()
            try:
                r = self._session().get(BASE + path, params={**self.auth_params, **params}, timeout=20)
            except requests.RequestException as e:
                last = e
                time.sleep(min(2**attempt, 30))
                continue
            if r.status_code == 429:
                time.sleep(float(r.headers.get("Retry-After", 2**attempt)))
                last = requests.HTTPError("429 Too Many Requests")
                continue
            if r.status_code >= 500:
                last = requests.HTTPError(f"{r.status_code} server error")
                time.sleep(min(2**attempt, 30))
                continue
            r.raise_for_status()
            return r.json()
        raise RuntimeError(f"TMDB request failed after retries: {path}") from last
