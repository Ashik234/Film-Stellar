"""Media adapters: everything that differs between movies and (later) TV series lives here."""
from __future__ import annotations

from datetime import date
from typing import Protocol, TypedDict


class Person(TypedDict):
    id: int
    name: str


class CastMember(TypedDict):
    id: int
    name: str
    order: int


class Film(TypedDict):
    id: int
    title: str
    original_title: str
    year: int | None
    release_date: str
    runtime: int
    language: str
    genres: list[str]
    overview: str
    keywords: list[str]
    directors: list[Person]
    cast: list[CastMember]
    poster: str
    vote_average: float
    vote_count: int
    popularity: float


class MediaAdapter(Protocol):
    key: str
    discover_path: str
    wikidata_tmdb_prop: str

    def detail_path(self, id: int) -> str: ...
    def pools(self) -> list[dict]: ...
    def normalise(self, raw: dict) -> Film: ...
    def keep(self, film: Film, today: date) -> tuple[bool, str]: ...


MIN_RUNTIME = 60
STANDUP_KEYWORD = "stand-up comedy"


class MovieAdapter:
    key = "movie"
    discover_path = "/discover/movie"
    wikidata_tmdb_prop = "P4947"

    def detail_path(self, id: int) -> str:
        return f"/movie/{id}"

    def pools(self) -> list[dict]:
        return [
            {"name": "A", "params": {"vote_count.gte": 300}},
            {"name": "B", "params": {"vote_count.gte": 100, "vote_count.lte": 299, "vote_average.gte": 7.3}},
        ]

    def normalise(self, raw: dict) -> Film:
        credits = raw.get("credits") or {}
        crew = credits.get("crew") or []
        seen: set[int] = set()
        directors: list[Person] = []
        for c in crew:
            if c.get("job") == "Director" and c["id"] not in seen:
                seen.add(c["id"])
                directors.append({"id": c["id"], "name": c["name"]})
        cast_sorted = sorted(credits.get("cast") or [], key=lambda c: c.get("order", 999))
        cast: list[CastMember] = [
            {"id": c["id"], "name": c["name"], "order": c.get("order", i)} for i, c in enumerate(cast_sorted[:10])
        ]
        release = raw.get("release_date") or ""
        kw = (raw.get("keywords") or {}).get("keywords") or []
        prod = raw.get("production_countries") or []
        prod_names = {c.get("iso_3166_1"): c.get("name") or "" for c in prod}
        origin = raw.get("origin_country") or []
        # origin_country is TMDB's primary country; production_countries is alphabetical (GB before US)
        country = origin[0] if origin else (prod[0].get("iso_3166_1") or "" if prod else "")
        lang = raw.get("original_language") or ""
        lang_name = next((l.get("english_name") or "" for l in raw.get("spoken_languages") or [] if l.get("iso_639_1") == lang), "")
        coll = raw.get("belongs_to_collection")
        return {
            "id": raw["id"],
            "title": raw.get("title") or raw.get("original_title") or "",
            "original_title": raw.get("original_title") or "",
            "year": int(release[:4]) if len(release) >= 4 and release[:4].isdigit() else None,
            "release_date": release,
            "runtime": raw.get("runtime") or 0,
            "language": raw.get("original_language") or "",
            "genres": [g["name"] for g in raw.get("genres") or []],
            "overview": raw.get("overview") or "",
            "keywords": [k["name"] for k in kw],
            "directors": directors,
            "cast": cast,
            "poster": raw.get("poster_path") or "",
            "vote_average": float(raw.get("vote_average") or 0),
            "vote_count": int(raw.get("vote_count") or 0),
            "popularity": float(raw.get("popularity") or 0),
            "country": country,
            "country_name": prod_names.get(country, ""),
            "language_name": lang_name,
            "collection": {"id": coll["id"], "name": coll.get("name") or ""} if coll and coll.get("id") else None,
        }

    def keep(self, film: Film, today: date) -> tuple[bool, str]:
        if film["year"] is None:
            return False, "no_year"
        try:
            if date.fromisoformat(film["release_date"]) > today:
                return False, "unreleased"
        except ValueError:
            return False, "no_year"
        if 0 < film["runtime"] < MIN_RUNTIME:
            return False, "short"
        if any(k.lower() == STANDUP_KEYWORD for k in film["keywords"]):
            return False, "standup"
        return True, ""


ADAPTERS: dict[str, MediaAdapter] = {"movie": MovieAdapter()}
