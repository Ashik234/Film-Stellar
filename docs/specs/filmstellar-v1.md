# Filmstellar v1 — design spec

Status: draft for approval · 2026-12-04

## 1. Intent

Filmstellar is a static website where every film is a star on a dark, pannable, zoomable sky. Similar films sit close together, so genres and moods form regions. It is built for cinephiles, so the defining feature is **who made a film**: pick a director, an actor or a genre and a dashed, glowing constellation joins their films across the sky.

It takes its idea from tryanimatrix.vercel.app but shares none of its look, wording or structure. A TV sister site (Seriesstellar) will reuse the data pipeline later.

### Goals
- About 10k films drawn smoothly (60 fps) on Canvas 2D, with a first load well under the inspiration site's 9.5 MB.
- Director, Actor and Genre constellations as the signature feature.
- Film panel, fuzzy search, filters with a hidden-gems toggle, taste picks, a watchlist and filming locations.
- Everything precomputed offline. The site is static files only.

### Non-goals (v1)
User accounts, any server or database, LLMs, model training, palette-coloured stars, the decade time-lapse, TV series. (Cinematographer and composer modes were dropped at the owner's request on 2026-12-05.) Planned next updates are in `docs/roadmap.md`.

### Anti-goals (a failure even if it "works")
- Copying Animatrix's visuals, copy or layout.
- Taste picks that average 2D map positions instead of the full embedding vectors.
- Blocking the first paint on large payloads such as details, vectors or people.
- Showing an empty map when a film has no known filming locations.
- Hard-coding `movie` so deeply that TV needs a rewrite.

## 2. Constraints
- **Frontend:** Vite, React and TypeScript, deployed to Vercel as a static site. The map is one Canvas 2D component.
- **Pipeline:** Python scripts in `pipeline/`. Outputs are committed under `public/data/`, so the site builds without Python.
- **Secrets:** `TMDB_API_KEY` lives in `.env`, which is gitignored. The pipeline accepts either a v3 key or a v4 read token.
- **Attribution:** the footer carries TMDB's notice and logo, plus credits to Wikidata and OpenStreetMap.
- **Local machine:** Windows, Python 3.10 and Node 22. There is no CUDA GPU, so embeddings run on the CPU (bge-small, about 10k texts, a few minutes).

## 3. Approaches considered

The stack is fixed by the brief. The real choices were these:

| Decision | Options | Pick and why |
|---|---|---|
| Clustering | HDBSCAN on full vectors; KMeans on full vectors; **KMeans on the 2D UMAP layout** | **KMeans on 2D.** Regions must be spatially contiguous on the map for labels to make sense. HDBSCAN leaves a large noise class and needs a compiler on Windows. k is chosen in the range 12–20 by silhouette score. |
| Genre-constellation MST | Precompute in the pipeline; **compute in the browser** | **Browser.** Prim's algorithm over 150 points in 2D takes under 1 ms, and no extra data is needed. The MST uses 2D map distance, so lines stay short and readable and bridge films visibly pull across regions. |
| Star rendering | One arc per star per frame; **pre-rendered glow sprites per size bucket plus `drawImage`**; WebGL | **Sprites.** This holds 60 fps at 10k on Canvas 2D and stays within the brief's Canvas requirement. |
| Data split | One JSON file; **a small columnar `map.json` plus lazy chunks** | **Split.** First paint needs only `map.json`. |
| Taste similarity in the browser | Full 384-d float32 (15 MB); **PCA-64 int8 (about 0.6 MB)** | **PCA int8**, as the brief asks. Load it only when the Taste picks panel first opens. |

## 4. Data pipeline

Commands are run as `python -m pipeline.<step> --media movie [--limit N]`. Each step reads the previous step's output from `pipeline/cache/<media>/` (gitignored) and writes final files to `public/data/<media>/`.

**Media adapter.** A `MediaAdapter` class owns everything specific to a media type: TMDB endpoints, how the "maker" is derived (crew job `Director` for films, `created_by` for TV later), the year field, and the Wikidata id property (`P4947` for films, `P4983` for TV). Only `MovieAdapter` is implemented in v1.

1. **fetch** — the catalog is **pool A plus pool B** (decided 2026-12-04). TMDB counts on that date:
   - **Pool A:** all films with `vote_count ≥ 300`, 11,633 films.
   - **Pool B (canon top-up):** films with `100 ≤ vote_count < 300` and `vote_average ≥ 7.3`, 1,434 films (about 317 of them from before 1980).
   - The total is about 13k films before filtering, and the performance and size budgets are sized for 13k.
   - **Fetching both pools:** TMDB's discover endpoint returns at most 500 pages (10k results) per query, so each pool is fetched as several discover queries, each covering a range of release years and each holding fewer than 10k films.
   - **Filters applied after the detail fetch:**
     - runtime of 60 minutes or more (removes shorts);
     - no stand-up comedy specials (TMDB keyword "stand-up comedy");
     - a release date on or before the build date;
     - `include_adult=false`.
   - The build report prints the counts the filters removed.
   - Fetch each film with `/movie/{id}?append_to_response=credits,keywords`, one call per film.
   - Cache the raw JSON per id in `cache/movie/tmdb/{id}.json`. A rerun fetches only ids that are not cached yet (`--refresh` forces a refetch).
   - Throttle to about 20 requests per second with a token bucket. On a 429, retry with backoff and honour `Retry-After`.
   - Normalise each film to: id, title, original title, year, runtime, language, genres, overview, keywords, directors (id and name), top 10 cast (id, name, order), poster path, vote average, vote count, popularity.
2. **embed**
   - Build one text per film: `"{title} ({year}). Genres: … Keywords: … Directed by … Starring … {overview}"`.
   - Encode it with `BAAI/bge-small-en-v1.5` (384-d, L2-normalised).
   - Cache the vectors in a `.npy` file keyed by a hash of each text, so unchanged films are not re-encoded.
3. **layout**
   - UMAP: cosine metric, `n_neighbors=15`, `min_dist=0.1`, `random_state=42` so the layout is reproducible.
   - Rescale the result to a 0–1000 world square.
   - Run KMeans on the 2D layout with k between 12 and 20, chosen by silhouette score.
   - Auto-name each cluster with c-TF-IDF over its genres and keywords, for example "Horror · Slasher". An optional `pipeline/overrides/cluster_names.<media>.json` lets a hand-picked name win.
4. **neighbours:** a chunked matrix product over the full 384-d vectors gives the top 20 cosine neighbours per film (excluding the film itself) with their scores.
5. **vectors:** PCA to 64 dimensions, L2-normalise each row, then quantise to symmetric int8 with one global scale. Write `vectors.bin`, which has a 16-byte header (magic, n, dim, scale) followed by rows in `map.json` index order: 10k × 64 = 640 KB.
6. **people:** for each director, list every film they directed, sorted by year. For each actor, list **only the films where they are billed in the top 5** (cast `order < 5`), sorted by year; their films billed 6th or lower are not included. Keep only people with at least 2 films.
7. **locations**
   - One SPARQL query against Wikidata: `?film wdt:P4947 ?tmdb; wdt:P915 ?loc. ?loc wdt:P625 ?coord` with English labels.
   - Filter the results to catalog ids and de-duplicate them.
   - Send a generic User-Agent, `Filmstellar-pipeline/0.1`.
8. **export**
   - Write the files listed in section 5.
   - Compute the hidden-gem thresholds from the data and write them into `map.json` meta.
   - Print a size report and fail if `map.json` is over 1 MB gzipped.

Python dependencies (`pipeline/requirements.txt`): requests, numpy, scikit-learn (KMeans, PCA, silhouette), umap-learn, sentence-transformers, python-dotenv, pytest.

## 5. Output files (`public/data/movie/`)

| File | Contents | Loaded | Target size (gzip) |
|---|---|---|---|
| `map.json` | Columnar arrays per film: `id, title, year, x, y, cluster, size, genres` (bitmask), `rating` (×10), `votes`, `poster`. `meta` holds the genre list, clusters (name and centroid), hidden-gem thresholds and the build date. | First paint | ≤ 600 KB |
| `details/NN.json` | 100 chunks keyed by `index % 100`. Each film has: overview, runtime, language, original title, directors, top 10 cast with person ids, and the 20 neighbour indices. | When a film panel opens | about 40 KB each |
| `people.json` | `directors` and `actors` arrays of `{id, name, films: [index…]}`, with films sorted by year. | Idle-time prefetch after first paint | ≤ 400 KB |
| `locations.json` | `{index: [{name, lat, lon}]}` | When the first film panel opens | ≤ 150 KB |
| `vectors.bin` | int8 PCA-64 vectors | When Taste picks first opens | about 640 KB |

Films are referenced by **map index**, not TMDB id, everywhere except URLs and outbound links. Indices are only valid within one build, and all files from a build ship together.

**First-load budget:** JS and CSS ≤ 250 KB gzipped, plus `map.json`, for about 1 MB in total. Leaflet is dynamically imported only when a film has locations.

## 6. Frontend

### Map (`StarMap.tsx`, Canvas 2D)
- **Camera and input**
  - The camera is `{cx, cy, zoom}` and the canvas is scaled for devicePixelRatio.
  - Pointer events handle drag-to-pan and pinch zoom. The wheel zooms around the cursor.
  - Inertia on release. Zoom is clamped to roughly 0.5×–40×.
- **Drawing layers**
  1. Sky gradient.
  2. Twinkling background stars, procedural with slight parallax.
  3. Region labels: faint, fade out at high zoom.
  4. Constellation lines.
  5. Film stars as glow sprites, about 8 size buckets.
  6. Labels.
  7. Hover and selection rings.
- **Star size and labels**
  - Star size combines `log(votes)`, used as the stable popularity signal (TMDB's `popularity` swings with trends), with rating.
  - At high zoom, labels appear for the biggest on-screen stars, avoiding collisions with a simple occupancy grid.
- **Hit-testing and redraws**
  - Hit-testing uses a uniform grid spatial hash in world space with the nearest star within a pixel radius.
  - Frames redraw only when something is dirty or an animation is active (twinkle at a low rate, constellation dash crawl, camera tweens).
- **Interaction:** hovering shows a tooltip with title, year, director, rating and genres; after about 250 ms of resting on a star, the w92 poster appears (it comes from the lazily loaded details chunk, so quick sweeps load nothing). A click opens the film panel; in a constellation mode it switches the constellation (see below).

### Film panel
- Contents:
  - Poster (w342), title, year, runtime and rating.
  - Genres as chips.
  - Director and top cast. A name is a button that opens that person's constellation if the person is in `people.json`, and plain text if not (for example, cast billed 6th to 10th, or someone with only one film in the catalog).
  - Synopsis.
  - **Kindred films**: the 20 nearest neighbours, clickable, also drawn as faint rays from the film's star.
  - Watchlist controls.
  - **Filming locations** (see below).
  - An outbound TMDB link.
- On desktop it is a right-hand side panel. Below 720 px it becomes a draggable bottom sheet.

### Constellations
- **Switcher:** Director / Actor / Genre / Off, plus a searchable list showing film counts (people with 2 or more films, all genres).
- **Director / Actor:** a polyline through the person's films in release order (ties broken by title). Each linked star gets a `Title 'YY` label. A side list shows the filmography by year, and clicking an entry flies the camera to that film.
- **Genre:** the top 150 films of the genre by vote count, joined by a minimum spanning tree over 2D map positions (Prim's algorithm, computed on demand and memoised).
- **Clicking a star while a mode is active** switches to that film's first-billed director, its top-billed actor (lowest `order` among people in the list), or its first TMDB genre.
- **Rendering:**
  - Non-members dim to about 20% opacity.
  - Lines are gold, dashed and glow (a stroke with shadowBlur, or a wide low-alpha pass under a thin pass).
  - `lineDashOffset` animates so the dashes crawl slowly along the line.
- **Fitting the view:** the camera tweens to fit the constellation.
- **Mode registry:** `{key, label, list, build(selection) → {members, edges, labels, ordered}, fromFilm}`, so a new mode is a new entry.

### Search
- An instant fuzzy search (Fuse.js) over titles (with year) and people names. People names come from `people.json`, so people results appear once it has loaded.
- Choosing a result either flies to the film and opens its panel, or opens the person's constellation.
- Keyboard: `/` focuses the search, arrow keys move through results and Enter selects.

### Filters
- Controls:
  - Genre multi-select (a film matches if it has any of the chosen genres).
  - Minimum rating slider.
  - Decade chips.
  - **Hidden gems** toggle.
- **Hidden-gem thresholds:** rating ≥ the catalog's 85th percentile and votes ≤ the catalog's 35th percentile. Both are computed in the pipeline and printed in the build report, so they can be tuned.
- Films that don't match are dimmed to about 8%, not hidden, so the shape of the map stays readable. A count shows how many films match.

### Taste picks
- **Picks:** up to 10 films, added from search, the film panel or the Kindred list, and stored in localStorage.
- **Ranking:**
  - Weights are `w_i = 0.85^i`, so earlier picks count more.
  - The taste vector is `q = normalise(Σ w_i · v_i)` over the dequantised PCA-64 vectors.
  - Every film is scored by `cos(q, v_j)`.
  - Picks and films marked Watched are excluded.
- **Confident match:** the next-highest-scoring film not yet shown.
- **Wildcard:** drawn from ranks 40–400, keeping films with rating ≥ 7.3 whose map distance from the picks' centroid is above the median for that band. The pick is the one with the best `rating × score`.
- **"Next pair"** advances both lists, and films already shown are not repeated in the session.
- Both results are highlighted on the map with a ray from the picks.

### Watchlist
- Statuses are Watching / Plan / Watched, stored under the localStorage key `filmstellar:v1:watchlist` as `{tmdbId: status}`. Keying by TMDB id lets entries survive rebuilds.
- Every read and write is wrapped in try/catch, so the app keeps working when storage is blocked.
- A watchlist drawer is grouped by status.

### Filming locations
- The section appears only when `locations.json` has entries for the film; otherwise it does not render at all.
- It shows a mini Leaflet map with OpenStreetMap tiles, fitted to the film's pins, and each pin opens a popup with the place name. Leaflet is loaded lazily.
- Tile attribution follows the OSM requirements.

### Routing and deep links
Hash routes make views shareable: `#/film/{tmdbId}`, `#/director/{personId}`, `#/actor/{personId}`, `#/genre/{slug}`.

### Look and feel
The feel of the map and the constellation panel follows **tab A of `docs/reference/hooks-preview.html`**. Tabs B and C are out of scope. The values below are taken from that mockup.

- **Colour tokens:**

  | Token | Value |
  |---|---|
  | bg | `#07080d`, shifted slightly bluer to `#060810` |
  | panel | `#0f1119` |
  | line | `#232736` |
  | text | `#e9e6df` |
  | muted | `#8b8f9c` |
  | gold | `#d9b56a` |

  - The sky has a radial gradient from `#11131f` at the centre to `#06070b` at the edges.
  - Faint dust stars (`#cfd6ff`) twinkle gently.
- **Stars:**
  - Each star is a small core plus a radial glow of about 5× its radius, tinted by its region's hue (one muted hue per cluster).
  - About 300 of the brightest stars, spread evenly across regions, twinkle, each with its own slow phase. The rest are static so they can be rendered once into a cached layer, which keeps the map at 60 fps (decided 2026-12-05).
  - The hovered star gets a thin white ring.
- **Active constellation:**
  - Member stars grow (about 1.6×) and turn warm pale gold (`#ffe2a0`). Other stars drop to about 18–20% opacity.
  - Lines are gold: `lineWidth` 1.3, `shadowBlur` 10, dash `[5, 5]`, crawling at about 18 px/s.
  - Labels read `Title 'YY` in 11 px, placed up and to the right of the star.
  - In Genre mode, the line colour takes that genre's hue, as in the mockup, and the matching region label lights up in the same hue.
- **Region labels:** uppercase, letter-spaced, 11 px semibold, in `rgba(200,205,225,.28)`.
- **Constellation panel:**
  - The heading reads "Draw constellations by" in gold uppercase, followed by pill chips for the modes (the active chip is filled gold with dark text).
  - A one-line hint follows: career wording for person modes, and "crossover films pull lines between regions" for Genre.
  - Below that is a scrollable list of names with right-aligned counts (the active name has a gold border), then the filmography as `year · title` lines.
  - v1 adds a search box above the list. The mockup's Cinematographer and Composer chips are left out of v1.
- **Tooltip:** a dark rounded card with the title and year, the director and the genres, plus the small poster after a short hover. The mockup's palette swatch is left out (that belongs to tab B).
- **Gold** is reserved for active constellations, selection and primary UI.
- **Type:**
  - Wordmark: Cormorant Garamond (serif), "Film" in ivory and "stellar" in gold.
  - UI: Inter Tight.
  - Both fonts are self-hosted via @fontsource, so no third-party font requests are made.
- **Motion:** slow and quiet, and respects `prefers-reduced-motion` (no twinkle, no dash crawl, instant camera moves).
- **Responsive:** panels become bottom sheets below 720 px, there is no horizontal scroll, and touch targets are at least 44 px.
- **Footer:** TMDB logo and notice, plus Wikidata and OpenStreetMap credits.

### State
A small Zustand store holds camera intents, selection, mode, filters and taste picks. The canvas reads the store imperatively, so React re-renders never drive the frame loop.

## 7. Testing and verification
- **pytest:** normalisation, embedding-text builder, people index (the 2-or-more filter and the top-5 billing rule), int8 quantisation round-trip, export schema and the size budget.
- **Vitest:** spatial grid hit-testing, the MST (validity and total weight), taste ranking (weights, exclusions, Wildcard rules), `vectors.bin` decoding, the filter predicate and storage guards.
- **Real browser:** every phase is checked with Playwright: screenshots, interactions, console errors, and an FPS sample on the 10k build.

## 8. Phases

Each phase ends with a check in the real browser.

1. Scaffold the repo (Vite app, `pipeline/` package, `.gitignore`, `.env.example`) and run fetch with `--limit 500`.
2. Embed, layout, neighbours, vectors, people and export on the 500 films.
3. Star map: rendering, pan and zoom, hover tooltip, region labels, twinkle.
4. Film panel (with Kindred rays) and search.
5. Constellations: Director, Actor, Genre.
6. Filters and hidden gems.
7. Taste picks and watchlist.
8. Filming locations (pipeline step and panel section).
9. Full ~10k run, performance pass (FPS, payload report, Lighthouse), Vercel deploy.

## 9. Builder's calls (made without the owner; open to correction)
- **Performance target.** 60 fps is a hard target on desktop. On mid-range phones the aim is "smooth". Level-of-detail work is built in from phase 3, not left to phase 9:
  - Cull stars outside the view.
  - Cap devicePixelRatio at 2.
  - At low zoom, draw small stars as plain `fillRect` dots instead of sprites.
- **Media-agnostic frontend.** The frontend reads its data path, labels ("film" or "series", "Director" or "Creator") and route names from a small `media` config. This keeps a later TV site a config change, not a fork. Only the `movie` config exists in v1.
- **Rebuild cadence.** v1 is treated as a one-off build that can be rerun by hand. UMAP is seeded so that a rerun on the same data gives the same layout. Keeping the layout stable when the data changes (for example, by starting from the previous positions) is deferred.
- **Third-party terms.**
  - Map tiles come from OpenStreetMap's default servers, as the brief asks, behind a single tile-URL constant so they can be swapped for another provider if traffic grows.
  - TMDB's free API terms cover non-commercial use. If the site becomes commercial, that needs revisiting.
- **Left to the builder:** exact sprite sizes, easing curves, cluster label typography, Fuse.js thresholds, the colour of the Kindred rays, and the bottom-sheet snap points.

## 10. Open items (need the owner)
- **Deployment.** Vercel access is needed in phase 9 only.

Resolved on 2026-12-04:
- **Catalog:** pool A plus pool B.
- **Reference mockup:** added at `docs/reference/hooks-preview.html`.
- **TMDB key:** added to `.env` and verified.
