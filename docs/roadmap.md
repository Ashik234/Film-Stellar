# Filmstellar roadmap

Status: Update 1 shipped · Update 2 built (feat/update-2, plan in docs/superpowers/plans/2026-12-05-update-2.md) · Update 3 planned · 2026-12-05

v1 and the v1 polish are live at https://filmstellar.vercel.app/. This file lists the next updates. They ship **one at a time**, each as its own branch and pull request, and each gets its own short implementation plan when work starts (in `docs/superpowers/plans/`). Nothing here is built yet.

**Order:** Update 1 → Update 2 → Update 3. Each update stands on its own, so the order can change. Update 1 is first because it needs no data work. Update 3 is last because it adds a recurring data chore.

**Out of scope for now:**
- Cinematographer and composer constellation modes: removed at the owner's request.
- Seriesstellar (TV): later, once Filmstellar is where the owner wants it.
- Palette-coloured stars and the decade time-lapse: parked, not planned.

---

## Update 1 — Discovery and your own sky (no data changes)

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

## Update 2 — World cinema, franchises and journeys (one pipeline re-export, no refetch)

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

## Update 3 — Where to watch and trailers (new TMDB fetch)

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

## Applies to every update
- TDD as in v1, and a check in a real browser before each PR. The 60 fps panning budget and the `map.json` gzip budget (600 KB) stay in force.
- Every new localStorage key goes through `safeStorage` under `filmstellar:v1:`.
- Every new data file is lazy unless first paint needs it, and is fetched with `?v={built}`.
- Each update ends with a short entry in the README's feature list.
