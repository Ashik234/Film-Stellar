import { create } from 'zustand';
import { readJSON, STORAGE_PREFIX, writeJSON } from '../storage/safeStorage';
import { MAX_PICKS } from './rank';

export const PICKS_KEY = `${STORAGE_PREFIX}picks`;

const clean = (raw: unknown): number[] =>
  Array.isArray(raw) ? [...new Set(raw.filter((x): x is number => Number.isInteger(x) && x > 0))].slice(0, MAX_PICKS) : [];

interface PicksState {
  /** TMDB ids, first = most important. */
  ids: number[];
  add: (tmdbId: number) => boolean;
  remove: (tmdbId: number) => void;
  move: (tmdbId: number, delta: -1 | 1) => void;
  /** Drop picks the current catalog no longer has (after a data rebuild). */
  prune: (valid: (tmdbId: number) => boolean) => void;
}

const save = (ids: number[]) => writeJSON(PICKS_KEY, ids);

export const usePicks = create<PicksState>((set, get) => ({
  ids: clean(readJSON<unknown>(PICKS_KEY, [])),
  add: (id) => {
    const ids = get().ids;
    if (ids.includes(id)) return true;
    if (ids.length >= MAX_PICKS) return false;
    const next = [...ids, id];
    set({ ids: next });
    save(next);
    return true;
  },
  remove: (id) => {
    const next = get().ids.filter((x) => x !== id);
    set({ ids: next });
    save(next);
  },
  prune: (valid) => {
    const ids = get().ids;
    const next = ids.filter(valid);
    if (next.length === ids.length) return;
    set({ ids: next });
    save(next);
  },
  move: (id, delta) => {
    const ids = [...get().ids];
    const k = ids.indexOf(id);
    const j = k + delta;
    if (k < 0 || j < 0 || j >= ids.length) return;
    [ids[k], ids[j]] = [ids[j], ids[k]];
    set({ ids });
    save(ids);
  },
}));
