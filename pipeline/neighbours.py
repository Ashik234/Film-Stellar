"""Top-k cosine neighbours on the full embedding vectors (rows assumed L2-normalised)."""
from __future__ import annotations

import numpy as np


def top_k_cosine(vecs: np.ndarray, k: int = 20, chunk: int = 2048) -> tuple[np.ndarray, np.ndarray]:
    n = len(vecs)
    k = min(k, n - 1)
    idx = np.empty((n, k), dtype=np.int32)
    sim = np.empty((n, k), dtype=np.float32)
    for start in range(0, n, chunk):
        stop = min(start + chunk, n)
        s = vecs[start:stop] @ vecs.T
        s[np.arange(stop - start), np.arange(start, stop)] = -np.inf
        part = np.argpartition(-s, k - 1, axis=1)[:, :k]
        ps = np.take_along_axis(s, part, axis=1)
        order = np.argsort(-ps, axis=1, kind="stable")
        idx[start:stop] = np.take_along_axis(part, order, axis=1)
        sim[start:stop] = np.take_along_axis(ps, order, axis=1)
    return idx, sim
