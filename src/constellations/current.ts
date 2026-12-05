import type { Catalog, People } from '../data/types';
import type { Mode } from '../store';
import { MODES, type Constellation } from './modes';

export const GOLD = '#d9b56a';

export function genreColor(cat: Catalog, genre: string): string {
  const b = Math.max(0, cat.genres.indexOf(genre));
  return `hsl(${(b * 47 + 20) % 360} 62% 70%)`;
}

let memo: { cat: Catalog; people: People | null; mode: Mode; sel: string | null; c: Constellation | null } | null = null;

/** The active constellation for (mode, selection), memoised so the map and the panel share one build. */
export function currentConstellation(
  cat: Catalog,
  people: People | null,
  mode: Mode,
  selection: string | null,
): Constellation | null {
  if (memo && memo.cat === cat && memo.people === people && memo.mode === mode && memo.sel === selection) return memo.c;
  const c = mode === 'off' || !selection ? null : MODES[mode].build({ cat, people }, selection);
  memo = { cat, people, mode, sel: selection, c: c && c.members.length ? c : null };
  return memo.c;
}
