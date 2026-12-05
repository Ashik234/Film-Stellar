import numpy as np

from pipeline.layout import choose_kmeans, medoids, name_clusters


def blobs():
    rng = np.random.default_rng(0)
    centers = np.array([[100.0, 100.0], [800.0, 150.0], [450.0, 850.0]])
    return np.concatenate([c + rng.normal(0, 30, size=(200, 2)) for c in centers])


def test_choose_kmeans_picks_k_in_range_and_is_deterministic():
    xy = blobs()
    a = choose_kmeans(xy)
    b = choose_kmeans(xy)
    assert 12 <= len(set(a.tolist())) <= 20
    assert (a == b).all()


def film(genres, keywords):
    return {"genres": genres, "keywords": keywords}


def test_name_clusters_uses_distinctive_terms():
    films = [film(["Horror", "Thriller"], ["slasher", "murder"]) for _ in range(10)]
    films += [film(["Comedy", "Thriller"], ["wedding", "murder"]) for _ in range(10)]
    labels = np.array([0] * 10 + [1] * 10)
    names = name_clusters(labels, films)
    assert names[0] == "Horror · Slasher"
    assert names[1] == "Comedy · Wedding"


def test_name_clusters_never_duplicates():
    films = [film(["Drama"], ["family", "grief"]) for _ in range(10)]
    films += [film(["Drama"], ["family", "war"]) for _ in range(10)]
    films += [film(["Action"], ["heist"]) for _ in range(10)]
    labels = np.array([0] * 10 + [1] * 10 + [2] * 10)
    names = name_clusters(labels, films)
    assert len(set(names)) == 3


def test_name_clusters_override_wins():
    films = [film(["Horror"], ["slasher"])] * 3 + [film(["Comedy"], ["wedding"])] * 3
    labels = np.array([0, 0, 0, 1, 1, 1])
    assert name_clusters(labels, films, overrides={"1": "Screwball"})[1] == "Screwball"


def test_medoids_returns_member_point():
    xy = np.array([[0.0, 0.0], [1.0, 0.0], [2.0, 0.0], [10.0, 10.0]])
    labels = np.array([0, 0, 0, 1])
    m = medoids(xy, labels)
    assert m[0] == (1.0, 0.0) and m[1] == (10.0, 10.0)
