import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseCatalog } from '../data/catalog';
import type { MapJson, People } from '../data/types';
import { useStore } from '../store';
import { createRouteApplier } from './useHashSync';

const cat = parseCatalog({
  v: 1, media: 'movie', built: 'b', count: 2, genres: ['Drama'], clusters: [], gems: { minRating: 8, maxVotes: 1 },
  films: {
    id: [603, 550], title: ['M', 'F'], year: [1999, 1999], x: [0, 1], y: [0, 1], cluster: [0, 0], size: [0, 0],
    genres: [1, 1], rating: [80, 80], votes: [2, 1], director: ['', ''],
  },
} as MapJson);
const people: People = { directors: [{ id: 7, name: 'D', films: [0, 1] }], actors: [] };

let flyTo: ReturnType<typeof vi.fn>;
beforeEach(() => {
  flyTo = vi.fn();
  useStore.setState({ catalog: cat, people: null, mode: 'off', selection: null, selected: -1, flyTo });
});

describe('route applier', () => {
  it('people loading does not re-apply an already-applied film link (no camera jump)', () => {
    let hash = '#/film/550';
    const apply = createRouteApplier(cat, () => hash);
    apply('hash');
    expect(flyTo).toHaveBeenCalledTimes(1);
    useStore.setState({ people });
    apply('people');
    expect(flyTo).toHaveBeenCalledTimes(1);
    hash = '#/film/603';
    apply('hash');
    expect(flyTo).toHaveBeenCalledTimes(2);
  });

  it('a person link waits for people, then applies once they load', () => {
    const apply = createRouteApplier(cat, () => '#/director/7');
    apply('hash');
    expect(useStore.getState().mode).toBe('off');
    useStore.setState({ people });
    apply('people');
    expect(useStore.getState().mode).toBe('director');
    expect(useStore.getState().selection).toBe('7');
  });

  it('a hash change to a constellation closes the open film, so the URL is not overwritten', () => {
    useStore.setState({ people, selected: 1 });
    const apply = createRouteApplier(cat, () => '#/genre/drama');
    apply('hash');
    expect(useStore.getState().selected).toBe(-1);
    expect(useStore.getState().mode).toBe('genre');
  });
});
