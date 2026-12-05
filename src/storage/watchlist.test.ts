import { beforeEach, describe, expect, it, vi } from 'vitest';

const mem = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
});

const { useWatchlist, WATCHLIST_KEY, sanitizeWatchlist } = await import('./watchlist');

beforeEach(() => {
  mem.clear();
  useWatchlist.setState({ items: {} });
});

describe('watchlist', () => {
  it('set → get → clear round-trips and persists', () => {
    const w = useWatchlist.getState();
    w.set(603, 'plan');
    expect(useWatchlist.getState().get(603)).toBe('plan');
    expect(JSON.parse(mem.get(WATCHLIST_KEY)!)).toEqual({ '603': 'plan' });
    useWatchlist.getState().set(603, 'watched');
    expect(useWatchlist.getState().get(603)).toBe('watched');
    useWatchlist.getState().set(603, null);
    expect(useWatchlist.getState().get(603)).toBeNull();
    expect(JSON.parse(mem.get(WATCHLIST_KEY)!)).toEqual({});
  });

  it('key is namespaced', () => {
    expect(WATCHLIST_KEY).toBe('filmstellar:v1:watchlist');
  });

  it('sanitize drops junk entries from storage', () => {
    expect(sanitizeWatchlist({ '1': 'plan', '2': 'nope', x: 'watched', '3': 'watching' })).toEqual({ 1: 'plan', 3: 'watching' });
    expect(sanitizeWatchlist('garbage')).toEqual({});
    expect(sanitizeWatchlist(null)).toEqual({});
  });
});
