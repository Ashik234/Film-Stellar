import type { Catalog } from '../data/types';

/** How deep into the taste ranking a taste-biased surprise may reach. */
export const TASTE_POOL = 300;
export const RECENT_MAX = 20;

export interface SurpriseOpts {
  /** Film indices ranked by taste (best first), or null without picks. Only the first TASTE_POOL count. */
  pool: ArrayLike<number> | null;
  watched: Set<number>;
  recent: number[];
  rand?: () => number;
}

/**
 * A random hidden gem. Tiers, first non-empty wins: taste-pool gems that are neither Watched nor recent;
 * any such gem; any gem not Watched; any gem. Null only when the catalog has no gems at all.
 */
export function pickSurprise(cat: Catalog, { pool, watched, recent, rand = Math.random }: SurpriseOpts): number | null {
  const recentSet = new Set(recent);
  const fresh = (i: number) => cat.gem[i] === 1 && !watched.has(i) && !recentSet.has(i);
  const tiers: (() => number[])[] = [
    () => {
      const out: number[] = [];
      if (pool) for (let k = 0; k < Math.min(TASTE_POOL, pool.length); k++) if (fresh(pool[k])) out.push(pool[k]);
      return out;
    },
    () => gems(cat, fresh),
    () => gems(cat, (i) => cat.gem[i] === 1 && !watched.has(i)),
    () => gems(cat, (i) => cat.gem[i] === 1),
  ];
  for (const tier of tiers) {
    const c = tier();
    if (c.length) return c[Math.min(c.length - 1, Math.floor(rand() * c.length))];
  }
  return null;
}

function gems(cat: Catalog, ok: (i: number) => boolean): number[] {
  const out: number[] = [];
  for (let i = 0; i < cat.count; i++) if (ok(i)) out.push(i);
  return out;
}

// ---- session memory (not persisted: a new visit may resurface old favourites)

let recentList: number[] = [];

export const recentSurprises = (): number[] => recentList;
export const clearSurprises = (): void => {
  recentList = [];
};
export function rememberSurprise(i: number): void {
  recentList = [...recentList.filter((x) => x !== i), i].slice(-RECENT_MAX);
}
