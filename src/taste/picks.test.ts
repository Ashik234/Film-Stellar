import { beforeEach, describe, expect, it, vi } from 'vitest';

const mem = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
});
const { usePicks, PICKS_KEY } = await import('./picks');

beforeEach(() => {
  mem.clear();
  usePicks.setState({ ids: [] });
});

describe('picks', () => {
  it('prune drops picks that are no longer in the catalog and persists', () => {
    for (const id of [1, 2, 3]) usePicks.getState().add(id);
    usePicks.getState().prune((id) => id !== 2);
    expect(usePicks.getState().ids).toEqual([1, 3]);
    expect(JSON.parse(mem.get(PICKS_KEY)!)).toEqual([1, 3]);
  });

  it('prune is a no-op when everything is valid (no storage write)', () => {
    usePicks.getState().add(1);
    mem.clear();
    usePicks.getState().prune(() => true);
    expect(mem.has(PICKS_KEY)).toBe(false);
  });
});
