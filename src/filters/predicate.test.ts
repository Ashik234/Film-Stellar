import { describe, expect, it } from 'vitest';
import { parseCatalog } from '../data/catalog';
import type { MapJson } from '../data/types';
import { EMPTY_FILTERS, isGem, matches, visibility } from './predicate';

// genres: 0 Action, 1 Drama, 2 Horror
const cat = parseCatalog({
  v: 1, media: 'movie', built: 'b', count: 4, genres: ['Action', 'Drama', 'Horror'], clusters: [],
  gems: { minRating: 7.8, maxVotes: 900 },
  films: {
    id: [1, 2, 3, 4], title: ['A', 'B', 'C', 'D'], year: [1999, 2003, 1971, 2020],
    x: [0, 0, 0, 0], y: [0, 0, 0, 0], cluster: [0, 0, 0, 0], size: [0, 0, 0, 0],
    genres: [0b001, 0b010, 0b110, 0b100], rating: [65, 81, 78, 90], votes: [5000, 800, 900, 901], gem: [0, 1, 0, 1],
    director: ['', '', '', ''],
  },
} as MapJson);
const all = [0, 1, 2, 3];

describe('filters', () => {
  it('empty filters match everything', () => {
    expect(all.every((i) => matches(EMPTY_FILTERS, cat, i))).toBe(true);
  });

  it('genre filter matches any chosen genre', () => {
    const f = { ...EMPTY_FILTERS, genres: [0, 2] };
    expect(all.filter((i) => matches(f, cat, i))).toEqual([0, 2, 3]);
  });

  it('min rating is on the ×10 scale', () => {
    expect(all.filter((i) => matches({ ...EMPTY_FILTERS, minRating: 80 }, cat, i))).toEqual([1, 3]);
  });

  it('decade filter puts 1999 in the 1990s', () => {
    expect(all.filter((i) => matches({ ...EMPTY_FILTERS, decades: [1990] }, cat, i))).toEqual([0]);
    expect(all.filter((i) => matches({ ...EMPTY_FILTERS, decades: [1970, 2020] }, cat, i))).toEqual([2, 3]);
  });

  it('gems flag uses the per-film gem column computed by the pipeline', () => {
    expect(all.filter((i) => isGem(cat, i))).toEqual([1, 3]); // flag wins: 3 is over maxVotes, 2 is ineligible
    expect(all.filter((i) => matches({ ...EMPTY_FILTERS, gems: true }, cat, i))).toEqual([1, 3]);
  });

  it('visibility combines constellation and filter by taking the minimum', () => {
    const v = visibility(cat, { ...EMPTY_FILTERS, genres: [1] }, { members: [0, 1], edges: [], labels: [], ordered: [] });
    expect(Array.from(v)).toEqual([0.08, 1, Math.fround(0.2), 0.08].map(Math.fround));
  });

  it('visibility with nothing active is all 1', () => {
    expect(Array.from(visibility(cat, EMPTY_FILTERS, null))).toEqual([1, 1, 1, 1]);
  });

  it('"only my films" dims everything outside the set to the filter level', () => {
    const v = visibility(cat, EMPTY_FILTERS, null, new Set([1, 3]));
    expect(Array.from(v)).toEqual([0.08, 1, 0.08, 1].map((x) => Math.fround(x)));
  });

  it('"only my films" combines with filters (lowest wins)', () => {
    // rating ≥ 8.0 keeps 1 and 3; the set keeps 0 and 1 → only 1 survives both
    const v = visibility(cat, { ...EMPTY_FILTERS, minRating: 80 }, null, new Set([0, 1]));
    expect(Array.from(v)).toEqual([0.08, 1, 0.08, 0.08].map((x) => Math.fround(x)));
  });

  it('no set means no change', () => {
    expect(Array.from(visibility(cat, EMPTY_FILTERS, null, null))).toEqual([1, 1, 1, 1]);
  });
});
