import { describe, expect, it } from 'vitest';
import { parseCatalog } from '../data/catalog';
import type { MapJson } from '../data/types';
import { pickTwinklers } from './twinkle';

// 3 clusters × 100 films; size rises with index inside each cluster
const n = 300;
const cat = parseCatalog({
  v: 1, media: 'movie', built: 'b', count: n, genres: [], clusters: [{ name: 'a', x: 0, y: 0 }, { name: 'b', x: 0, y: 0 }, { name: 'c', x: 0, y: 0 }],
  gems: { minRating: 8, maxVotes: 1 },
  films: {
    id: Array.from({ length: n }, (_, i) => i + 1), title: Array(n).fill('t'), year: Array(n).fill(2000),
    x: Array(n).fill(0), y: Array(n).fill(0), cluster: Array.from({ length: n }, (_, i) => Math.floor(i / 100)),
    size: Array.from({ length: n }, (_, i) => (i % 100) / 100), genres: Array(n).fill(0), rating: Array(n).fill(70),
    votes: Array(n).fill(1), director: Array(n).fill(''),
  },
} as MapJson);

describe('pickTwinklers', () => {
  it('spreads the budget across regions, largest stars first', () => {
    const t = pickTwinklers(cat, 30);
    const picked = [...t.keys()].filter((i) => t[i]);
    expect(picked).toHaveLength(30);
    for (const c of [0, 1, 2]) {
      const inCluster = picked.filter((i) => cat.cluster[i] === c);
      expect(inCluster).toHaveLength(10);
      expect(Math.min(...inCluster.map((i) => i % 100))).toBe(90); // the 10 largest of that cluster
    }
  });

  it('never picks more than the catalog has', () => {
    expect(pickTwinklers(cat, 10_000).reduce((a, b) => a + b, 0)).toBe(300);
  });
});
