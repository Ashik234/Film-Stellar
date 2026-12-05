import { describe, expect, it } from 'vitest';
import { parseCatalog } from '../data/catalog';
import type { MapJson } from '../data/types';
import { onlyMineSet, regionCounts, RING_COLORS, ringColor, skyRings } from './mySky';

const cat = parseCatalog({
  v: 1, media: 'movie', built: 'b', count: 5, genres: [],
  clusters: [{ name: 'Crime · Neo-noir', x: 0, y: 0 }, { name: 'Space opera', x: 0, y: 0 }],
  gems: { minRating: 7.8, maxVotes: 900 },
  films: {
    id: [10, 20, 30, 40, 50], title: ['A', 'B', 'C', 'D', 'E'], year: [2000, 2000, 2000, 2000, 2000],
    x: [0, 0, 0, 0, 0], y: [0, 0, 0, 0, 0], cluster: [0, 1, 0, 0, 1], size: [0, 0, 0, 0, 0],
    genres: [0, 0, 0, 0, 0], rating: [70, 70, 70, 70, 70], votes: [500, 500, 500, 500, 500], gem: [0, 0, 0, 0, 0],
    director: ['', '', '', '', ''],
  },
} as MapJson);

describe('your sky', () => {
  it('ring colour per status: Watched gold, Plan blue, Watching green', () => {
    expect(ringColor('watched')).toBe(RING_COLORS.watched);
    expect(RING_COLORS).toEqual({ watched: '#d9b56a', plan: '#8ab4ff', watching: '#7fd49a' });
  });

  it('rings map TMDB ids to catalog indices and skip films no longer in the catalog', () => {
    const r = skyRings(cat, { 30: 'plan', 10: 'watched', 999: 'watching' });
    expect(r.idx.sort()).toEqual([0, 2]);
    expect(r.color[r.idx.indexOf(0)]).toBe('#d9b56a');
    expect(r.color[r.idx.indexOf(2)]).toBe('#8ab4ff');
  });

  it('"only my films" set is null when nothing on the list is in the catalog, so the sky never goes all-dim', () => {
    expect(onlyMineSet(cat, {})).toBeNull();
    expect(onlyMineSet(cat, { 999: 'plan' })).toBeNull();
    expect([...onlyMineSet(cat, { 20: 'plan', 999: 'watched' })!]).toEqual([1]);
  });

  it('region counts, most films first', () => {
    expect(regionCounts(cat, [0, 1, 2, 3])).toEqual([
      { name: 'Crime · Neo-noir', n: 3 },
      { name: 'Space opera', n: 1 },
    ]);
    expect(regionCounts(cat, [])).toEqual([]);
  });
});
