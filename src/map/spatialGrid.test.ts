import { describe, expect, it } from 'vitest';
import { SpatialGrid } from './spatialGrid';

function rand(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

describe('SpatialGrid', () => {
  it('nearest returns closest within maxDist, -1 outside, respects accept filter', () => {
    const r = rand(7);
    const n = 2000;
    const xs = new Float32Array(n);
    const ys = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      xs[i] = r() * 1000;
      ys[i] = r() * 1000;
    }
    const g = new SpatialGrid(xs, ys, 20);
    const brute = (x: number, y: number, max: number, accept?: (i: number) => boolean) => {
      let best = -1;
      let bd = max * max;
      for (let i = 0; i < n; i++) {
        if (accept && !accept(i)) continue;
        const d = (xs[i] - x) ** 2 + (ys[i] - y) ** 2;
        if (d <= bd) {
          bd = d;
          best = i;
        }
      }
      return best;
    };
    for (let k = 0; k < 300; k++) {
      const x = r() * 1000;
      const y = r() * 1000;
      const max = 5 + r() * 60; // includes maxDist > cellSize
      expect(g.nearest(x, y, max)).toBe(brute(x, y, max));
      const even = (i: number) => i % 2 === 0;
      expect(g.nearest(x, y, max, even)).toBe(brute(x, y, max, even));
    }
    expect(g.nearest(-500, -500, 10)).toBe(-1);
  });
});
