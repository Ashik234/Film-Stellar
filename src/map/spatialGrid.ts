/** Uniform-grid spatial hash over world coordinates for nearest-star hit-testing. */
export class SpatialGrid {
  private cells = new Map<number, number[]>();

  constructor(
    private xs: Float32Array,
    private ys: Float32Array,
    private cellSize: number,
  ) {
    for (let i = 0; i < xs.length; i++) {
      const k = this.key(Math.floor(xs[i] / cellSize), Math.floor(ys[i] / cellSize));
      const b = this.cells.get(k);
      if (b) b.push(i);
      else this.cells.set(k, [i]);
    }
  }

  private key(cx: number, cy: number): number {
    return (cx + 2048) * 4096 + (cy + 2048);
  }

  nearest(wx: number, wy: number, maxDist: number, accept?: (i: number) => boolean): number {
    const r = Math.ceil(maxDist / this.cellSize);
    const gx = Math.floor(wx / this.cellSize);
    const gy = Math.floor(wy / this.cellSize);
    let best = -1;
    let bd = maxDist * maxDist;
    for (let cx = gx - r; cx <= gx + r; cx++) {
      for (let cy = gy - r; cy <= gy + r; cy++) {
        const b = this.cells.get(this.key(cx, cy));
        if (!b) continue;
        for (const i of b) {
          if (accept && !accept(i)) continue;
          const dx = this.xs[i] - wx;
          const dy = this.ys[i] - wy;
          const d = dx * dx + dy * dy;
          if (d <= bd) {
            bd = d;
            best = i;
          }
        }
      }
    }
    return best;
  }
}
