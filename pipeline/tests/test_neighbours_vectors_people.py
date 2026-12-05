import struct

import numpy as np
import pytest

from pipeline.neighbours import top_k_cosine
from pipeline.people import build_people
from pipeline.vectors import quantise, write_vectors_bin


def unit_vecs(n, d, seed):
    v = np.random.default_rng(seed).normal(size=(n, d)).astype(np.float32)
    return v / np.linalg.norm(v, axis=1, keepdims=True)


# --- neighbours ---------------------------------------------------------------

def test_top_k_excludes_self_and_sorted():
    idx, sim = top_k_cosine(unit_vecs(50, 8, seed=0), k=5, chunk=7)
    assert idx.shape == (50, 5) and sim.shape == (50, 5)
    assert all(i not in idx[i] for i in range(50))
    assert (np.diff(sim, axis=1) <= 1e-6).all()


def test_top_k_matches_brute_force():
    v = unit_vecs(40, 6, seed=3)
    idx, _ = top_k_cosine(v, k=3, chunk=9)
    s = v @ v.T
    np.fill_diagonal(s, -np.inf)
    assert (idx == np.argsort(-s, axis=1)[:, :3]).all()


# --- vectors ------------------------------------------------------------------

def test_quantise_roundtrip_preserves_cosine_rank():
    from sklearn.decomposition import PCA

    v = unit_vecs(300, 384, seed=1)
    q, scale = quantise(v, dim=64)
    assert q.dtype == np.int8 and q.shape == (300, 64) and np.abs(q).max() <= 127
    deq = q.astype(np.float32) * scale
    ref = PCA(64, random_state=42).fit_transform(v)
    ref /= np.linalg.norm(ref, axis=1, keepdims=True)

    def top1(m):
        s = m @ m.T
        np.fill_diagonal(s, -np.inf)
        return s.argmax(axis=1)

    assert (top1(deq) == top1(ref)).mean() >= 0.95


def test_vectors_bin_header(tmp_path):
    q = np.zeros((300, 64), dtype=np.int8)
    q[0, 0] = -127
    write_vectors_bin(tmp_path / "v.bin", q, 0.0123)
    b = (tmp_path / "v.bin").read_bytes()
    assert b[:4] == b"FSV1"
    n, dim, scale = struct.unpack("<IIf", b[4:16])
    assert (n, dim) == (300, 64) and scale == pytest.approx(0.0123)
    assert len(b) == 16 + 300 * 64
    assert struct.unpack("<b", b[16:17])[0] == -127


# --- people -------------------------------------------------------------------

def f(year, title, directors=(), cast=()):
    return {
        "year": year,
        "title": title,
        "directors": [{"id": i, "name": f"D{i}"} for i in directors],
        "cast": [{"id": i, "name": f"P{i}", "order": o} for i, o in cast],
    }


def test_people_actor_counts_only_top5_billing():
    films = [
        f(2000, "A", cast=[(7, 2)]),
        f(2001, "B", cast=[(7, 7)]),
        f(2002, "C", cast=[(7, 0)]),
    ]
    people = build_people(films)
    x = next(p for p in people["actors"] if p["id"] == 7)
    assert x["films"] == [0, 2]


def test_people_drops_single_film_people_and_sorts_by_year_then_title():
    films = [
        f(2010, "Zeta", directors=[1]),
        f(1999, "Old", directors=[1, 2]),
        f(2010, "Alpha", directors=[1]),
    ]
    people = build_people(films)
    ids = [p["id"] for p in people["directors"]]
    assert ids == [1]  # director 2 has one film
    assert people["directors"][0]["films"] == [1, 2, 0]  # Old 1999, Alpha 2010, Zeta 2010
    assert people["directors"][0]["name"] == "D1"


def test_people_sorted_by_count_then_name():
    films = [f(2000 + i, f"T{i}", directors=[1] + ([2] if i < 3 else [])) for i in range(4)]
    people = build_people(films)
    assert [p["id"] for p in people["directors"]] == [1, 2]
