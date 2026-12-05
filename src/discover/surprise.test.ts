import { beforeEach, describe, expect, it } from 'vitest';
import { parseCatalog } from '../data/catalog';
import type { MapJson } from '../data/types';
import { clearSurprises, pickSurprise, recentSurprises, rememberSurprise, RECENT_MAX } from './surprise';

function catalog(gem: number[]) {
  const n = gem.length;
  const z = new Array(n).fill(0);
  return parseCatalog({
    v: 1, media: 'movie', built: 'b', count: n, genres: [], clusters: [], gems: { minRating: 7.8, maxVotes: 900 },
    films: {
      id: gem.map((_, i) => i + 1), title: gem.map((_, i) => `F${i}`), year: z.map(() => 2000),
      x: z, y: z, cluster: z, size: z, genres: z, rating: z.map(() => 80), votes: z.map(() => 500), gem, director: z.map(() => ''),
    },
  } as MapJson);
}

// gems at 1, 3, 5, 7
const cat = catalog([0, 1, 0, 1, 0, 1, 0, 1]);
const none = new Set<number>();
const seq = (...vals: number[]) => {
  let k = 0;
  return () => vals[k++ % vals.length];
};

beforeEach(clearSurprises);

describe('pickSurprise', () => {
  it('only ever returns hidden gems', () => {
    for (let r = 0; r < 1; r += 0.05) {
      const i = pickSurprise(cat, { pool: null, watched: none, recent: [], rand: () => r });
      expect([1, 3, 5, 7]).toContain(i);
    }
  });

  it('never returns a Watched or recently shown film', () => {
    const watched = new Set([1, 3]);
    for (let r = 0; r < 1; r += 0.05) {
      const i = pickSurprise(cat, { pool: null, watched, recent: [5], rand: () => r });
      expect(i).toBe(7);
    }
  });

  it('prefers gems from the taste pool', () => {
    const pool = Int32Array.from([6, 5, 2, 1]);
    for (let r = 0; r < 1; r += 0.05) {
      const i = pickSurprise(cat, { pool, watched: none, recent: [], rand: () => r });
      expect([5, 1]).toContain(i);
    }
  });

  it('falls back to any gem when the taste pool has none left', () => {
    const pool = Int32Array.from([0, 2, 5]);
    const i = pickSurprise(cat, { pool, watched: new Set([5]), recent: [], rand: seq(0) });
    expect([1, 3, 7]).toContain(i);
  });

  it('when every gem is excluded, repeats a recent one before ever giving up', () => {
    const i = pickSurprise(cat, { pool: null, watched: new Set([1, 3, 5]), recent: [7], rand: seq(0) });
    expect(i).toBe(7);
  });

  it('returns null only when the catalog has no gems', () => {
    expect(pickSurprise(catalog([0, 0, 0]), { pool: null, watched: none, recent: [], rand: seq(0.5) })).toBeNull();
    expect(pickSurprise(cat, { pool: null, watched: new Set([1, 3, 5, 7]), recent: [], rand: seq(0.5) })).not.toBeNull();
  });
});

describe('session memory', () => {
  it('keeps only the last 20 surprises', () => {
    for (let i = 0; i < 25; i++) rememberSurprise(i);
    expect(recentSurprises()).toHaveLength(RECENT_MAX);
    expect(recentSurprises()[0]).toBe(5);
    expect(recentSurprises()[RECENT_MAX - 1]).toBe(24);
  });
});
