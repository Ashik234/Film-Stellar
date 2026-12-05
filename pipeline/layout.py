"""Step 3: UMAP to 2D, KMeans regions on the 2D layout, auto-named clusters.

    python -m pipeline.layout --media movie
"""
from __future__ import annotations

import argparse
import math
from collections import Counter

import numpy as np

from . import config
from .io import read_json, write_json_atomic

WORLD = 1000.0
# TMDB keywords that say nothing about a film's mood or subject.
KEYWORD_STOPLIST = {
    "duringcreditsstinger", "aftercreditsstinger", "woman director", "based on novel or book",
    "sequel", "remake", "based on comic", "based on true story", "biography", "3d", "imax",
}


def project_2d(vecs: np.ndarray) -> np.ndarray:
    import umap

    xy = umap.UMAP(n_components=2, metric="cosine", n_neighbors=15, min_dist=0.1, random_state=42).fit_transform(vecs)
    xy = xy - xy.min(axis=0)
    return (xy / xy.max() * WORLD).astype(np.float32)


def choose_kmeans(xy: np.ndarray, ks: range = range(12, 21)) -> np.ndarray:
    from sklearn.cluster import KMeans
    from sklearn.metrics import silhouette_score

    best, best_score = None, -2.0
    sample = min(len(xy), 5000)
    for k in ks:
        labels = KMeans(n_clusters=k, n_init=10, random_state=42).fit_predict(xy)
        score = silhouette_score(xy, labels, sample_size=sample, random_state=42)
        if score > best_score:
            best, best_score = labels, score
    return best


def _ctfidf(docs: list[Counter]) -> list[list[str]]:
    """Return each cluster's terms ranked by class-based TF-IDF."""
    total = Counter()
    for d in docs:
        total.update(d)
    avg = sum(sum(d.values()) for d in docs) / max(len(docs), 1)
    ranked = []
    for d in docs:
        n = sum(d.values()) or 1
        scores = {t: (c / n) * math.log(1 + avg / total[t]) for t, c in d.items()}
        ranked.append(sorted(scores, key=lambda t: (-scores[t], t)))
    return ranked


def _cap(term: str) -> str:
    return term[:1].upper() + term[1:]


def name_clusters(labels: np.ndarray, films: list[dict], overrides: dict[str, str] | None = None) -> list[str]:
    k = int(labels.max()) + 1
    gdocs = [Counter() for _ in range(k)]
    kdocs = [Counter() for _ in range(k)]
    for lab, f in zip(labels.tolist(), films):
        gdocs[lab].update(f.get("genres") or [])
        kdocs[lab].update(t for t in (f.get("keywords") or []) if t.lower() not in KEYWORD_STOPLIST)
    granked, kranked = _ctfidf(gdocs), _ctfidf(kdocs)

    names: list[str] = []
    used: set[str] = set()
    for c in range(k):
        if overrides and str(c) in overrides:
            name = overrides[str(c)]
        else:
            genre = granked[c][0] if granked[c] else "Mixed"
            name = genre
            for kw in kranked[c] or [None]:
                name = f"{genre} · {_cap(kw)}" if kw else genre
                if name not in used:
                    break
            n = 2
            base = name
            while name in used:
                name, n = f"{base} {n}", n + 1
        used.add(name)
        names.append(name)
    return names


def medoids(xy: np.ndarray, labels: np.ndarray) -> list[tuple[float, float]]:
    out = []
    for c in range(int(labels.max()) + 1):
        pts = xy[labels == c]
        centre = pts.mean(axis=0)
        m = pts[np.argmin(((pts - centre) ** 2).sum(axis=1))]
        out.append((float(m[0]), float(m[1])))
    return out


def run(media: str) -> dict:
    cache = config.cache_dir(media)
    films = read_json(cache / "films.json")
    vecs = np.load(cache / "embeddings.npy")
    xy = project_2d(vecs)
    labels = choose_kmeans(xy)
    ov_path = config.ROOT / "pipeline" / "overrides" / f"cluster_names.{media}.json"
    overrides = read_json(ov_path) if ov_path.exists() else None
    names = name_clusters(labels, films, overrides)
    centres = medoids(xy, labels)
    out = {
        "xy": [[round(float(x), 1), round(float(y), 1)] for x, y in xy],
        "cluster": labels.tolist(),
        "clusters": [{"name": n, "x": round(x, 1), "y": round(y, 1)} for n, (x, y) in zip(names, centres)],
    }
    write_json_atomic(cache / "layout.json", out)
    counts = Counter(labels.tolist())
    for i, n in enumerate(names):
        print(f"  [{i:2d}] {counts[i]:5d}  {n}")
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--media", default="movie")
    run(ap.parse_args().media)


if __name__ == "__main__":
    main()
