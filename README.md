# Filmstellar

An interactive star map of cinema. Every film is a star; similar films sit close together; pick a director, actor or genre and a constellation joins their films across the sky.

**Live:** https://filmstellar.vercel.app/

About 12.7k films, laid out by what they're about and who made them. Try a director's constellation (for example [Denis Villeneuve](https://filmstellar.vercel.app/#/director/137427)), a genre ([Horror](https://filmstellar.vercel.app/#/genre/horror)), or open a film ([Inception](https://filmstellar.vercel.app/#/film/27205)) to see its kindred films and filming locations.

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

## Attribution

This product uses the TMDB API but is not endorsed or certified by TMDB. Filming locations from Wikidata (CC0). Map tiles © OpenStreetMap contributors.
