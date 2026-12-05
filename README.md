# Filmstellar

An interactive star map of cinema. Every film is a star; similar films sit close together; pick a director, actor or genre and a constellation joins their films across the sky.

**Live:** https://filmstellar.vercel.app/

About 12.7k films, laid out by what they're about and who made them. Try a director's constellation (for example [Denis Villeneuve](https://filmstellar.vercel.app/#/director/137427)), a genre ([Horror](https://filmstellar.vercel.app/#/genre/horror)), or open a film ([Inception](https://filmstellar.vercel.app/#/film/27205)) to see its kindred films and filming locations.

## Features

- **Constellations:** pick a director, actor or genre and their films join across the sky.
- **Film panel:** kindred films, filming locations, where to watch (Stream / Rent / Buy in 15 countries) and the trailer.
- **Franchise lines:** a film in a series shows its collection as a silver line, in release order.
- **Journeys:** the shortest chain of kindred films between any two films, shareable as a link.
- **Filters:** genre, decade, rating, hidden gems, and a world cinema lens (country, language, Outside Hollywood).
- **Surprise me:** a random hidden gem, tuned to your taste picks.
- **Taste picks and your sky:** suggestions from films you love; watchlist films glow as rings on the map.
- **First-visit tour** of all of the above.

- Spec: [docs/specs/filmstellar-v1.md](docs/specs/filmstellar-v1.md)
- Plan: [docs/superpowers/plans/2026-12-04-filmstellar-v1.md](docs/superpowers/plans/2026-12-04-filmstellar-v1.md)

## Frontend

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # vitest
npm run build      # static site in dist/
```

The site reads precomputed data from `public/data/movie/`, which is committed — no Python needed to build or deploy.

## Data pipeline (optional, to rebuild the data)

Requires Python 3.10+ and a free TMDB API key.

```bash
py -3.10 -m venv .venv
.venv/Scripts/python -m pip install torch --index-url https://download.pytorch.org/whl/cpu
.venv/Scripts/python -m pip install -r pipeline/requirements.txt
cp .env.example .env   # then set TMDB_API_KEY

.venv/Scripts/python -m pipeline.build --media movie --limit 500   # quick sample
.venv/Scripts/python -m pipeline.build --media movie               # full catalog
.venv/Scripts/python -m pipeline.build --media movie --export-only # re-export from caches: no network, same map
.venv/Scripts/python -m pytest
```

Raw API responses and embeddings are cached in `pipeline/cache/` (git-ignored), so reruns only fetch what is new.

### Where to watch: monthly refresh

Streaming availability changes, so refresh it about once a month. This refetches providers and trailers for every film (~11 minutes at TMDB's rate limit) and re-exports. The map layout doesn't change.

```bash
.venv/Scripts/python -m pipeline.extras --media movie --refresh
```

Then commit `public/data/movie/` and deploy.

## Attribution

This product uses the TMDB API but is not endorsed or certified by TMDB. Streaming availability by JustWatch (via TMDB). Filming locations from Wikidata (CC0). Map tiles © OpenStreetMap contributors.
