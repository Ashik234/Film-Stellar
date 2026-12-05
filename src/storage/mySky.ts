import type { Catalog } from '../data/types';
import type { Status } from './watchlist';

export const RING_COLORS: Record<Status, string> = { watched: '#d9b56a', plan: '#8ab4ff', watching: '#7fd49a' };
export const ringColor = (s: Status): string => RING_COLORS[s];

export interface SkyRings {
  idx: number[];
  color: string[];
}

/** Watchlist entries as catalog indices + ring colours; TMDB ids missing from this catalog are skipped. */
export function skyRings(cat: Catalog, items: Record<number, Status>): SkyRings {
  const idx: number[] = [];
  const color: string[] = [];
  for (const [id, status] of Object.entries(items)) {
    const i = cat.byTmdbId.get(Number(id));
    if (i === undefined) continue;
    idx.push(i);
    color.push(ringColor(status));
  }
  return { idx, color };
}

/** Films "Show only my films" keeps lit, or null when none are in this catalog (never dim the whole sky). */
export function onlyMineSet(cat: Catalog, items: Record<number, Status>): Set<number> | null {
  const { idx } = skyRings(cat, items);
  return idx.length ? new Set(idx) : null;
}

/** How films split across the map's regions, most films first. */
export function regionCounts(cat: Catalog, idx: number[]): { name: string; n: number }[] {
  const counts = new Map<number, number>();
  for (const i of idx) counts.set(cat.cluster[i], (counts.get(cat.cluster[i]) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .map(([c, n]) => ({ name: cat.clusters[c]?.name ?? `Region ${c + 1}`, n }));
}
