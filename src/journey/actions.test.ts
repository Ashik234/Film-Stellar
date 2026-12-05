import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Graph } from './graph';

let release: (g: Graph) => void = () => {};
let fail: (e: Error) => void = () => {};
vi.mock('../data/lazy', () => ({
  loadGraph: () =>
    new Promise<Graph>((res, rej) => {
      release = res;
      fail = rej;
    }),
}));

const { parseCatalog } = await import('../data/catalog');
// Fresh modules per test: actions.ts caches the loaded graph, and the store is a singleton.
let useStore: (typeof import('../store'))['useStore'];
let startJourney: (typeof import('./actions'))['startJourney'];

// 0 — 1 — 2 chain
const graph: Graph = { n: 3, k: 1, idx: Uint16Array.from([1, 2, 1]), sim: Float32Array.from([0.8, 0.7, 0.7]) };
const cat = parseCatalog({
  v: 1, media: 'movie', built: 'b', count: 3, genres: ['Drama'], clusters: [], gems: { minRating: 7, maxVotes: 9 },
  films: {
    id: [1, 2, 3], title: ['A', 'B', 'C'], year: [2000, 2001, 2002], x: [0, 5, 10], y: [0, 5, 10],
    cluster: [0, 0, 0], size: [0, 0, 0], genres: [1, 1, 1], rating: [70, 70, 70], votes: [5, 5, 5], director: ['', '', ''],
  },
});
const tick = () => new Promise((r) => setTimeout(r, 0));

beforeEach(async () => {
  vi.resetModules();
  ({ useStore } = await import('../store'));
  ({ startJourney } = await import('./actions'));
  useStore.setState({ catalog: cat, selected: -1, mode: 'off', selection: null, journey: null, cameraRequest: null });
});

describe('startJourney', () => {
  it('turns off an active constellation so the sky is not left dimmed without its panel', async () => {
    useStore.setState({ mode: 'genre', selection: 'Drama', conOpen: true });
    const p = startJourney(0, 2);
    release(graph);
    await p;
    const s = useStore.getState();
    expect([s.mode, s.selection, s.conOpen]).toEqual(['off', null, false]);
    expect(s.journey?.path).toEqual([0, 1, 2]);
    expect(s.cameraRequest?.kind).toBe('bounds');
  });

  it('does not yank the camera away from a film opened while the route was loading', async () => {
    const p = startJourney(0, 2);
    useStore.getState().select(1);
    useStore.getState().flyTo(1);
    const flight = useStore.getState().cameraRequest;
    release(graph);
    await p;
    expect(useStore.getState().journey?.status).toBe('ready');
    expect(useStore.getState().cameraRequest).toBe(flight);
  });

  it('a failed graph load can be retried', async () => {
    const p = startJourney(0, 2);
    fail(new Error('offline'));
    await p;
    expect(useStore.getState().journey?.status).toBe('error');
    const again = startJourney(0, 2);
    await tick();
    release(graph);
    await again;
    expect(useStore.getState().journey?.status).toBe('ready');
  });
});
