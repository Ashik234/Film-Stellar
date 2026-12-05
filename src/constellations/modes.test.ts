import { describe, expect, it } from 'vitest';
import { parseCatalog } from '../data/catalog';
import type { FilmDetails, MapJson, People } from '../data/types';
import { MODES, type ModeCtx } from './modes';

// 200 films: index order = votes desc; every film is Drama (bit 0); even films also Horror (bit 1)
const n = 200;
const cat = parseCatalog({
  v: 1, media: 'movie', built: 'b', count: n, genres: ['Drama', 'Horror'], clusters: [], gems: { minRating: 8, maxVotes: 1 },
  films: {
    id: Array.from({ length: n }, (_, i) => 1000 + i),
    title: Array.from({ length: n }, (_, i) => `T${String(i).padStart(3, '0')}`),
    year: Array.from({ length: n }, (_, i) => 1950 + (i % 70)),
    x: Array.from({ length: n }, (_, i) => (i * 37) % 1000),
    y: Array.from({ length: n }, (_, i) => (i * 91) % 1000),
    cluster: Array(n).fill(0), size: Array(n).fill(0.5),
    genres: Array.from({ length: n }, (_, i) => (i % 2 === 0 ? 3 : 1)),
    rating: Array(n).fill(70), votes: Array.from({ length: n }, (_, i) => 100000 - i), director: Array(n).fill(''),
  },
} as MapJson);

const people: People = {
  directors: [{ id: 1, name: 'Dee', films: [10, 3, 7, 4] }], // years: 1960, 1953, 1957, 1954
  actors: [
    { id: 2, name: 'Ava', films: [0, 1] },
    { id: 3, name: 'Bo', films: [1, 2] },
  ],
};
const ctx: ModeCtx = { cat, people };

const det = (over: Partial<FilmDetails>): FilmDetails => ({
  tmdbId: 1, overview: '', runtime: 90, language: 'en', originalTitle: '', directors: [], cast: [], genres: [], poster: '',
  neighbours: [], sims: [], ...over,
});

describe('person modes', () => {
  it('orders films by year (ties by title) and chains n-1 edges', () => {
    const c = MODES.director.build(ctx, '1');
    expect(c.ordered).toEqual([3, 4, 7, 10]);
    expect(c.edges).toEqual([[3, 4], [4, 7], [7, 10]]);
    expect(c.labels).toEqual([3, 4, 7, 10]);
    expect(new Set(c.members)).toEqual(new Set([3, 4, 7, 10]));
  });

  it('ties in year are broken by title', () => {
    const p: People = { directors: [{ id: 9, name: 'Z', films: [70, 0] }], actors: [] }; // both 1950
    expect(MODES.director.build({ cat, people: p }, '9').ordered).toEqual([0, 70]);
  });

  it('unknown person → empty constellation', () => {
    expect(MODES.actor.build(ctx, '999').members).toEqual([]);
  });

  it('list gives people with counts', () => {
    expect(MODES.actor.list(ctx)).toEqual([
      { key: '2', label: 'Ava', count: 2 },
      { key: '3', label: 'Bo', count: 2 },
    ]);
    expect(MODES.director.list({ cat, people: null })).toEqual([]);
  });
});

describe('genre mode', () => {
  it('caps members at the 150 most-voted films and spans them with a tree', () => {
    const c = MODES.genre.build(ctx, 'Drama');
    expect(c.members).toHaveLength(150);
    expect(Math.max(...c.members)).toBe(149); // highest votes are the lowest indices
    expect(c.edges).toHaveLength(149);
    expect(c.labels).toHaveLength(12);
  });

  it('genre with fewer films uses them all', () => {
    const c = MODES.genre.build(ctx, 'Horror');
    expect(c.members).toHaveLength(100);
    expect(c.members.every((i) => i % 2 === 0)).toBe(true);
  });

  it('list gives genres with counts', () => {
    expect(MODES.genre.list(ctx)).toEqual([
      { key: 'Drama', label: 'Drama', count: 200 },
      { key: 'Horror', label: 'Horror', count: 100 },
    ]);
  });
});

describe('fromFilm', () => {
  it('director mode → first director in people', () => {
    const d = det({ directors: [{ id: 77, name: 'X' }, { id: 1, name: 'Dee' }] });
    expect(MODES.director.fromFilm(ctx, 3, d)).toBe('1');
  });

  it('actor mode skips cast billed 5th or lower who are not in people', () => {
    const d = det({ cast: [{ id: 50, name: 'Lead', order: 0 }, { id: 3, name: 'Bo', order: 1 }, { id: 2, name: 'Ava', order: 2 }] });
    expect(MODES.actor.fromFilm(ctx, 1, d)).toBe('3');
  });

  it('actor mode ignores people billed 6th or lower in this film (their constellation would not contain it)', () => {
    const d = det({ cast: [{ id: 50, name: 'Lead', order: 0 }, { id: 2, name: 'Ava', order: 7 }] });
    expect(MODES.actor.fromFilm(ctx, 1, d)).toBeNull();
  });

  it('genre mode → first TMDB genre', () => {
    expect(MODES.genre.fromFilm(ctx, 0, det({ genres: ['Horror', 'Drama'] }))).toBe('Horror');
  });

  it('no match → null', () => {
    expect(MODES.director.fromFilm(ctx, 3, det({ directors: [{ id: 77, name: 'X' }] }))).toBeNull();
    expect(MODES.actor.fromFilm({ cat, people: null }, 1, det({ cast: [{ id: 3, name: 'Bo', order: 0 }] }))).toBeNull();
  });
});
