import { describe, expect, it } from 'vitest';
import { buildAdjacency, decodeGraph, findJourney, MAX_HOPS, type Graph } from './graph';

/** FSG1 | n | k | uint16 idx | uint8 sim — the layout pipeline/export.py writes. */
function encode(n: number, k: number, idx: number[][], sim: number[][]): ArrayBuffer {
  const buf = new ArrayBuffer(12 + n * k * 3);
  const dv = new DataView(buf);
  'FSG1'.split('').forEach((c, i) => dv.setUint8(i, c.charCodeAt(0)));
  dv.setUint32(4, n, true);
  dv.setUint32(8, k, true);
  idx.flat().forEach((v, j) => dv.setUint16(12 + j * 2, v, true));
  sim.flat().forEach((v, j) => dv.setUint8(12 + n * k * 2 + j, Math.round(v * 255)));
  return buf;
}

/** A graph from directed edge lists (each node lists k=2 neighbours; -1 pads with a self-loop). */
function graph(lists: [number, number][][]): Graph {
  const n = lists.length;
  const idx = lists.map((l, i) => l.map(([j]) => (j < 0 ? i : j)));
  const sim = lists.map((l) => l.map(([, s]) => s));
  return decodeGraph(encode(n, 2, idx, sim));
}
const e = (j: number, s = 0.5): [number, number] => [j, s];
const none: [number, number] = [-1, 0];

describe('graph.bin', () => {
  it('decodes the header, uint16 neighbours and uint8 similarities', () => {
    const g = decodeGraph(encode(3, 2, [[1, 2], [0, 2], [1, 0]], [[0.9, 0.5], [0.8, 0.4], [1, 0]]));
    expect([g.n, g.k]).toEqual([3, 2]);
    expect(Array.from(g.idx)).toEqual([1, 2, 0, 2, 1, 0]);
    expect(g.sim[0]).toBeCloseTo(0.9, 2);
    expect(g.sim[4]).toBeCloseTo(1, 5);
  });

  it('rejects a file that is not FSG1', () => {
    const b = encode(1, 1, [[0]], [[0]]);
    new DataView(b).setUint8(0, 88);
    expect(() => decodeGraph(b)).toThrow(/magic/);
  });

  it('adjacency is undirected, keeps the stronger direction, and drops self-loops', () => {
    const adj = buildAdjacency(graph([[e(1, 0.4), none], [e(0, 0.8), none], [e(0, 0.6), none]]));
    expect(adj[0].get(1)).toBeCloseTo(0.8, 2);
    expect(adj[0].get(2)).toBeCloseTo(0.6, 2); // only 2 → 0 was listed
    expect(adj[1].has(1)).toBe(false);
  });
});

describe('findJourney', () => {
  it('finds the fewest hops', () => {
    // 0-1-2-3 chain plus a long detour 0-4-5-6-3
    const adj = buildAdjacency(
      graph([[e(1), e(4)], [e(2), none], [e(3), none], [none, none], [e(5), none], [e(6), none], [e(3), none]]),
    );
    expect(findJourney(adj, 0, 3)!.path).toEqual([0, 1, 2, 3]);
  });

  it('among equally short paths takes the highest total similarity, and reports each hop', () => {
    // two 2-hop routes 0→1→3 (0.5+0.5) and 0→2→3 (0.9+0.8)
    const adj = buildAdjacency(graph([[e(1, 0.5), e(2, 0.9)], [e(3, 0.5), none], [e(3, 0.8), none], [none, none]]));
    const j = findJourney(adj, 0, 3)!;
    expect(j.path).toEqual([0, 2, 3]);
    expect(j.sims[0]).toBeCloseTo(0.9, 2);
    expect(j.sims[1]).toBeCloseTo(0.8, 2);
  });

  it('returns null when the target is unreachable or beyond the hop cap', () => {
    const split = buildAdjacency(graph([[e(1), none], [none, none], [e(3), none], [none, none]]));
    expect(findJourney(split, 0, 3)).toBeNull();
    const n = MAX_HOPS + 2; // a chain one hop too long
    const chain = buildAdjacency(graph(Array.from({ length: n }, (_, i) => [i + 1 < n ? e(i + 1) : none, none])));
    expect(findJourney(chain, 0, n - 1)).toBeNull();
    expect(findJourney(chain, 0, n - 2)!.path).toHaveLength(MAX_HOPS + 1);
  });

  it('a journey to itself is a single stop', () => {
    const adj = buildAdjacency(graph([[e(1), none], [none, none]]));
    expect(findJourney(adj, 1, 1)).toEqual({ path: [1], sims: [] });
  });
});
