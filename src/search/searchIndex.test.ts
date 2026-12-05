import { describe, expect, it } from 'vitest';
import { parseCatalog } from '../data/catalog';
import type { MapJson, People } from '../data/types';
import { buildSearchIndex } from './searchIndex';

const titles = ['The Godfather', 'The Godfather Part II', 'Arrival', 'Dune', 'Sicario', 'God Help the Girl'];
const votes = [20000, 12000, 18000, 15000, 9000, 300];
const cat = parseCatalog({
  v: 1, media: 'movie', built: 'b', count: titles.length, genres: [], clusters: [], gems: { minRating: 8, maxVotes: 100 },
  films: {
    id: titles.map((_, i) => i + 1), title: titles, year: titles.map(() => 2000), x: titles.map(() => 0), y: titles.map(() => 0),
    cluster: titles.map(() => 0), size: titles.map(() => 0), genres: titles.map(() => 0), rating: titles.map(() => 80),
    votes, director: titles.map(() => ''),
  },
} as MapJson);
const people: People = {
  directors: [{ id: 137427, name: 'Denis Villeneuve', films: [2, 3, 4] }],
  actors: [{ id: 3223, name: 'Robert Downey Jr.', films: [0, 1] }],
};

describe('search', () => {
  it('typo "godfater" finds The Godfather first', () => {
    const r = buildSearchIndex(cat).search('godfater');
    expect(r[0]).toEqual({ kind: 'film', index: 0 });
  });

  it('"villeneuve" returns a director result', () => {
    const r = buildSearchIndex(cat, people).search('villeneuve');
    expect(r[0]).toEqual({ kind: 'director', personId: 137427, name: 'Denis Villeneuve', count: 3 });
  });

  it('people are absent until loaded', () => {
    expect(buildSearchIndex(cat).search('villeneuve')).toEqual([]);
  });

  it('empty query returns []', () => {
    expect(buildSearchIndex(cat, people).search('')).toEqual([]);
    expect(buildSearchIndex(cat, people).search('   ')).toEqual([]);
  });

  it('respects limit', () => {
    expect(buildSearchIndex(cat, people).search('god', 2)).toHaveLength(2);
  });

  it('"Title Year" picks the right film', () => {
    const c2 = parseCatalog({
      v: 1, media: 'movie', built: 'b', count: 2, genres: [], clusters: [], gems: { minRating: 8, maxVotes: 1 },
      films: {
        id: [1, 2], title: ['Heat', 'Heat'], year: [1986, 1995], x: [0, 0], y: [0, 0], cluster: [0, 0], size: [0, 0],
        genres: [0, 0], rating: [60, 83], votes: [9000, 8000], director: ['', ''],
      },
    } as MapJson);
    expect(buildSearchIndex(c2).search('heat 1995')[0]).toEqual({ kind: 'film', index: 1 });
    expect(buildSearchIndex(c2).search('heat')[0]).toEqual({ kind: 'film', index: 0 }); // no year → more votes wins
  });
});
