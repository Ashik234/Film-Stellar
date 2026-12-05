/**
 * Pre-rendered glow sprites packed into ONE atlas canvas: one row per colour, one cell per radius bucket.
 * A single source texture lets the browser batch thousands of drawImage calls; 160 separate sprite
 * canvases measured ~30× slower (a texture switch per star).
 */
export const RADIUS_BUCKETS = [1, 1.5, 2.2, 3, 4, 5.5, 7.5, 10];
const GLOW = 5; // glow radius as a multiple of the core radius (as in the mockup)

export function regionColor(cluster: number): string {
  return `hsl(${(cluster * 137.508) % 360} 35% 72%)`;
}

export function bucketFor(r: number): number {
  let b = 0;
  while (b < RADIUS_BUCKETS.length - 1 && RADIUS_BUCKETS[b + 1] <= r) b++;
  return b;
}

/** Size in CSS px a sprite is drawn at for a star of core radius r. */
export const drawSize = (r: number) => r * GLOW * 2;

interface Cell {
  x: number;
  y: number;
  size: number;
}

export class SpriteAtlas {
  readonly canvas: HTMLCanvasElement;
  private cells: Cell[][] = [];

  constructor(colors: string[], dpr: number) {
    const sizes = RADIUS_BUCKETS.map((r) => Math.ceil(r * GLOW * 2 * dpr) + 2);
    const rowW = sizes.reduce((a, b) => a + b, 0);
    const rowH = sizes[sizes.length - 1];
    this.canvas = document.createElement('canvas');
    this.canvas.width = rowW;
    this.canvas.height = rowH * colors.length;
    const g = this.canvas.getContext('2d')!;
    colors.forEach((color, row) => {
      let x = 0;
      const cells: Cell[] = [];
      RADIUS_BUCKETS.forEach((r, b) => {
        const size = sizes[b];
        const y = row * rowH;
        const mid = size / 2;
        const R = r * GLOW * dpr;
        const grad = g.createRadialGradient(x + mid, y + mid, 0, x + mid, y + mid, R);
        grad.addColorStop(0, color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        g.globalAlpha = 0.55;
        g.fillStyle = grad;
        g.beginPath();
        g.arc(x + mid, y + mid, R, 0, Math.PI * 2);
        g.fill();
        g.globalAlpha = 1;
        g.fillStyle = color;
        g.beginPath();
        g.arc(x + mid, y + mid, r * dpr, 0, Math.PI * 2);
        g.fill();
        cells.push({ x, y, size });
        x += size;
      });
      this.cells.push(cells);
    });
  }

  /** Draw sprite (colour row, bucket) centred at (cx, cy) with CSS-px size d. */
  draw(ctx: CanvasRenderingContext2D, row: number, bucket: number, cx: number, cy: number, d: number): void {
    const c = this.cells[row][bucket];
    ctx.drawImage(this.canvas, c.x, c.y, c.size, c.size, cx - d / 2, cy - d / 2, d, d);
  }
}
