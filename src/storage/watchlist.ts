import { create } from 'zustand';
import { readJSON, STORAGE_PREFIX, writeJSON } from './safeStorage';

export type Status = 'watching' | 'plan' | 'watched';
export const STATUSES: { key: Status; label: string }[] = [
  { key: 'watching', label: 'Watching' },
  { key: 'plan', label: 'Plan' },
  { key: 'watched', label: 'Watched' },
];
export const WATCHLIST_KEY = `${STORAGE_PREFIX}watchlist`;

const VALID = new Set<string>(STATUSES.map((s) => s.key));

/** Keep only {numeric tmdbId: valid status} entries from whatever storage held. */
export function sanitizeWatchlist(raw: unknown): Record<number, Status> {
  const out: Record<number, Status> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (/^\d+$/.test(k) && typeof v === 'string' && VALID.has(v)) out[Number(k)] = v as Status;
  }
  return out;
}

/** A string that changes only when the set of Watched films changes (Plan/Watching edits don't). */
export function watchedKey(items: Record<number, Status>): string {
  return Object.keys(items)
    .filter((id) => items[Number(id)] === 'watched')
    .sort()
    .join(',');
}

interface WatchState {
  /** Keyed by TMDB id so entries survive data rebuilds. */
  items: Record<number, Status>;
  get: (tmdbId: number) => Status | null;
  set: (tmdbId: number, s: Status | null) => void;
  all: () => Record<number, Status>;
}

export const useWatchlist = create<WatchState>((set, get) => ({
  items: sanitizeWatchlist(readJSON<unknown>(WATCHLIST_KEY, {})),
  get: (id) => get().items[id] ?? null,
  set: (id, s) => {
    const items = { ...get().items };
    if (s) items[id] = s;
    else delete items[id];
    set({ items });
    writeJSON(WATCHLIST_KEY, items);
  },
  all: () => get().items,
}));
