import { loadGraph } from '../data/lazy';
import { useStore } from '../store';
import { buildAdjacency, findJourney } from './graph';

let adjacency: Promise<Map<number, number>[]> | null = null;
const loadAdjacency = () => {
  if (!adjacency) {
    adjacency = loadGraph().then(buildAdjacency);
    adjacency.catch(() => (adjacency = null));
  }
  return adjacency;
};

let seq = 0;

/** Chart the kindred-film path between two films and frame it. Later calls win over slower earlier ones. */
export async function startJourney(from: number, to: number): Promise<void> {
  const my = ++seq;
  const st = useStore.getState();
  st.setConOpen(false); // the journey list takes the left side
  st.setConstellation('off', null); // its panel is closing; don't leave the sky dimmed by it
  st.select(-1); // give the whole path room; stops reopen films
  st.setJourney({ from, to, status: 'loading', path: [], sims: [] });
  try {
    const adj = await loadAdjacency();
    if (my !== seq) return;
    const j = findJourney(adj, from, to);
    const s = useStore.getState();
    // A film opened while the graph loaded keeps the camera; the path still appears on the map.
    const frame = (idx: number[]) => s.selected < 0 && s.fitIndices(idx);
    if (!j) {
      s.setJourney({ from, to, status: 'none', path: [], sims: [] });
      frame([from, to]);
      return;
    }
    s.setJourney({ from, to, status: 'ready', path: j.path, sims: j.sims });
    frame(j.path);
  } catch {
    if (my === seq) useStore.getState().setJourney({ from, to, status: 'error', path: [], sims: [] });
  }
}

export function clearJourney(): void {
  ++seq;
  if (useStore.getState().journey) useStore.getState().setJourney(null);
}
