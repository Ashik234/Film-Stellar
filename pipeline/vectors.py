"""PCA-64 int8 taste vectors for the browser (vectors.bin)."""
from __future__ import annotations

import struct
from pathlib import Path

import numpy as np

MAGIC = b"FSV1"


def quantise(vecs: np.ndarray, dim: int = 64) -> tuple[np.ndarray, float]:
    from sklearn.decomposition import PCA

    red = PCA(dim, random_state=42).fit_transform(vecs).astype(np.float32)
    red /= np.linalg.norm(red, axis=1, keepdims=True) + 1e-12
    scale = float(np.abs(red).max()) / 127.0
    q = np.clip(np.rint(red / scale), -127, 127).astype(np.int8)
    return q, scale


def write_vectors_bin(path: Path, q: np.ndarray, scale: float) -> None:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    n, dim = q.shape
    path.write_bytes(MAGIC + struct.pack("<IIf", n, dim, scale) + np.ascontiguousarray(q, dtype=np.int8).tobytes())
