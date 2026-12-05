# Filmstellar roadmap

Status: Updates 1–3 shipped · Updates 4–7 planned · 2026-12-05

v1, the v1 polish and Updates 1–3 are live at https://filmstellar.vercel.app/. Updates ship **one at a time**, each as its own branch and pull request, and each gets a short implementation plan when work starts (in `docs/superpowers/plans/`). Small fixes and docs go straight to `main`.

**Next, in suggested order:**
1. **Update 4: polish pass.** Fixes visitors notice, now that real traffic is arriving.
2. **Update 5: automatic monthly refresh.** Where-to-watch data never goes stale.
3. **Update 6: speed and mobile check.** Measure and fix after three feature updates.
4. **Update 7: Seriesstellar.** The TV sky. Needs its own spec first.

Each update stands on its own, so the order can change.

**Out of scope for now:**
- Cinematographer and composer constellation modes: removed at the owner's request.
- Palette-coloured stars and the decade time-lapse: parked, not planned.
- Manual filming-location corrections (e.g. adding Munnar, Kerala to *Life of Pi*): discussed 2026-12-05, not wanted for now. If revisited, add a small overrides file that the locations step merges in.

---

## Update 1 — Discovery and your own sky (shipped)

**Goal:** make the sky easier to start with and more personal. This update is frontend only.

### 1a. Surprise me
- **What it is:** a toolbar button (✦ "Surprise me") that flies the camera to a random film and opens its panel.
- **Which film:**
  - With no taste picks, a random hidden gem (`gem == 1`).
  - With picks, a random hidden gem from the top 300 of the taste ranking.
  - Films marked Watched and the last 20 surprises in this session are never repeated.
- **Tests:**
  - the picker never returns a Watched or recently shown film;
  - it falls back to any gem when the taste pool is empty;
  - it returns `null` only when the catalog has no gems.

### 1b. Your sky on the map
- **What it is:** films on the watchlist get a thin ring on the map: Watched in gold, Plan in blue, Watching in green. A "Show only my films" toggle in the Watchlist drawer dims everything else to 0.08, reusing the filter dimming. The drawer also shows how your Watched films split across regions, e.g. "Crime · Neo-noir 14".
- **How:** rings are drawn live, like constellation members, and the cached star layer is left untouched.
- **Tests:**
  - visibility with the toggle on (only watchlist films stay at 1);
  - ring colour per status;
  - the region counts.

### 1c. First-visit tour
- **What it is:** three steps, shown once:
  1. "Every star is a film — similar films sit close together."
  2. "Click a director or actor to draw their constellation."
  3. "Add films you love to Taste picks for suggestions."
- **Behaviour:**
  - Each step points at the real control.
  - Skip and Next buttons; Escape skips.
  - Finished-or-skipped is stored as `filmstellar:v1:tour` through `safeStorage`, so blocked storage just means the tour may show again.
  - Never shown when the visitor arrives on a deep link to a film or person, because they came for that content.
- **Tests:**
  - shows on a plain first visit;
  - hidden after it is dismissed;
  - hidden on a deep link;
  - storage that throws doesn't crash.

**Size:** small. Probably one PR of 3 commits.

---

## Update 2 — World cinema, franchises and journeys (shipped)

**Goal:** new ways to move through the sky. Every field needed is already in the cached TMDB responses (`pipeline/cache/movie/tmdb/*.json`), so the update re-runs export with `--skip-fetch` and makes no new TMDB calls.

### 2a. World cinema lens
- **Data:**
  - `map.json` gains two compact per-film columns: `country` (the index of the first production country, or `origin_country`) and `lang` (the index of the original language). Lookup tables for both go in `meta`, with full names, e.g. "KR" → "South Korea", "ko" → "Korean".
  - Expected cost: under 30 KB gzipped.
- **UI:**
  - The Filters panel gains **Country** and **Language** pickers. Each is searchable, lists entries with film counts (most films first), and lets you choose several. They combine with the other filters by AND.
  - A one-click "Outside Hollywood" chip means original language is not English.
- **Tests:**
  - the export columns round-trip;
  - the filter predicate for country, language and the combination;
  - counts are correct.

### 2b. Franchise lines
- **Data:** a new `collections.json` (lazy-loaded): `{id, name, films: [index…]}` for every TMDB collection with 2 or more films in the catalog. The details chunks get the film's `collection` id.
- **UI:**
  - When a film from a collection is open, a thin silver line joins its collection's films in release order. This sits under any active constellation and is quieter than one.
  - The film panel lists the collection, e.g. "Part of The Lord of the Rings Collection (3)", and each film in it is clickable.
- **Tests:**
  - the collection export keeps only collections with 2 or more films, ordered by year;
  - the panel section is absent when the film has no collection.

### 2c. Film-to-film journey
- **What it is:** a "Journey to…" button in the film panel opens a search for the destination film. The map then draws the shortest chain of kindred films between the two as a glowing path, numbered stop by stop. A side list shows each stop with its similarity, and every stop is clickable.
- **Data:** `graph.bin` (lazy, about 500 KB) holds the top-20 neighbour lists as `Uint16` indices, with an FSG1 header (magic, n, k), in map-index order.
- **Algorithm:**
  - Breadth-first search over the neighbour graph, treated as undirected, which gives the fewest hops.
  - Among equally short paths, take the one with the highest total similarity.
  - Cap at 12 hops. Report "No path within 12 steps" when there is none (rare on a k=20 graph).
- **URL:** journeys are shareable, `#/journey/{fromTmdbId}/{toTmdbId}`.
- **Tests:**
  - shortest path on a small hand-built graph;
  - the similarity tie-break;
  - the unreachable case;
  - `graph.bin` header and decoding;
  - the route round-trip;
  - unknown ids are ignored.

**Size:** medium. One pipeline change and three frontend features. This could be split into 2a+2b and 2c if one PR is too large.

---

## Update 3 — Where to watch and trailers (shipped)

**Goal:** answer "can I watch this tonight?" from the film panel.

### Data (pipeline)
- **New fetch step:** `python -m pipeline.extras --media movie` calls `/movie/{id}?append_to_response=videos,watch/providers` once per film.
  - It is cached per id like the main fetch, uses the same 20 requests/second limit, and takes about 11 minutes for the full catalog.
  - It is separate from the main fetch, so refreshing providers never re-embeds or moves the layout.
- **Countries (owner decision, 2026-12-05):** about 15 markets: IN, US, GB, CA, AU, DE, FR, ES, IT, BR, MX, JP, KR, NL, SE.
- **Export, in a new chunk set `watch/NN.json`** (same `index % 100` scheme, lazy):
  - per film and country: `flatrate`, `rent` and `buy` provider ids, plus TMDB's JustWatch link for that country;
  - one trailer: the official YouTube trailer key, preferring "Official Trailer", then any Trailer, then a Teaser;
  - provider names and logos in a small `providers.json` lookup table.
  - Expected total: about 4–5 MB across chunks; a visitor downloads one small chunk per film they open.
- **Refresh:** provider data goes stale. The README documents a monthly `pipeline.extras` + export run. Automating it, for example with a scheduled GitHub Action that has the TMDB key as a secret, is a separate decision for later.

### UI
- **Film panel "Where to watch" section:**
  - Provider logos grouped by Stream, Rent and Buy, for the visitor's country.
  - The country comes from the browser locale (`navigator.language` region, with IN as the fallback) and a small country switcher; the choice is remembered through `safeStorage`.
  - Each logo links to TMDB's JustWatch page for that country.
  - When there's no data for that country, the panel says so plainly: "Not streaming in India right now", plus a switcher. It never shows an empty box.
- **Trailer:**
  - A "▶ Trailer" button that turns into a `youtube-nocookie.com` embed only when clicked, so nothing loads from YouTube until the visitor asks.
  - Escape and the close button stop playback.
- **Attribution:** "Streaming data by JustWatch" next to the section, as TMDB's terms require, and the footer is updated.

### Tests
- **Pipeline:** provider extraction per country, the trailer-pick priority, and the chunk schema.
- **Frontend:**
  - locale → country mapping and its fallback;
  - the section is absent or shows "not available" correctly;
  - the trailer iframe exists only after a click.

**Size:** medium. Most of the work is the new pipeline step and the attribution details.

---

## Update 4 — Polish pass (frontend, plus one pipeline override file)

**Goal:** fix what visitors notice. No new features.

### 4a. Hand-named regions
- **Problem:** region names are generated from keywords and are sometimes odd. Inception sits under "Horror · Zombie", and several names repeat a genre ("Horror · Murder", "Horror · Halloween").
- **How:**
  1. Print a review table: region index, current name, size, and its 10 best-known films.
  2. The owner picks short, plain names, such as "Mind-bending sci-fi" or "Studio Ghibli & anime".
  3. Write them to `pipeline/overrides/cluster_names.movie.json` (the mechanism `layout.name_clusters` already supports).
- **Catch:** overrides are applied in `layout.run`, which re-runs UMAP. Make `build --export-only` apply the overrides file to the cached `layout.json` instead, so star positions stay byte-identical.
- **Tests:** export-only applies overrides; positions are unchanged; an unknown region index in the overrides file is rejected.

### 4b. Surprise me respects what's on screen
- With filters, "show only my films" or a constellation active, prefer gems the visitor can see and click: visibility ≥ 0.15. Fall back to any gem only when none are visible.
- Guard against double clicks while taste vectors load: one surprise in flight at a time.
- **Tests:** the visible-tier preference; the fallback; one in flight.

### 4c. Back from a journey
- Starting a journey pushes a history entry (`pushState`) instead of replacing the film's, so Back returns to the film the visitor started from.
- **Tests:** the route applier and history interplay; Back from a journey goes to the film, and Back again goes home.

### 4d. Accessibility leftovers
- **Journey destination search:**
  - `role="combobox"` with `aria-expanded`, `aria-controls` and `aria-activedescendant`;
  - option ids;
  - no buttons nested inside `role="option"`.
- **Tour:** return focus to where it was, or to the first toolbar button, when it closes.
- **Country and language pickers:** "Clear N" also notes selections hidden by the search text ("2 hidden by search").
- **Watchlist rings:** skip rings on stars dimmed below the 0.15 click threshold.
- **Tests:** combobox roles and active option; tour focus return; picker hint; no ring when dimmed.

**Size:** small to medium. 4a needs ~15 minutes of the owner's time to choose names.

---

## Update 5 — Automatic monthly where-to-watch refresh (GitHub Action)

**Goal:** streaming data refreshes itself monthly. No manual chore.

### Pipeline: a "watch-only" mode
- **Why:** the Action can't run the normal export, because the pipeline cache (embeddings, layout, raw responses) is git-ignored and not on GitHub.
- **New mode:** `python -m pipeline.extras --media movie --watch-only`:
  1. Read film ids and their order from the committed `public/data/movie/map.json`.
  2. Fetch extras for every id (fresh each run), then write only `watch/NN.json` and `providers.json`.
  3. Rewrite only the `built` field of `map.json`, so browsers and the CDN pick up the new files. Data files are served `immutable` with `?v={built}`, so without the bump visitors would keep stale watch data for up to a year.
  4. Refuse to write anything if any fetch failed (same rule as today).
- **Dependencies:** only `requests` and `python-dotenv`. No torch or umap, so the Action installs in seconds.

### The workflow `.github/workflows/refresh-watch.yml`
- **Triggers:** `schedule` on the 1st of each month at 03:00 UTC, plus `workflow_dispatch` for manual runs.
- **Steps:**
  1. Check out the repo.
  2. Set up Python 3.10 and install the two packages.
  3. Run watch-only with `TMDB_API_KEY` from repository secrets.
  4. If files changed, commit as `github-actions[bot]` ("data: monthly where-to-watch refresh") and push to `main`. Vercel then redeploys.
- **Failure:** the job fails visibly and commits nothing, so the site keeps last month's data.
- **Cost:** about 11–15 minutes a month, well inside free Actions minutes.
- **Owner, one time:**
  - add the `TMDB_API_KEY` secret (Settings → Secrets and variables → Actions);
  - allow Actions to push (Settings → Actions → Workflow permissions → read and write).

### Tests
- Watch-only reads ids and order from `map.json`.
- Only `built` changes in `map.json`; every other byte is identical.
- It refuses to write on failures.
- The workflow YAML passes `actionlint`, if available.

**Size:** small to medium.

---

## Update 6 — Speed and mobile check

**Goal:** measure after three feature updates and fix what falls short. Deliverable: a short report with before/after numbers, plus the fixes.

- **Lighthouse on production** (mobile and desktop):
  - Targets: LCP < 2.5 s on mobile, CLS ≈ 0, TBT < 200 ms, accessibility ≥ 95.
- **First load:**
  - JS bundle size;
  - check that everything not needed for first paint is lazy: Leaflet, journey graph, vectors, watch data, people.
- **Panning:**
  - fps with the CPU throttled 4× (a mid-range phone);
  - with a constellation, a journey and watchlist rings all on;
  - keep the 60 fps budget on desktop.
- **Memory:** heap after loading graph + vectors + people. Look for leaks when opening many films.
- **Phones (375 px and 360 px):**
  - touch targets ≥ 44 px;
  - the long film panel (trailer, watch, journey, franchise, locations, kindred) scrolls smoothly;
  - the bottom sheet snaps;
  - no horizontal scroll.
- **`graph.bin` (740 KB) compression:** check that Vercel compresses `.bin` files. If not, serve it gzip-encoded or split it.

**Size:** small to medium, depending on findings.

---

## Update 7 — Seriesstellar (TV)

**Goal:** the same star map for TV shows. The owner parked this until Filmstellar was where they wanted it. **Start with a brainstorm and spec;** the open questions below decide the shape.

### Already in place
- The pipeline is generic over `movie | tv`: adapters, `config.cache_dir(media)`, `out_dir(media)`, `src/config/media.ts`.
- Where to watch works for TV through `/tv/{id}?append_to_response=videos,watch/providers`.

### Work needed
- **`TvAdapter`:**
  - `/discover/tv` pools; vote thresholds are tuned separately (TV has fewer votes);
  - `normalise`: `name`, `first_air_date`, `episode_run_time`, `created_by` in place of directors, `networks`, seasons and status;
  - `keep` rules: drop talk shows, news, reality and soaps, probably by genre;
  - Wikidata property **P4983** (TMDB TV series ID) for filming locations.
- **Export** to `public/data/tv/`, with the same files as movie.
- **Constellation modes for TV:** creator, actor, genre, and possibly network (HBO, BBC…).
- **Film panel → show panel:** seasons, episodes, years running (2008–2013), status (ended or returning).

### Open questions for the owner
1. One site with a Movies / TV switch, or a separate site (e.g. seriesstellar.vercel.app) from the same repo?
2. Is a network constellation wanted?
3. Should journeys and taste picks cross between movies and TV, or stay within one sky?

**Size:** large. Probably two or three PRs once the spec is settled.

---

## Applies to every update
- TDD as in v1, and a check in a real browser before each PR. The 60 fps panning budget and the `map.json` gzip budget (600 KB) stay in force.
- Every new localStorage key goes through `safeStorage` under `filmstellar:v1:`.
- Every new data file is lazy unless first paint needs it, and is fetched with `?v={built}`.
- Each update ends with a short entry in the README's feature list.
