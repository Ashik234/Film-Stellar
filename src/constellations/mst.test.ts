import { describe, expect, it } from 'vitest';
import { primMST } from './mst';

const len = (xs: number[], ys: number[], e: [number, number][]) =>
  e.reduce((s, [a, b]) => s + Math.hypot(xs[a] - xs[b], ys[a] - ys[b]), 0);

function kruskal(xs: number[], ys: number[]): number {
  const n = xs.length;
  const edges: [number, number, number][] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) edges.push([Math.hypot(xs[i] - xs[j], ys[i] - ys[j]), i, j]);
  edges.sort((a, b) => a[0] - b[0]);
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  let total = 0;
  for (const [d, a, b] of edges) {
    const ra = find(a), rb = find(b);
    if (ra !== rb) {
      parent[ra] = rb;
      total += d;
    }
  }
  return total;
}

describe('primMST', () => {
  it('unit square → 3 edges, total length 3', () => {
    const xs = [0, 1, 1, 0], ys = [0, 0, 1, 1];
    const e = primMST(xs, ys);
    expect(e).toHaveLength(3);
    expect(len(xs, ys, e)).toBeCloseTo(3);
  });

  it('random points: spanning, connected, minimal', () => {
    let s = 11;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const xs = Array.from({ length: 100 }, r).map((v) => v * 1000);
    const ys = Array.from({ length: 100 }, r).map((v) => v * 1000);
    const e = primMST(xs, ys);
    expect(e).toHaveLength(99);
    const seen = new Set<number>([0]);
    const adj = new Map<number, number[]>();
    for (const [a, b] of e) {
      adj.set(a, [...(adj.get(a) ?? []), b]);
      adj.set(b, [...(adj.get(b) ?? []), a]);
    }
    const stack = [0];
    while (stack.length) for (const n of adj.get(stack.pop()!) ?? []) if (!seen.has(n)) (seen.add(n), stack.push(n));
    expect(seen.size).toBe(100);
    expect(len(xs, ys, e)).toBeCloseTo(kruskal(xs, ys), 6);
  });

  it('0 or 1 points → no edges', () => {
    expect(primMST([], [])).toEqual([]);
    expect(primMST([5], [5])).toEqual([]);
  });
});
