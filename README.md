# Filmstellar

**An interactive star map of cinema.** Every film is a star, similar films sit close together, and a director's, actor's or genre's films join into a constellation across the sky.

**[Open the live map →](https://filmstellar.vercel.app/)**

[![Christopher Nolan's films as a constellation on the Filmstellar star map](docs/images/filmstellar.jpg)](https://filmstellar.vercel.app/#/director/525)

About 12,700 films are laid out by what they're about and who made them, so neighbourhoods form on their own: heist thrillers, Studio Ghibli and anime, war epics, Bollywood romance.

Try a few:
- [Christopher Nolan's career](https://filmstellar.vercel.app/#/director/525) as a constellation.
- [Every horror film](https://filmstellar.vercel.app/#/genre/horror) at once.
- [Inception](https://filmstellar.vercel.app/#/film/27205): kindred films, where to watch it and its filming locations.
- [A journey from Inception to Spirited Away](https://filmstellar.vercel.app/#/journey/27205/129), one kindred film at a time.

## Features

### Explore the sky
- **Constellations.** Pick a director, actor or genre and their films join in release order, so you can trace a whole career across genres.
- **Journeys.** Pick any two films and see the shortest chain of kindred films between them, numbered stop by stop. The link is shareable.
- **Franchise lines.** Open a film from a series and a silver line joins the rest of the collection in release order.
- **Search.** Find any film, director or actor; "heat 1995" finds the right *Heat*.

### Find something to watch
- **Where to watch.** The film panel shows streaming, rental and purchase options in 15 countries: India, the US, the UK, Canada, Australia, Germany, France, Spain, Italy, Brazil, Mexico, Japan, South Korea, the Netherlands and Sweden. Your country is picked from your browser and can be changed, and each logo opens that service's search for the film.
- **Trailers.** Play a film's trailer in the panel. Nothing loads from YouTube until you click.
- **Surprise me.** Jump to a random hidden gem, tuned to your taste once you have picks.
- **Taste picks.** Add up to 10 films you love to get a confident match and a wildcard, ranked across the whole catalog.
- **Filters.** Narrow the sky by genre, decade, rating or hidden gems, or use the world cinema lens: country, original language and an "Outside Hollywood" switch.

### Make it yours
- **Watchlist and your sky.** Mark films Watching, Plan or Watched and they show as coloured rings on the map. "Show only my films" dims everything else, and the drawer shows which regions your watched films come from.
- **Film panel.** Cast and crew, kindred films with similarity scores, and filming locations on a map.
- **First-visit tour** of all of the above.

Everything you save (watchlist, picks, country) stays in your own browser. There are no accounts and no server.

## How it works

The site is static. A Python pipeline does the heavy lifting offline and writes compact data files that the browser loads.

1. **Catalog.** About 12,700 films come from TMDB: every film with 300+ votes, plus well-rated films (7.3+) with 100–299 votes.
2. **Meaning.** Each film's overview, genres, keywords, director and lead cast become a text embedding (`BAAI/bge-small-en-v1.5`).
3. **Map.** UMAP projects the embeddings into 2D, so similar films sit close together. KMeans groups the stars into regions, and the regions are named from their most distinctive keywords.
4. **Kindred films.** The 20 nearest neighbours of each film, by cosine similarity. These drive the film panel, taste picks and journeys.
5. **Extras.**
   - People with 2+ films become constellations.
   - Filming locations come from Wikidata.
   - TMDB collections become franchise lines.
   - Watch providers and trailers come from TMDB (JustWatch data) for 15 markets.
6. **Export.** A small `map.json` paints the first frame. Everything else (details, people, locations, taste vectors, the neighbour graph, watch data) loads lazily when it's first needed.

The frontend draws all 12,700 stars on a single Canvas 2D layer: a sprite atlas plus a cached star layer, which keeps panning at around 60 fps.

## Tech

- **Frontend:** Vite, React 18, TypeScript, Zustand, Fuse.js, Leaflet and Canvas 2D. Tests use Vitest.
- **Pipeline:** Python 3.10, sentence-transformers, umap-learn, scikit-learn and requests. Tests use pytest.
- **Hosting:** Vercel, as a static site with Vercel Analytics and Speed Insights.

## Run it locally

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # vitest
npm run build      # static site in dist/
```

The site reads precomputed data from `public/data/movie/`, which is committed. You don't need Python to build or deploy it.

## Rebuild the data (optional)

You need Python 3.10+ and a free [TMDB API key](https://www.themoviedb.org/settings/api).

```bash
py -3.10 -m venv .venv
.venv/Scripts/python -m pip install torch --index-url https://download.pytorch.org/whl/cpu
.venv/Scripts/python -m pip install -r pipeline/requirements.txt
cp .env.example .env   # then set TMDB_API_KEY

.venv/Scripts/python -m pipeline.build --media movie --limit 500   # quick sample
.venv/Scripts/python -m pipeline.build --media movie               # full catalog
.venv/Scripts/python -m pipeline.build --media movie --export-only # re-export from caches: no network, same map
.venv/Scripts/python -m pipeline.extras --media movie              # where to watch + trailers
.venv/Scripts/python -m pytest
```

Raw API responses and embeddings are cached in `pipeline/cache/`, which is git-ignored, so reruns only fetch what's new.

### Monthly refresh of where-to-watch data

Streaming availability changes, so refresh it about once a month. This command refetches providers and trailers for every film, which takes about 11 minutes at TMDB's rate limit, and then re-exports the data. The map layout doesn't change.

```bash
.venv/Scripts/python -m pipeline.extras --media movie --refresh
```

If any film fails to fetch, the export is skipped. Rerun the same command and it fills the gaps. When it succeeds, commit `public/data/movie/` and deploy.

## Project layout

```
src/
  map/            canvas renderer, camera, gestures, tooltip
  constellations/ director / actor / genre modes
  journey/        neighbour graph and shortest-path search
  watch/          where to watch, trailer, country detection
  panel/          film panel, kindred films, filming locations
  filters/  search/  taste/  storage/  tour/  routing/
pipeline/         fetch → embed → layout → neighbours → export (+ extras)
public/data/movie/  the exported data the site loads
docs/             spec, roadmap and implementation plans
```

More detail is in the [v1 spec](docs/specs/filmstellar-v1.md) and the [roadmap](docs/roadmap.md).

## Attribution

This product uses the TMDB API but is not endorsed or certified by TMDB. Streaming availability is provided by JustWatch (via TMDB). Filming locations come from Wikidata (CC0). Map tiles are © OpenStreetMap contributors. Trailers play from YouTube (youtube-nocookie.com).
