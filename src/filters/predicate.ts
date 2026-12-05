import type { Constellation } from '../constellations/modes';
import type { Catalog } from '../data/types';

export interface Filters {
  /** Genre bit indices; a film matches if it has any of them. */
  genres: number[];
  /** Minimum rating on the ×10 scale (0 = off). */
  minRating: number;
  /** Decade starts, e.g. 1990. */
  decades: number[];
  gems: boolean;
}

export const EMPTY_FILTERS: Filters = { genres: [], minRating: 0, decades: [], gems: false };

export const DIM_CONSTELLATION = 0.2;
export const DIM_FILTER = 0.08;

export const filtersActive = (f: Filters) => f.genres.length > 0 || f.minRating > 0 || f.decades.length > 0 || f.gems;

export function isGem(cat: Catalog, i: number): boolean {
  return cat.gem[i] === 1;
}

export function matches(f: Filters, cat: Catalog, i: number): boolean {
  if (f.genres.length) {
    let mask = 0;
    for (const b of f.genres) mask |= 1 << b;
    if ((cat.genreMask[i] & mask) === 0) return false;
  }
  if (f.minRating > 0 && cat.rating[i] < f.minRating) return false;
  if (f.decades.length && !f.decades.includes(Math.floor(cat.year[i] / 10) * 10)) return false;
  if (f.gems && !isGem(cat, i)) return false;
  return true;
}

/**
 * Per-film alpha: 1, 0.2 outside the constellation, 0.08 failing filters or outside `only` ("show only my
 * films") — the lowest that applies.
 */
export function visibility(
  cat: Catalog,
  f: Filters,
  c: Constellation | null | undefined,
  only?: Set<number> | null,
): Float32Array {
  const v = new Float32Array(cat.count).fill(1);
  if (c) {
    v.fill(DIM_CONSTELLATION);
    for (const i of c.members) v[i] = 1;
  }
  if (filtersActive(f)) for (let i = 0; i < cat.count; i++) if (!matches(f, cat, i)) v[i] = Math.min(v[i], DIM_FILTER);
  if (only) for (let i = 0; i < cat.count; i++) if (!only.has(i)) v[i] = Math.min(v[i], DIM_FILTER);
  return v;
}

export function countMatches(cat: Catalog, f: Filters): number {
  let n = 0;
  for (let i = 0; i < cat.count; i++) if (matches(f, cat, i)) n++;
  return n;
}
