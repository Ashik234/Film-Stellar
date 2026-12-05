import { getDetails } from '../data/lazy';
import { useStore, type Mode } from '../store';
import { currentConstellation } from './current';
import { MODES } from './modes';

/** Switch to a constellation and frame it. */
export function openConstellation(mode: Mode, key: string | null): void {
  const st = useStore.getState();
  st.setConstellation(mode, key);
  if (!st.catalog || mode === 'off' || !key) return;
  const c = currentConstellation(st.catalog, st.people, mode, key);
  if (c) st.fitIndices(c.members);
}

/** Choosing a mode chip: pick the first entry (most films) so the sky responds immediately. */
export function chooseMode(mode: Mode): void {
  const st = useStore.getState();
  if (mode === 'off' || !st.catalog) return openConstellation('off', null);
  const first = MODES[mode].list({ cat: st.catalog, people: st.people })[0];
  openConstellation(mode, first ? first.key : null);
}

let clickSeq = 0;

/**
 * A star click. With no mode: open the film. In a mode: jump to that film's director / top actor /
 * main genre — unless the film is already in the current constellation, in which case open it.
 */
export async function clickStar(i: number): Promise<void> {
  const mine = ++clickSeq; // a newer click (or any sync path below) makes older pending clicks stale
  const st = useStore.getState();
  if (i < 0) return;
  const { catalog: cat, people, mode, selection } = st;
  if (!cat || mode === 'off') return st.select(i);
  const current = currentConstellation(cat, people, mode, selection);
  if (current?.members.includes(i)) return st.select(i);
  try {
    const d = await getDetails(i);
    // The details may land late: drop the result if the user clicked again or changed mode meanwhile.
    const now = useStore.getState();
    if (mine !== clickSeq || now.mode !== mode || now.selection !== selection) return;
    const key = MODES[mode].fromFilm({ cat, people }, i, d);
    if (key && key !== selection) openConstellation(mode, key);
    else st.select(i);
  } catch {
    if (mine === clickSeq) useStore.getState().select(i);
  }
}
