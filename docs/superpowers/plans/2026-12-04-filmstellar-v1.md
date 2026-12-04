# Filmstellar v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a static website where about 13k films are stars on a pannable, zoomable sky. It has Director, Actor and Genre constellations, a film panel, search, filters, taste picks, a watchlist and filming locations.

**Architecture:**
- An offline Python pipeline (`pipeline/`) turns TMDB and Wikidata data into static files under `public/data/movie/`.
- A Vite, React and TypeScript single-page app renders them. The map is one Canvas 2D component driven by an imperative renderer. React owns only the panels.
- There is no runtime backend.

**Tech Stack:**
- **Python 3.10:** requests, numpy, scikit-learn, umap-learn, sentence-transformers (`BAAI/bge-small-en-v1.5`), python-dotenv, pytest.
- **Frontend (Node 22):** Vite 5, React 18, TypeScript 5, Zustand 4, Fuse.js 7, Leaflet 1.9, @fontsource (Cormorant Garamond, Inter Tight), Vitest.
- **Browser checks:** the Playwright MCP.

**Spec:** `docs/specs/filmstellar-v1.md`, which every executor reads alongside this plan. The visual reference is tab A of `docs/reference/hooks-preview.html`.

## Global Constraints

- **Media type:** the pipeline is generic over `movie | tv`, but only `movie` is implemented. All paths include the media key: `pipeline/cache/{media}/` and `public/data/{media}/`.
- **Secrets:** `TMDB_API_KEY` is read from `.env`. A 32-character value is a v3 key and is sent as the `api_key` query parameter; anything else is a v4 token, sent as `Authorization: Bearer`. The key is never logged or committed.
- **Catalog:**
  - Pool A: `vote_count ≥ 300`.
  - Pool B: `100 ≤ vote_count < 300` and `vote_average ≥ 7.3`.
  - Then: `include_adult=false`, runtime ≥ 60 minutes, no keyword "stand-up comedy", release date ≤ build date, and the year must be present.
- **Throttling:** TMDB requests are capped at 20 per second. On a 429, honour `Retry-After` and retry up to 5 times.
- **Embeddings:** `BAAI/bge-small-en-v1.5`, L2-normalised, 384 dimensions.
- **Layout:**
  - UMAP with `metric="cosine", n_neighbors=15, min_dist=0.1, random_state=42`, rescaled to a 0–1000 world.
  - KMeans on the 2D layout with k between 12 and 20, chosen by silhouette score, `random_state=42`.
- **Neighbours:** the top 20 by cosine similarity on the full 384-d vectors, excluding the film itself.
- **Taste vectors:**
  - PCA to 64 dimensions, then L2-normalise each row and quantise to int8 with one global symmetric scale.
  - File format: header = magic `FSV1` (4 bytes), then `uint32 n`, `uint32 dim` and `float32 scale`, all little-endian (16 bytes in total). The rows follow in map-index order.
- **People:**
  - Directors: all films they directed.
  - Actors: only films where their cast `order < 5`.
  - Keep only people with at least 2 films. Each person's films are sorted by year, then title.
- **Genre constellation:** the 150 films with the most votes in the genre, joined by Prim's minimum spanning tree on the map's x and y positions.
- **Hidden gems:** `rating ≥ 85th percentile` and `votes ≤ 35th percentile` across the catalog.
- **Taste ranking:**
  - Pick weights are `0.85^i` (i = 0 for the first pick).
  - The Wildcard comes from ranks 40–400, has `rating ≥ 7.3` and a map distance from the picks' centroid above the median of that band, and maximises `rating × score`.
  - At most 10 picks.
- **Storage:** every localStorage key starts with `filmstellar:v1:`. Every access goes through `safeStorage`, which uses try/catch.
- **Dimming:** a constellation dims non-members to 0.2 opacity. A filter dims non-matching films to 0.08.
- **Look** (from tab A of the mockup):
  - Tokens: bg `#060810`, panel `#0f1119`, line `#232736`, text `#e9e6df`, muted `#8b8f9c`, gold `#d9b56a`.
  - Member stars are `#ffe2a0`.
  - Constellation lines: `lineWidth` 1.3, `shadowBlur` 10, dash `[5,5]`, crawling at 18 px/s.
  - Star labels read `Title 'YY` in 11 px.
- **Size budgets:**
  - `map.json` ≤ 600 KB gzipped (the export fails above 1 MB).
  - Initial JS and CSS ≤ 250 KB gzipped.
  - Leaflet is dynamically imported.
- **Mobile:** below 720 px, panels become bottom sheets. There is no horizontal scroll, and touch targets are at least 44 px.
- **Motion:** `prefers-reduced-motion` turns off twinkle and the dash crawl, and makes camera moves instant.
- **Attribution:** the footer shows the TMDB logo with "This product uses the TMDB API but is not endorsed or certified by TMDB.", plus Wikidata and OpenStreetMap credits.
- **Map indices:** films are referenced by map index (the order in `map.json`, sorted by votes descending), except in URLs and localStorage, which use the TMDB id.
- **Cache-busting:** every data fetch appends `?v={meta.built}`.

## Review Focus

1. **A fetch interrupted by a 429, a network error or Ctrl-C.** A rerun must resume from the cache without corrupt files. Raw responses are written atomically (temp file, then rename). Test: `test_atomic_write_leaves_no_partial_file` (Task 2).
2. **localStorage blocked or holding corrupt JSON.** The watchlist and picks must fall back to empty and the app must keep running. Test: `safeStorage returns fallback when getItem throws / JSON is corrupt` (Task 17).
3. **A small or saturated catalog, or picks that exclude most films**, which would leave the Wildcard band empty. The Wildcard must relax its rules and then return `null`, never throw. Test: `pickPair returns wildcard null when band empty` (Task 18).
4. **A film with no poster, overview, director or cast.** The embedding text skips empty parts and the panel shows a placeholder, never a broken image. Tests: `test_build_text_skips_empty_fields` (Task 3), `FilmPanel renders placeholder without poster` (Task 11).
5. **A deep link to a TMDB id or person not in the catalog** (for example `#/film/999999999`). The link is ignored and the map loads normally. Test: `resolveRoute returns null for unknown ids` (Task 10).

---

## Phase 1: scaffold and fetch

### Task 1: Repository scaffold

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/styles/tokens.css`, `src/styles/global.css`, `.env.example`, `pipeline/__init__.py`, `pipeline/requirements.txt`, `pipeline/config.py`, `pipeline/tests/__init__.py`, `README.md`
- Existing: `.gitignore` (already ignores `.env`, `pipeline/cache/`, `node_modules/`, `.venv/`)

**Interfaces:**
- Produces:
  - `pipeline.config.cache_dir(media: str) -> Path`, which returns `pipeline/cache/{media}`.
  - `pipeline.config.out_dir(media: str) -> Path`, which returns `public/data/{media}`.
  - `pipeline.config.api_key() -> str`, which loads `.env` and raises `RuntimeError("TMDB_API_KEY missing")` if the key is not set.
  - The npm scripts `dev`, `build`, `preview`, `test` (`vitest run`) and `typecheck` (`tsc --noEmit`).

- [ ] **Step 1:** First commit on `main`, holding only the docs and `.gitignore`. Then branch to `feat/v1`.
  ```bash
  git add .gitignore docs && git commit -m "docs: Filmstellar v1 spec, plan and reference mockup"
  git checkout -b feat/v1
  ```
- [ ] **Step 2:** Scaffold Vite with React and TypeScript in the repo root (`npm create vite@5 . -- --template react-ts`, keeping the existing files).
  - Add `zustand@4`, `fuse.js@7` and `vitest@1` as dependencies, plus `@fontsource/cormorant-garamond` and `@fontsource/inter-tight`.
  - `tokens.css` defines the Global Constraints colours as CSS variables, and `global.css` sets `body` to `background: var(--bg)`, `overflow: hidden`.
  - `App.tsx` renders the wordmark: Film in ivory, "stellar" in gold, set in Cormorant Garamond.
- [ ] **Step 3:** Set up Python.
  - Create `.venv` with `py -3.10 -m venv .venv` and install `pipeline/requirements.txt`.
  - Pins: `requests>=2.31`, `numpy>=1.26,<2`, `scikit-learn>=1.4`, `umap-learn>=0.5.5`, `sentence-transformers>=2.7`, `python-dotenv>=1.0`, `pytest>=8`.
  - Install torch from the CPU wheel index: `pip install torch --index-url https://download.pytorch.org/whl/cpu`.
- [ ] **Step 4:** Write `pipeline/config.py`, and `.env.example` containing `TMDB_API_KEY=`.
- [ ] **Step 5: Verify.** All three must succeed:
  - `npm run build`
  - `npm run dev`: open it with the Playwright MCP and screenshot the wordmark on a dark background with no console errors.
  - `.venv/Scripts/python -c "import pipeline.config as c; print(bool(c.api_key()))"` prints `True`.
- [ ] **Step 6: Commit:** `chore: scaffold Vite app and Python pipeline`

### Task 2: TMDB client and fetch step

**Files:**
- Create: `pipeline/tmdb.py`, `pipeline/media.py`, `pipeline/fetch.py`, `pipeline/io.py`
- Test: `pipeline/tests/test_fetch.py`

**Interfaces:**
- Produces:
  - `io.write_json_atomic(path: Path, obj) -> None` and `io.read_json(path) -> Any`.
  - `class TmdbClient(api_key: str, rps: float = 20)` with `.get(path: str, **params) -> dict`, which applies the token bucket and the 429 retry.
  - `split_year_ranges(count: Callable[[int, int], int], lo: int, hi: int, cap: int = 9500) -> list[tuple[int, int]]`.
  - `class MediaAdapter(Protocol)` with:
    - `key`
    - `discover_path`
    - `detail_path(id)`
    - `pools() -> list[dict]`, the discover params per pool
    - `normalise(raw: dict) -> Film`
    - `keep(film: Film, today: date) -> tuple[bool, str]`, which returns whether to keep the film and, if not, a reason
    - `wikidata_tmdb_prop`, which is `"P4947"`
  - `MovieAdapter` and `ADAPTERS = {"movie": MovieAdapter()}`.
  - The `Film` TypedDict:
    - `id, title, original_title, year, release_date, runtime, language, genres: list[str], overview, keywords: list[str], poster, vote_average, vote_count, popularity`
    - `directors: list[{id, name}]`
    - `cast: list[{id, name, order}]`, holding the top 10 by `order`
  - CLI: `python -m pipeline.fetch --media movie [--limit N] [--refresh]`.
    - Raw responses go to `cache/{media}/tmdb/{id}.json`.
    - The output is `cache/{media}/films.json` (a list of `Film`, sorted by `vote_count` descending), and the drop counts are printed.
    - `--limit N` takes the top N of pool A plus the top `N // 8` of pool B.

- [ ] **Step 1: Write the failing tests.**
  ```python
  def test_split_year_ranges_bisects_until_under_cap():
      counts = {y: 400 for y in range(1900, 2027)}           # 50,800 total
      count = lambda a, b: sum(counts[y] for y in range(a, b + 1))
      ranges = split_year_ranges(count, 1900, 2026, cap=9500)
      assert all(count(a, b) <= 9500 for a, b in ranges)
      assert ranges[0][0] == 1900 and ranges[-1][1] == 2026
      assert all(ranges[i][1] + 1 == ranges[i + 1][0] for i in range(len(ranges) - 1))

  def test_normalise_movie_extracts_directors_and_top10_cast(): ...
      # fixture raw with 2 directors in crew, 14 cast with shuffled order
      # → film["directors"] == 2 entries; len(film["cast"]) == 10; cast orders == 0..9

  def test_keep_rejects_short_standup_future_and_missing_year():
      # runtime 45 → (False, "short"); keyword "stand-up comedy" → (False, "standup");
      # release_date after today → (False, "unreleased"); release_date "" → (False, "no_year");
      # normal film → (True, "")

  def test_atomic_write_leaves_no_partial_file(tmp_path, monkeypatch):
      # make json.dump raise midway → target path does not exist, no *.tmp left behind
  ```
- [ ] **Step 2:** Run `.venv/Scripts/python -m pytest pipeline/tests/test_fetch.py -v`. Expected: FAIL, with import errors.
- [ ] **Step 3: Implement.**
  - `split_year_ranges`: if `count(lo, hi) <= cap` or `lo == hi`, return `[(lo, hi)]`. Otherwise split at the midpoint and recurse on both halves.
  - The discover query uses `primary_release_date.gte/lte` and `sort_by=vote_count.desc`, and pages through up to `total_pages`.
  - The detail fetch uses `append_to_response=credits,keywords` and skips any id whose cache file already exists, unless `--refresh` is given.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Real run:** `python -m pipeline.fetch --media movie --limit 500`.
  - Expected: about 560 films in `films.json`, with drop counts printed.
  - A second run makes 0 detail requests (log `cached: 562, fetched: 0`).
- [ ] **Step 6: Commit:** `feat(pipeline): TMDB fetch with year-split discover and disk cache`

---

## Phase 2: embeddings, layout and export

### Task 3: Embedding text and encoding

**Files:**
- Create: `pipeline/embed.py`
- Test: `pipeline/tests/test_embed.py`

**Interfaces:**
- Consumes: `cache/{media}/films.json`.
- Produces:
  - `build_text(film: Film) -> str`.
  - `embed(texts: list[str]) -> np.ndarray[float32, (n, 384)]`, L2-normalised.
  - Output `cache/{media}/embeddings.npy`, with rows in `films.json` order.
  - Output `cache/{media}/embed_cache.npz`: sha1(text) → vector, so unchanged texts are not re-encoded.

- [ ] **Step 1: Failing tests.**
  ```python
  def test_build_text_full():
      t = build_text(FILM)  # title "Arrival", year 2016, genres [Drama, Science Fiction], keywords [alien, linguistics], director Denis Villeneuve, cast [Amy Adams, Jeremy Renner]
      assert t.startswith("Arrival (2016).")
      assert "Genres: Drama, Science Fiction." in t and "Keywords: alien, linguistics." in t
      assert "Directed by Denis Villeneuve." in t and "Starring Amy Adams, Jeremy Renner." in t

  def test_build_text_skips_empty_fields():
      t = build_text({**FILM, "keywords": [], "directors": [], "overview": ""})
      assert "Keywords" not in t and "Directed by" not in t and "  " not in t
  ```
  "Starring" uses the top 5 cast. Keywords are capped at 20.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `build_text` and `embed`, using `SentenceTransformer("BAAI/bge-small-en-v1.5").encode(..., normalize_embeddings=True, batch_size=64, show_progress_bar=True)`.
  - The CLI is `python -m pipeline.embed --media movie`.
- [ ] **Step 4:** Run the tests, then the CLI on the 500-film set. Expected: PASS. `embeddings.npy` has shape `(N, 384)` and every row has a norm within 1e-3 of 1.
- [ ] **Step 5: Commit:** `feat(pipeline): film text builder and bge-small embeddings`

### Task 4: Layout, clusters and names

**Files:**
- Create: `pipeline/layout.py`
- Test: `pipeline/tests/test_layout.py`

**Interfaces:**
- Produces:
  - `project_2d(vecs) -> np.ndarray[(n, 2)]`, scaled to 0–1000 while keeping the aspect ratio.
  - `choose_kmeans(xy, ks=range(12, 21)) -> np.ndarray[int]`, the labels.
  - `name_clusters(labels, films) -> list[str]`.
  - Output `cache/{media}/layout.json`: `{xy: [[x, y]…], cluster: […], clusters: [{name, x, y}]}`, where each cluster's x and y are the medoid of its members, used to place the label.

- [ ] **Step 1: Failing tests.**
  - `test_choose_kmeans_picks_k_in_range`: 3 well-separated blobs of 200 points each. Assert that `12 <= len(set(labels)) <= 20` and that labels are deterministic across 2 calls.
  - `test_name_clusters_uses_distinctive_terms`: a cluster of 10 films all tagged Horror with keyword "slasher", against 10 Comedy films. Assert the name is `"Horror · Slasher"`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Names use c-TF-IDF: treat each cluster's genre and keyword list as one document, take the highest-weighted genre and the highest-weighted keyword, title-case them and join with ` · `.
  - If two clusters end up with the same name, the second one's keyword part switches to its next-best term.
  - Names in `pipeline/overrides/cluster_names.movie.json` (`{"<cluster idx>": "name"}`, optional) take priority.
- [ ] **Step 4:** Run the tests and `python -m pipeline.layout --media movie`. Expected: PASS, with the cluster names printed. Eyeball them for sense.
- [ ] **Step 5: Commit:** `feat(pipeline): UMAP layout, KMeans regions, auto names`

### Task 5: Neighbours, int8 vectors and the people index

**Files:**
- Create: `pipeline/neighbours.py`, `pipeline/vectors.py`, `pipeline/people.py`
- Test: `pipeline/tests/test_neighbours.py`, `pipeline/tests/test_vectors.py`, `pipeline/tests/test_people.py`

**Interfaces:**
- Produces:
  - `top_k_cosine(vecs, k=20, chunk=2048) -> tuple[np.ndarray[int32, (n, k)], np.ndarray[float32, (n, k)]]`.
  - `quantise(vecs, dim=64) -> tuple[np.ndarray[int8, (n, dim)], float]`.
  - `write_vectors_bin(path, q: np.ndarray, scale: float) -> None`.
  - `build_people(films: list[Film], min_films=2, top_billed=5) -> dict`, which returns `{"directors": [...], "actors": [...]}`. Each entry is `{id, name, films: [index]}`, where an index is a position in `films`. The lists are sorted by film count descending, then name.

- [ ] **Step 1: Failing tests.**
  ```python
  def test_top_k_excludes_self_and_sorted():
      idx, sim = top_k_cosine(unit_vecs(50, 8, seed=0), k=5)
      assert idx.shape == (50, 5) and all(i not in idx[i] for i in range(50))
      assert (np.diff(sim, axis=1) <= 1e-6).all()

  def test_quantise_roundtrip_preserves_cosine_rank():
      q, scale = quantise(unit_vecs(300, 384, seed=1), dim=64)
      deq = q.astype(np.float32) * scale
      assert q.dtype == np.int8 and q.shape == (300, 64) and np.abs(q).max() <= 127
      # top-1 neighbour from dequantised PCA vectors matches float PCA for >= 95% rows

  def test_vectors_bin_header(tmp_path):
      write_vectors_bin(tmp_path / "v.bin", q, 0.0123)
      b = (tmp_path / "v.bin").read_bytes()
      assert b[:4] == b"FSV1" and struct.unpack("<IIf", b[4:16]) == (300, 64, pytest.approx(0.0123))
      assert len(b) == 16 + 300 * 64

  def test_people_actor_counts_only_top5_billing():
      # actor X: order 2 in film A, order 7 in film B, order 0 in film C → films == [A, C]
  def test_people_drops_single_film_people_and_sorts_by_year_then_title(): ...
  ```
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `top_k_cosine`: chunked `vecs @ vecs.T`, set the diagonal to `-inf`, then `argpartition` and sort.
  - `quantise`: `PCA(64, random_state=42)`, L2-normalise each row, `scale = max|x| / 127`, then round.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit:** `feat(pipeline): cosine neighbours, int8 PCA vectors, people index`

### Task 6: Export and size report

**Files:**
- Create: `pipeline/export.py`, `pipeline/build.py`
- Test: `pipeline/tests/test_export.py`

**Interfaces:**
- Consumes: Tasks 2–5.
- Produces: the files below in `public/data/{media}/`. The frontend's types in Task 7 mirror them exactly.
  - **`map.json`:**
    ```json
    {"v":1,"media":"movie","built":"2026-12-04T10:00:00Z","count":N,
     "genres":["Action", "..."],
     "clusters":[{"name":"Horror · Slasher","x":412.3,"y":88.1}],
     "gems":{"minRating":7.6,"maxVotes":1450},
     "films":{"id":[],"title":[],"year":[],"x":[],"y":[],"cluster":[],
              "size":[],"genres":[],"rating":[],"votes":[],"poster":[],"director":[]}}
    ```
    - `genres` in `films` is a bitmask over the top-level `genres` array.
    - `rating` is `round(vote_average * 10)` as an integer.
    - `size` is in 0–1 with 2 decimals: `0.75 * norm(log10 votes) + 0.25 * norm(rating)`, using min–max normalisation over the catalog.
    - `x` and `y` have 1 decimal.
    - `poster` is a TMDB path or `""`.
    - `director` is the first director's name or `""`.
  - **`details/{NN}.json`** with `NN = index % 100` zero-padded to 2 digits: `{"<index>": {tmdbId, overview, runtime, language, originalTitle, directors: [{id, name}], cast: [{id, name, order}], neighbours: [index×20], sims: [float×20, 3 decimals]}}`.
  - **`people.json`:** as produced by `build_people`.
  - **`vectors.bin`:** as written by `write_vectors_bin`.
  - **`locations.json`:** `{}` until Task 20.
  - The size report prints the raw and gzipped size of every file. The export exits non-zero if `map.json` is over 1 MB gzipped.
  - `python -m pipeline.build --media movie [--limit N]` runs fetch, embed, layout, the Task 5 steps, then export.

- [ ] **Step 1: Failing tests.**
  - `test_export_schema_roundtrip`: a 30-film fixture through `export()` into `tmp_path`. Assert:
    - every column in `map.json` has length `count`;
    - genre bitmasks decode back to the fixture genres;
    - `details/00.json` holds indices `0, 100…` (only `0` here);
    - every index in `neighbours` is less than `count`.
  - `test_gem_thresholds_are_percentiles`: ratings 1..100 and votes 1..100 give `minRating == 85` (on the ×10 scale converted back) and `maxVotes == 35`.
  - `test_export_fails_over_budget`: monkeypatch the budget to 1 byte, then assert `SystemExit`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Use `json.dumps(..., separators=(",", ":"), ensure_ascii=False)`.
- [ ] **Step 4:** Run the tests, then `python -m pipeline.build --media movie --limit 500`. Expected: PASS. The size report shows `map.json` under 60 KB gzipped for about 560 films.
- [ ] **Step 5: Commit** the code and `public/data/movie/` with the message `feat(pipeline): export split static data + size report`.

---

## Phase 3: star map

### Task 7: Data loading and types

**Files:**
- Create: `src/config/media.ts`, `src/data/types.ts`, `src/data/catalog.ts`, `src/data/lazy.ts`
- Test: `src/data/catalog.test.ts`

**Interfaces:**
- Produces:
  - `MEDIA: MediaConfig`, which is `{key: "movie", dataPath: "/data/movie", noun: "film", nounPlural: "films", makerLabel: "Director", routeItem: "film"}`.
  - `interface Catalog { count; built; genres: string[]; clusters: {name, x, y}[]; gems: {minRating, maxVotes}; id: Int32Array; title: string[]; year: Int16Array; x: Float32Array; y: Float32Array; cluster: Uint8Array; size: Float32Array; genreMask: Uint32Array; rating: Uint8Array; votes: Int32Array; poster: string[]; director: string[]; byTmdbId: Map<number, number> }`.
  - `parseCatalog(json: MapJson): Catalog` and `loadCatalog(): Promise<Catalog>`.
  - `getDetails(i: number): Promise<FilmDetails>`, which caches each chunk promise.
  - `loadPeople(): Promise<People>`, `loadLocations(): Promise<Record<string, Loc[]>>` and `loadVectors(): Promise<{n, dim, data: Float32Array}>` (dequantised).
  - `decodeVectors(buf: ArrayBuffer)`.
  - Every URL is `${MEDIA.dataPath}/…?v=${built}`.

- [ ] **Step 1: Failing tests.** In Vitest:
  - `parseCatalog builds typed arrays and byTmdbId`.
  - `decodeVectors reads FSV1 header and dequantises`: build a buffer with n=2, dim=3, scale=0.5 and int8 `[2, -4, 0, 1, 1, 1]`, then expect `[1, -2, 0, 0.5, 0.5, 0.5]`.
  - `decodeVectors throws on bad magic`.
- [ ] **Step 2:** Run `npx vitest run src/data`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit:** `feat(web): typed catalog loader and lazy data access`

### Task 8: Camera and spatial grid

**Files:**
- Create: `src/map/camera.ts`, `src/map/spatialGrid.ts`
- Test: `src/map/camera.test.ts`, `src/map/spatialGrid.test.ts`

**Interfaces:**
- Produces:
  - `class Camera { cx; cy; zoom; width; height; toScreen(wx, wy): [number, number]; toWorld(sx, sy): [number, number]; panBy(dxPx, dyPx); zoomAt(sx, sy, factor); fit(bounds: {minX, minY, maxX, maxY}, padPx: number): {cx, cy, zoom}; clamp() }`.
    - Zoom is clamped to [0.5, 40], relative to the fit-all zoom.
    - `fit` returns a target without mutating the camera, so it can be tweened.
  - `class SpatialGrid { constructor(xs: Float32Array, ys: Float32Array, cellSize: number); nearest(wx, wy, maxDist, accept?: (i) => boolean): number }`, which returns `-1` if nothing is in range.

- [ ] **Step 1: Failing tests.**
  - `toWorld(toScreen(p)) ≈ p`.
  - `zoomAt keeps the world point under the cursor fixed`.
  - `fit contains all bounds within padding`.
  - `nearest returns closest within maxDist, -1 outside, respects accept filter`. This is cross-checked against brute force on 2,000 random points.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. The grid uses buckets held in a `Map<number, number[]>` keyed by `cx * 4096 + cy`, and searches a 3×3 block of cells, or more if `maxDist > cellSize`.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit:** `feat(web): camera math and spatial grid hit-testing`

### Task 9: Renderer and the StarMap component

**Files:**
- Create: `src/map/sprites.ts`, `src/map/sky.ts`, `src/map/renderer.ts`, `src/map/StarMap.tsx`, `src/map/Tooltip.tsx`, `src/store.ts`, `src/ui/Footer.tsx` (the attribution from Global Constraints, with `public/tmdb-logo.svg`)
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes: `Catalog`, `Camera`, `SpatialGrid`.
- Produces:
  - **`useStore` (Zustand):**
    - `hover: number | -1`
    - `selected: number | -1`
    - `mode: "off" | "director" | "actor" | "genre"`
    - `selection: string | null`, a person id or genre name
    - `filters`
    - `picks: number[]`
    - `cameraTarget: {cx, cy, zoom} | null`
    - `flyTo(i: number)`, `fitIndices(idx: number[])`
  - **`class Renderer`:**
    - `constructor(canvas, catalog)`
    - `setLayer(name: "constellation" | "rays" | "highlights", data)`
    - `setVisibility(alpha: Float32Array)`, the per-film alpha computed from the filters and the constellation
    - `frame(t: number, cam: Camera, hover: number, selected: number): void`
  - `regionHue(cluster: number) = (cluster * 137.508) % 360` with saturation 35% and lightness 72%.
- **Behaviour:**
  - DPR is capped at 2. Stars outside the view are culled.
  - Stars draw in reverse index order, so big stars land on top.
  - Glow sprites are pre-rendered for 8 radius buckets × each region's hue.
  - At `zoom < 1.5`, a star whose radius is under 1.2 px is drawn as a `fillRect` dot.
  - Labels:
    - Region labels are uppercase, letter-spaced, 11 px, `rgba(200,205,225,.28)`, and fade out above zoom 6.
    - Above zoom 4, `Title 'YY` labels appear for the largest on-screen stars, with an occupancy grid of 120×18 px cells preventing overlaps.
  - Redraw happens only when something is dirty or an animation is running. Twinkle runs at 20 fps unless reduced motion is on.
  - Input uses pointer events: drag to pan (with inertia), wheel to zoom around the cursor, two pointers to pinch-zoom.
  - Hover hit radius is `max(10px, starRadius + 4)`. The tooltip shows the title, year, director and genres.

- [ ] **Step 1:** Implement the sprites, the sky (260 × viewport-area-scaled dust stars, seeded) and the renderer.
- [ ] **Step 2:** Implement `StarMap.tsx`: a single `<canvas>`, a `requestAnimationFrame` loop, a ResizeObserver, and the pointer handlers. Camera tweens use a 600 ms ease-out-cubic.
- [ ] **Step 3: Verify in the browser** (Playwright, at 1440×900 and 390×844). All of these must hold:
  - It renders about 560 stars with region labels and no console errors.
  - Dragging pans the map. A wheel event at a star keeps that star under the cursor.
  - Hovering shows a tooltip with the right title.
  - The phone viewport has no horizontal scroll.
  - Save the screenshots to the scratchpad.
- [ ] **Step 4: Commit:** `feat(web): Canvas star map with pan/zoom, hover, region labels`

---

## Phase 4: film panel and search

### Task 10: Hash routing

**Files:**
- Create: `src/routing/hashRoute.ts`
- Test: `src/routing/hashRoute.test.ts`

**Interfaces:**
- Produces:
  - `type Route = {kind: "film", tmdbId} | {kind: "director" | "actor", personId} | {kind: "genre", slug} | {kind: "home"}`.
  - `parseHash(h: string): Route` and `formatRoute(r: Route): string`.
  - `resolveRoute(r, catalog, people?): {select?: number, mode?, selection?} | null`.

- [ ] **Step 1: Failing tests.**
  - The round-trip `formatRoute(parseHash(x)) === x` holds for `#/film/603`, `#/director/138`, `#/actor/6193` and `#/genre/science-fiction`.
  - Garbage input parses to `{kind: "home"}`.
  - `resolveRoute returns null for unknown ids`.
- [ ] **Step 2:** Run. Expected: FAIL. **Step 3:** Implement. **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Wire it into `App.tsx`: a `hashchange` listener drives the store, and store changes write back with `history.replaceState`.
- [ ] **Step 6: Commit:** `feat(web): shareable hash routes`

### Task 11: Film panel and Kindred rays

**Files:**
- Create: `src/panel/FilmPanel.tsx`, `src/panel/KindredList.tsx`, `src/ui/Sheet.tsx`, `src/panel/FilmPanel.test.tsx`
- Modify: `src/map/StarMap.tsx` (a click selects a film), `src/App.tsx`

**Interfaces:**
- Consumes: `getDetails`, `useStore.selected`, `loadPeople` (to decide which names are links), and `Renderer.setLayer("rays", {from: i, to: neighbours})`.
- Produces: `<Sheet>`, which is a right-hand panel of 380 px at 720 px and wider, and a draggable bottom sheet below 720 px with snap points at 40% and 90% of the viewport height.
- **Panel contents:**
  - Poster from `https://image.tmdb.org/t/p/w342{poster}`, or a placeholder.
  - Title, year, runtime as `2h 6m`, rating as `7.9`, genre chips.
  - Directors, and cast in billing order. A name is a `<button>` when the person is in `people.json` for that role; otherwise it is plain text.
  - The synopsis.
  - **Kindred films:** 20 rows, each with title, year and similarity. Clicking a row flies to that film and selects it.
  - A TMDB link to `https://www.themoviedb.org/movie/{tmdbId}`.
  - Placeholders for the watchlist (Task 17) and locations (Task 21).

- [ ] **Step 1: Failing tests** (Vitest with `@testing-library/react` and jsdom):
  - `FilmPanel renders placeholder without poster`.
  - `cast member not in people index renders as text, not button`.
- [ ] **Step 2:** Run. Expected: FAIL. **Step 3:** Implement. **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Verify in the browser:**
  - Clicking a star opens the panel, and its rays are drawn to its 20 neighbours.
  - Clicking a Kindred row flies to that film.
  - On a phone viewport the panel is a bottom sheet.
  - `#/film/{id}` loads directly with that film selected.
- [ ] **Step 6: Commit:** `feat(web): film panel with kindred films and rays`

### Task 12: Search

**Files:**
- Create: `src/search/searchIndex.ts`, `src/search/SearchBox.tsx`
- Test: `src/search/searchIndex.test.ts`

**Interfaces:**
- Produces:
  - `buildSearchIndex(catalog, people?): SearchIndex`.
  - `search(q: string, limit = 8): Result[]`, where `Result = {kind: "film", index} | {kind: "director" | "actor", personId, name, count}`.
  - Fuse options: `threshold: 0.3, ignoreLocation: true`. Keys are `title` and `name`.
  - Films are ranked first by Fuse score, with ties broken by votes.
  - The index is rebuilt once people load.

- [ ] **Step 1: Failing tests.**
  - `"godfater"` finds "The Godfather".
  - `"villeneuve"` returns a director result.
  - An empty query returns `[]`.
- [ ] **Step 2:** Run. Expected: FAIL. **Step 3:** Implement. **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Build the search box UI:
  - `/` focuses it, the arrow keys move through results, Enter selects and Esc clears.
  - Choosing a film flies to it and selects it. Choosing a person opens their constellation (wired in Task 15).
- [ ] **Step 6: Verify in the browser:** a typo search finds the film and opens its panel. **Commit:** `feat(web): fuzzy search over films and people`

---

## Phase 5: constellations

### Task 13: Constellation builders

**Files:**
- Create: `src/constellations/modes.ts`, `src/constellations/mst.ts`
- Test: `src/constellations/mst.test.ts`, `src/constellations/modes.test.ts`

**Interfaces:**
- Produces:
  - `primMST(xs: number[], ys: number[]): [number, number][]`, which returns n−1 edges as pairs of local indices.
  - `interface ModeDef { key: "director" | "actor" | "genre"; label: string; list(ctx): {key: string, label: string, count: number}[]; build(ctx, key): Constellation; fromFilm(ctx, i): string | null }`.
  - `type Constellation = {members: number[], edges: [number, number][], labels: number[], ordered: number[]}`. `ordered` is the filmography by year.
  - `MODES: Record<ModeKey, ModeDef>`. Cinematographer and Composer modes will later be added here as new entries.
- **Rules:**
  - **Person modes:** edges join consecutive films in `ordered`, which is sorted by year then title.
  - **Genre mode:** the members are the top 150 films by votes whose `genreMask` has that genre. Edges are `primMST` over their x and y positions. Labels cover the top 12 by votes.
  - **`fromFilm`:**
    - Director mode: the film's first director who is in people.
    - Actor mode: the cast member with the lowest `order` who is in people.actors.
    - Genre mode: the first of the film's genres.
    - If there is no match, return `null`, and the click just opens the film panel.

- [ ] **Step 1: Failing tests.**
  - `primMST` on a 4-point square: 3 edges with a total length of 3.
  - On 100 random points: n−1 edges, every node connected, and the total length equals a brute-force Kruskal result.
  - Person `build` orders the films by year (ties by title) and creates n−1 chain edges.
  - Genre `build` caps the members at 150.
  - `fromFilm` in actor mode skips cast billed 5th or lower who aren't in people.
- [ ] **Step 2:** Run. Expected: FAIL. **Step 3:** Implement. **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit:** `feat(web): constellation mode registry and MST`

### Task 14: Constellation rendering

**Files:**
- Modify: `src/map/renderer.ts`

**Interfaces:**
- Consumes: `Renderer.setLayer("constellation", {c: Constellation, hue?: number})`.
- **Rendering:**
  - Each edge is drawn twice: first a wide pass (`lineWidth` 4, alpha 0.12) to make the glow, then a thin pass (`lineWidth` 1.3, `shadowBlur` 10, dash `[5,5]`, `lineDashOffset = -t * 18`).
  - Line colour is gold `#d9b56a`. In genre mode it is the genre's hue, and that genre's matching region labels light up in the same hue.
  - Member stars are drawn 1.6× larger in `#ffe2a0`. Non-members are dimmed to 0.2 through `setVisibility`.
  - Member labels read `Title 'YY` in 11 px with `rgba(240,235,220,.92)`, offset (+8, −6), and are always visible regardless of zoom.

- [ ] **Step 1:** Implement.
- [ ] **Step 2: Verify in the browser:** the lines crawl, glow and dash. Use a Playwright screenshot of a director constellation and check it by eye against tab A of the mockup.
- [ ] **Step 3: Commit:** `feat(web): animated glowing constellation lines`

### Task 15: Constellation panel and interactions

**Files:**
- Create: `src/constellations/ConstellationPanel.tsx`
- Modify: `src/App.tsx`, `src/map/StarMap.tsx`, `src/panel/FilmPanel.tsx`, `src/search/SearchBox.tsx`

**Interfaces:**
- Consumes: `MODES`, `loadPeople` and the store.
- **Panel layout** (as in tab A):
  - A gold uppercase heading, "Draw constellations by".
  - Pill chips: Director, Actor, Genre and Off. The active chip is filled gold.
  - A hint line. For Director and Actor: "Lines join their films in release order, so you trace a whole career across genres." For Genre: "The 150 most-voted films, linked by their shortest web — crossover films pull lines between regions."
  - A search box that filters the list.
  - A virtualised list showing names with counts. It renders only the visible rows, since there can be about 5k actors.
  - The filmography as `year · title` lines. Clicking one flies to that film.
- **Behaviour:**
  - Choosing a name or genre builds the constellation, makes the camera fit its members, and sets the hash route.
  - Clicking a star while a mode is active uses `fromFilm`. If that returns `null`, the click opens the film panel.
  - Names in the film panel and person results in search switch the mode and selection.
- On mobile, the panel is a bottom sheet opened by a "Constellations" button.

- [ ] **Step 1:** Implement.
- [ ] **Step 2: Verify in the browser:**
  - Choose a director with 5 or more films: the lines run in year order, the labels are visible and other stars are dimmed.
  - Click a star from another director: the constellation switches to them.
  - In Genre mode, Horror draws a tree with at most 150 members.
  - Click an actor in the film panel: their Actor constellation opens.
  - The route `#/director/{id}` reloads to the same view.
- [ ] **Step 3: Commit:** `feat(web): constellation panel with director/actor/genre modes`

---

## Phase 6: filters

### Task 16: Filter predicate and filter bar

**Files:**
- Create: `src/filters/predicate.ts`, `src/filters/FiltersBar.tsx`
- Test: `src/filters/predicate.test.ts`

**Interfaces:**
- Produces:
  - `type Filters = {genres: number[], minRating: number /* ×10 */, decades: number[] /* 1950… */, gems: boolean}`.
  - `matches(f: Filters, cat: Catalog, i: number): boolean`.
  - `isGem(cat, i)`, which is `rating ≥ gems.minRating * 10` and `votes ≤ gems.maxVotes`.
  - `visibility(cat, filters, constellation?): Float32Array`, where each value is 1, 0.2 (outside the constellation) or 0.08 (failing the filters). The lowest applicable value wins.
- **UI:**
  - Genre chips (multi-select, a film matches if it has any of them).
  - A minimum-rating slider from 0 to 9 in steps of 0.5.
  - Decade chips running from the catalog's earliest decade to the 2020s.
  - A "Hidden gems" toggle.
  - A "{n} films match" count.
  - On mobile, the filters collapse behind a "Filters" button.

- [ ] **Step 1: Failing tests:**
  - Empty filters match everything.
  - The genre filter matches any of the chosen genres.
  - The decade filter puts 1999 in the 1990s.
  - The gems flag uses the meta thresholds.
  - `visibility` combines a constellation and a filter by taking the minimum.
- [ ] **Step 2:** Run. Expected: FAIL. **Step 3:** Implement. **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Verify in the browser:** the Hidden gems toggle dims the rest and the count updates. Note the thresholds and the gem count in the commit message.
- [ ] **Step 6: Commit:** `feat(web): genre/rating/decade filters and hidden gems`

---

## Phase 7: taste picks and watchlist

### Task 17: Safe storage and watchlist

**Files:**
- Create: `src/storage/safeStorage.ts`, `src/storage/watchlist.ts`, `src/storage/WatchlistDrawer.tsx`
- Test: `src/storage/safeStorage.test.ts`, `src/storage/watchlist.test.ts`
- Modify: `src/panel/FilmPanel.tsx` (adds the Watching / Plan / Watched segmented control)

**Interfaces:**
- Produces:
  - `readJSON<T>(key: string, fallback: T): T` and `writeJSON(key, value): boolean`.
  - `type Status = "watching" | "plan" | "watched"`.
  - `useWatchlist()`, which returns `{get(tmdbId): Status | null, set(tmdbId, s | null), all(): Record<number, Status>}`. Its key is `filmstellar:v1:watchlist`.

- [ ] **Step 1: Failing tests:**
  - `safeStorage returns fallback when getItem throws / JSON is corrupt`.
  - `writeJSON returns false when setItem throws`.
  - Watchlist set → get → clear round-trips.
- [ ] **Step 2:** Run. Expected: FAIL. **Step 3:** Implement. **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Verify in the browser:** a status survives a reload. With `localStorage` stubbed to throw (via `browser_evaluate` before load), the app still renders.
- [ ] **Step 6: Commit:** `feat(web): watchlist with guarded localStorage`

### Task 18: Taste ranking

**Files:**
- Create: `src/taste/rank.ts`
- Test: `src/taste/rank.test.ts`

**Interfaces:**
- Produces:
  - `tasteVector(vecs: Float32Array, dim: number, picks: number[]): Float32Array`, which returns `normalise(Σ 0.85^i · v_pick_i)`.
  - `rankAll(vecs, dim, q, exclude: Set<number>): Int32Array`, every film index sorted by cosine similarity, descending.
  - `pickPair(cat, ranked: Int32Array, scores: Float32Array, picks: number[], shown: Set<number>): {confident: number | null, wildcard: number | null}`.
- **Wildcard rules:**
  - Start with ranks 40–400 of `ranked` minus `shown`.
  - Keep films with `rating ≥ 73`.
  - Keep films whose map distance from the picks' centroid is above the median distance within that band.
  - Take the maximum of `rating × score`.
  - If nothing is left, drop the distance rule; then drop the rating rule; then return `null`.
  - The Wildcard never equals the Confident match.

- [ ] **Step 1: Failing tests:**
  - With hand-made 3-d vectors, the first pick outweighs the second (the result is closer to v0 than to v1).
  - Excluded and watched films never appear in the ranking.
  - The Confident match is the top-ranked film not yet shown.
  - The Wildcard obeys the rating and distance rules.
  - `pickPair returns wildcard null when band empty`.
  - Successive calls with a growing `shown` set never repeat a film.
- [ ] **Step 2:** Run. Expected: FAIL. **Step 3:** Implement. **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit:** `feat(web): taste ranking on PCA-64 vectors`

### Task 19: Taste panel

**Files:**
- Create: `src/taste/TastePanel.tsx`
- Modify: `src/panel/FilmPanel.tsx` (adds a "Add to picks" button), `src/App.tsx`

**Interfaces:**
- Consumes: `loadVectors` (first loaded when the panel opens), `rankAll`, `pickPair`, `useWatchlist` (Watched films are excluded) and `readJSON`/`writeJSON` under the key `filmstellar:v1:picks`, stored as TMDB ids.
- **UI:**
  - A list of picks (up to 10) that can be reordered and removed. Adding an 11th pick is blocked with a hint.
  - A **Confident match** card and a **Wildcard** card, each with poster, title and year, and both clickable.
  - A "Next pair" button.
  - On the map, both results are highlighted with a ray from the picks' centroid.

- [ ] **Step 1:** Implement.
- [ ] **Step 2: Verify in the browser:**
  - Add 3 picks and check the results make sense (a sci-fi set should give a sci-fi Confident match).
  - Next pair changes both cards.
  - Mark the Confident match as Watched: it disappears from the results.
  - The network log shows `vectors.bin` loaded only when the panel opens.
- [ ] **Step 3: Commit:** `feat(web): taste picks panel with confident + wildcard`

---

## Phase 8: filming locations

### Task 20: Wikidata locations step

**Files:**
- Create: `pipeline/locations.py`
- Test: `pipeline/tests/test_locations.py`
- Modify: `pipeline/export.py`, `pipeline/build.py`

**Interfaces:**
- Produces:
  - `parse_point(wkt: str) -> tuple[float, float]`, which turns `"Point(lon lat)"` into `(lat, lon)`.
  - `collect(rows, tmdb_to_index) -> dict[int, list[{name, lat, lon}]]`, which drops duplicates (same name, or coordinates within 1e-4 of each other) and keeps at most 25 locations per film.
  - The output `locations.json`, keyed by map index.
- **Query:**
  - Send it as a POST to `https://query.wikidata.org/sparql` with `User-Agent: Filmstellar-pipeline/0.1` and `Accept: application/sparql-results+json`.
  - The response is cached at `cache/{media}/wikidata_locations.json`.
  ```sparql
  SELECT ?tmdb ?locLabel ?coord WHERE {
    ?film wdt:P4947 ?tmdb; wdt:P915 ?loc.
    ?loc wdt:P625 ?coord.
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
  }
  ```
  - The property `P4947` comes from `adapter.wikidata_tmdb_prop`.

- [ ] **Step 1: Failing tests:**
  - `parse_point` handles valid input and raises on malformed input.
  - `collect` ignores ids not in the catalog and drops duplicates.
  - `collect` skips points that aren't on Earth (a coordinate string carrying a globe IRI prefix).
- [ ] **Step 2:** Run. Expected: FAIL. **Step 3:** Implement. **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Run `python -m pipeline.build --media movie --limit 500` and print the coverage: films with locations out of the total.
- [ ] **Step 6: Commit:** `feat(pipeline): Wikidata filming locations`

### Task 21: Locations section in the film panel

**Files:**
- Create: `src/panel/LocationsMap.tsx`
- Modify: `src/panel/FilmPanel.tsx`, `package.json` (adds `leaflet@1.9` and `@types/leaflet`)

**Interfaces:**
- Consumes: `loadLocations`.
- **Behaviour:**
  - The section renders **only if** `locations[index]?.length > 0`.
  - Leaflet and its CSS load through `import()` inside the component.
  - Tiles come from the URL constant `OSM_TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png"`, with the attribution `© OpenStreetMap contributors`.
  - The map fits the pins (zoom capped at 10) and each pin's popup shows the place name.
  - The map is 180 px tall and dark-tinted with a CSS filter.

- [ ] **Step 1: Failing test:** `FilmPanel omits locations section when no entries`.
- [ ] **Step 2:** Run. Expected: FAIL. **Step 3:** Implement. **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Verify in the browser:**
  - A film with locations shows a map with pins.
  - A film without locations has no section and no empty box.
  - Leaflet isn't in the initial network requests.
- [ ] **Step 6: Commit:** `feat(web): filming locations mini map`

---

## Phase 9: full run, performance and deploy

### Task 22: Full catalog run

- [ ] **Step 1:** Run `python -m pipeline.build --media movie` with no limit, in the background. Expect a TMDB fetch of about 13k films taking around 15 minutes at 20 requests per second, plus a few minutes for embeddings.
- [ ] **Step 2:** Check the report:
  - About 12–13k films in total.
  - Drop counts that make sense.
  - `map.json` ≤ 600 KB gzipped.
  - 12–20 cluster names that read well. If any don't, add overrides.
  - Hidden-gem thresholds and count printed.
- [ ] **Step 3: Commit** the data: `data: full movie catalog build`

### Task 23: Performance pass

**Files:**
- Check: `src/ui/Footer.tsx` uses the official TMDB logo from their brand page.
- Modify: as the measurements require.

- [ ] **Step 1: Measure with Chrome DevTools.**
  - A performance trace while panning and zooming with a constellation active, on desktop and with 4× CPU throttling. Targets: a median frame time of 16.7 ms or less on desktop, and no long tasks over 50 ms during interaction.
  - A Lighthouse run on a mobile preset.
  - `npm run build` reports the initial JS and CSS gzipped (target: 250 KB or less).
- [ ] **Step 2:** Fix whatever goes over budget. Likely fixes:
  - Cache sprites per hue.
  - Batch dots into a single path per alpha bucket.
  - Throttle hover hit-tests to animation frames.
  - Move the Fuse index build to idle time.
- [ ] **Step 3:** Check the footer attribution text and logo, both dark mode and mobile, and that there is no horizontal scroll at 360 px.
- [ ] **Step 4: Commit:** `perf(web): full-catalog performance pass`

### Task 24: Deploy

- [ ] **Step 1:** Add `vercel.json`. Make `/data/**` cacheable (`Cache-Control: public, max-age=31536000, immutable`, which is safe because of the `?v=` cache-busting), and add an SPA fallback so the root serves `index.html`.
- [ ] **Step 2:** The owner deploys, either by linking the repo in the Vercel dashboard or with `npx vercel` under their login. Then smoke-test the production URL with Playwright: first paint, a constellation, the film panel and a deep link.
- [ ] **Step 3: Commit:** `chore: Vercel config`
