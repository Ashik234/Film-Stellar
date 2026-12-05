import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseCatalog } from '../data/catalog';
import type { FilmDetails, MapJson, People } from '../data/types';

// Details resolve only when the test says so, to reproduce slow chunk loads.
const pending = new Map<number, (d: FilmDetails) => void>();
vi.mock('../data/lazy', () => ({
  getDetails: (i: number) => new Promise<FilmDetails>((res) => pending.set(i, res)),
}));

const { useStore } = await import('../store');
const { clickStar } = await import('./actions');

const n = 4;
const cat = parseCatalog({
  v: 1, media: 'movie', built: 'b', count: n, genres: ['Drama'], clusters: [], gems: { minRating: 8, maxVotes: 1 },
  films: {
    id: [10, 11, 12, 13], title: ['A', 'B', 'C', 'D'], year: [2000, 2001, 2002, 2003], x: [0, 1, 2, 3], y: [0, 1, 2, 3],
    cluster: [0, 0, 0, 0], size: [0, 0, 0, 0], genres: [1, 1, 1, 1], rating: [70, 70, 70, 70], votes: [4, 3, 2, 1], director: ['', '', '', ''],
  },
} as MapJson);
const people: People = {
  directors: [
    { id: 1, name: 'Dee', films: [0, 1] },
    { id: 2, name: 'Em', films: [2, 3] },
  ],
  actors: [],
};
const det = (dirId: number): FilmDetails => ({
  tmdbId: 0, overview: '', runtime: 90, language: 'en', originalTitle: '', genres: ['Drama'], poster: '',
  directors: [{ id: dirId, name: 'x' }], cast: [], neighbours: [], sims: [],
});
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  pending.clear();
  useStore.setState({ catalog: cat, people, mode: 'director', selection: '1', selected: -1, cameraRequest: null });
});

describe('clickStar races', () => {
  it('ignores a details result that arrives after the user turned the mode off', async () => {
    const p = clickStar(2); // Em's film, not in Dee's constellation
    useStore.getState().setConstellation('off', null);
    pending.get(2)!(det(2));
    await p;
    await flush();
    expect(useStore.getState().mode).toBe('off');
    expect(useStore.getState().selection).toBeNull();
  });

  it('the later click wins even if the earlier details load last', async () => {
    useStore.setState({ mode: 'director', selection: '9' }); // neither film is a member
    const first = clickStar(0); // → Dee
    const second = clickStar(2); // → Em
    pending.get(2)!(det(2));
    await second;
    pending.get(0)!(det(1));
    await first;
    await flush();
    expect(useStore.getState().selection).toBe('2');
  });
});
