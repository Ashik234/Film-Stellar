"""People index: directors and top-billed actors -> their films (map indices)."""
from __future__ import annotations


def build_people(films: list[dict], min_films: int = 2, top_billed: int = 5) -> dict:
    def collect(pairs):
        names: dict[int, str] = {}
        films_of: dict[int, list[int]] = {}
        for pid, name, i in pairs:
            names.setdefault(pid, name)
            lst = films_of.setdefault(pid, [])
            if not lst or lst[-1] != i:
                lst.append(i)
        out = []
        for pid, idxs in films_of.items():
            if len(idxs) < min_films:
                continue
            idxs = sorted(set(idxs), key=lambda i: (films[i]["year"] or 0, films[i]["title"]))
            out.append({"id": pid, "name": names[pid], "films": idxs})
        out.sort(key=lambda p: (-len(p["films"]), p["name"]))
        return out

    directors = ((d["id"], d["name"], i) for i, f in enumerate(films) for d in f["directors"])
    actors = (
        (c["id"], c["name"], i) for i, f in enumerate(films) for c in f["cast"] if c["order"] < top_billed
    )
    return {"directors": collect(directors), "actors": collect(actors)}
