import { loadVectors } from '../data/lazy';
import { useWatchlist } from '../storage/watchlist';
import { useStore } from '../store';
import { usePicks } from '../taste/picks';
import { rankAll, tasteVector } from '../taste/rank';
import { pickSurprise, recentSurprises, rememberSurprise, TASTE_POOL } from './surprise';

/** Fly to a random hidden gem (taste-biased when there are picks) and open its panel. */
export async function surpriseMe(): Promise<number | null> {
  const cat = useStore.getState().catalog;
  if (!cat) return null;

  const watched = new Set<number>();
  for (const [id, status] of Object.entries(useWatchlist.getState().items)) {
    const i = cat.byTmdbId.get(Number(id));
    if (status === 'watched' && i !== undefined) watched.add(i);
  }
  const picks = usePicks
    .getState()
    .ids.map((id) => cat.byTmdbId.get(id))
    .filter((i): i is number => i !== undefined);

  let pool: Int32Array | null = null;
  if (picks.length) {
    try {
      const v = await loadVectors();
      pool = rankAll(v.data, v.dim, tasteVector(v.data, v.dim, picks), new Set(picks)).subarray(0, TASTE_POOL);
    } catch {
      pool = null; // taste data unavailable: any gem will do
    }
  }

  const i = pickSurprise(cat, { pool, watched, recent: recentSurprises() });
  if (i === null) return null;
  rememberSurprise(i);
  const st = useStore.getState();
  st.select(i);
  st.flyTo(i);
  return i;
}
