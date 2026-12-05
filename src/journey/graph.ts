/** Kindred-film graph from graph.bin: FSG1 | uint32 n | uint32 k | n·k uint16 neighbours | n·k uint8 similarity. */
export interface Graph {
  n: number;
  k: number;
  idx: Uint16Array;
  sim: Float32Array;
}

export const MAX_HOPS = 12;

export function decodeGraph(buf: ArrayBuffer): Graph {
  const dv = new DataView(buf);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'FSG1') throw new Error(`graph.bin: bad magic "${magic}"`);
  const n = dv.getUint32(4, true);
  const k = dv.getUint32(8, true);
  const idx = new Uint16Array(n * k);
  for (let j = 0; j < n * k; j++) idx[j] = dv.getUint16(12 + j * 2, true);
  const raw = new Uint8Array(buf, 12 + n * k * 2, n * k);
  const sim = new Float32Array(n * k);
  for (let j = 0; j < n * k; j++) sim[j] = raw[j] / 255;
  return { n, k, idx, sim };
}

/** Undirected neighbour maps (neighbour → similarity), keeping the stronger direction of each pair. */
export function buildAdjacency(g: Graph): Map<number, number>[] {
  const adj = Array.from({ length: g.n }, () => new Map<number, number>());
  for (let i = 0; i < g.n; i++) {
    for (let k = 0; k < g.k; k++) {
      const j = g.idx[i * g.k + k];
      if (j === i || j >= g.n) continue;
      const s = g.sim[i * g.k + k];
      if (s > (adj[i].get(j) ?? -1)) adj[i].set(j, s);
      if (s > (adj[j].get(i) ?? -1)) adj[j].set(i, s);
    }
  }
  return adj;
}

export interface Journey {
  /** Film indices from start to destination. */
  path: number[];
  /** Similarity of each hop (path.length - 1 entries). */
  sims: number[];
}

/**
 * Fewest hops (BFS layers); among equally short paths, the highest total similarity (DP over the BFS DAG).
 * Null when `to` is unreachable within `maxHops`.
 */
export function findJourney(adj: Map<number, number>[], from: number, to: number, maxHops = MAX_HOPS): Journey | null {
  if (from === to) return { path: [from], sims: [] };
  const n = adj.length;
  const dist = new Int16Array(n).fill(-1);
  const score = new Float64Array(n);
  const parent = new Int32Array(n).fill(-1);
  dist[from] = 0;
  let layer = [from];
  for (let d = 0; d < maxHops && layer.length && dist[to] < 0; d++) {
    const next: number[] = [];
    for (const u of layer) {
      for (const [v, s] of adj[u]) {
        if (dist[v] === -1) {
          dist[v] = d + 1;
          next.push(v);
        } else if (dist[v] !== d + 1) continue;
        const cand = score[u] + s;
        if (parent[v] === -1 || cand > score[v]) {
          score[v] = cand;
          parent[v] = u;
        }
      }
    }
    layer = next;
  }
  if (dist[to] < 0) return null;
  const path = [to];
  while (path[path.length - 1] !== from) path.push(parent[path[path.length - 1]]);
  path.reverse();
  const sims = path.slice(1).map((v, k) => adj[path[k]].get(v) ?? 0);
  return { path, sims };
}
