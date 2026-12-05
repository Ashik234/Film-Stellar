import { describe, expect, it } from 'vitest';
import { parseCatalog } from '../data/catalog';
import type { MapJson } from '../data/types';
import { pickPair, rankAll, scoreAll, tasteVector } from './rank';

const dot = (a: Float32Array, b: number[]) => a.reduce((s, v, k) => s + v * b[k], 0);

describe('tasteVector', () => {
  it('first pick outweighs the second', () => {
    const vecs = new Float32Array([1, 0, 0, 0, 1, 0]); // v0 = x, v1 = y
    const q = tasteVector(vecs, 3, [0, 1]);
    expect(dot(q, [1, 0, 0])).toBeGreaterThan(dot(q, [0, 1, 0]));
    expect(Math.hypot(...q)).toBeCloseTo(1, 5);
    expect(q[1] / q[0]).toBeCloseTo(0.85, 5);
  });
});

describe('rankAll', () => {
  it('sorts by cosine and never includes excluded films', () => {
    const vecs = new Float32Array([1, 0, 0.9, 0.1, 0, 1, 0.7, 0.7]);
    const q = new Float32Array([1, 0]);
    const ranked = Array.from(rankAll(vecs, 2, q, new Set([0])));
    expect(ranked).toEqual([1, 3, 2]);
    const s = scoreAll(vecs, 2, q);
    expect(s[1]).toBeGreaterThan(s[3]);
  });
});

// 500 films on a line: film i has similarity decreasing with i; map position x = i
function fixture(n = 500, rating: (i: number) => number = (i) => (i % 3 === 0 ? 80 : 60)) {
  const cat = parseCatalog({
    v: 1, media: 'movie', built: 'b', count: n, genres: [], clusters: [], gems: { minRating: 8, maxVotes: 1 },
    films: {
      id: Array.from({ length: n }, (_, i) => i + 1), title: Array.from({ length: n }, (_, i) => `F${i}`),
      year: Array(n).fill(2000), x: Array.from({ length: n }, (_, i) => i), y: Array(n).fill(0),
      cluster: Array(n).fill(0), size: Array(n).fill(0), genres: Array(n).fill(0),
      rating: Array.from({ length: n }, (_, i) => rating(i)), votes: Array(n).fill(1000),
      poster: Array(n).fill(''), director: Array(n).fill(''),
    },
  } as MapJson);
  const ranked = Int32Array.from({ length: n - 1 }, (_, k) => k + 1); // film 0 is the pick
  const scores = Float32Array.from({ length: n }, (_, i) => 1 - i / n);
  return { cat, ranked, scores };
}

describe('pickPair', () => {
  it('confident is the top-ranked film not yet shown', () => {
    const { cat, ranked, scores } = fixture();
    expect(pickPair(cat, ranked, scores, [0], new Set()).confident).toBe(1);
    expect(pickPair(cat, ranked, scores, [0], new Set([1, 2])).confident).toBe(3);
  });

  it('wildcard obeys rating and distance rules', () => {
    const { cat, ranked, scores } = fixture();
    const { wildcard, confident } = pickPair(cat, ranked, scores, [0], new Set());
    expect(wildcard).not.toBeNull();
    expect(wildcard).not.toBe(confident);
    const pos = Array.from(ranked).indexOf(wildcard!);
    expect(pos).toBeGreaterThanOrEqual(40);
    expect(pos).toBeLessThan(400);
    expect(cat.rating[wildcard!]).toBeGreaterThanOrEqual(73);
    // band = films 41..400 at x = 41..400; median distance from pick (x=0) ≈ 220
    expect(cat.x[wildcard!]).toBeGreaterThan(220);
  });

  it('pickPair returns wildcard null when band empty', () => {
    const { cat, scores } = fixture(30);
    const ranked = Int32Array.from({ length: 29 }, (_, k) => k + 1);
    expect(pickPair(cat, ranked, scores, [0], new Set()).wildcard).toBeNull();
  });

  it('relaxes the rating rule before giving up', () => {
    const { cat, ranked, scores } = fixture(500, () => 50);
    const { wildcard } = pickPair(cat, ranked, scores, [0], new Set());
    expect(wildcard).not.toBeNull();
  });

  it('never repeats a film as shown grows', () => {
    const { cat, ranked, scores } = fixture();
    const shown = new Set<number>();
    for (let k = 0; k < 30; k++) {
      const { confident, wildcard } = pickPair(cat, ranked, scores, [0], shown);
      for (const f of [confident, wildcard]) {
        if (f === null) continue;
        expect(shown.has(f)).toBe(false);
        shown.add(f);
      }
    }
    expect(shown.size).toBe(60);
  });
});
