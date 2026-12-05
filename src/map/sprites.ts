/** Pre-rendered glow sprites: one small canvas per (hue, radius bucket). */
export const RADIUS_BUCKETS = [1, 1.5, 2.2, 3, 4, 5.5, 7.5, 10];
const GLOW = 5; // glow radius as a multiple of the core radius (as in the mockup)

export function regionColor(cluster: number): string {
  return `hsl(${(cluster * 137.508) % 360} 35% 72%)`;
}

export function regionHue(cluster: number): number {
  return (cluster * 137.508) % 360;
}

export function bucketFor(r: number): number {
  let b = 0;
  while (b < RADIUS_BUCKETS.length - 1 && RADIUS_BUCKETS[b + 1] <= r) b++;
  return b;
}

function makeSprite(color: string, r: number, dpr: number): HTMLCanvasElement {
  const R = r * GLOW;
  const size = Math.ceil(R * 2 * dpr) + 2;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const mid = size / 2;
  const grad = g.createRadialGradient(mid, mid, 0, mid, mid, R * dpr);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalAlpha = 0.55;
  g.fillStyle = grad;
  g.beginPath();
  g.arc(mid, mid, R * dpr, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;
  g.fillStyle = color;
  g.beginPath();
  g.arc(mid, mid, r * dpr, 0, Math.PI * 2);
  g.fill();
  return c;
}

export class SpriteBank {
  private cache = new Map<string, HTMLCanvasElement>();
  constructor(private dpr: number) {}

  get(color: string, bucket: number): HTMLCanvasElement {
    const k = `${color}|${bucket}`;
    let s = this.cache.get(k);
    if (!s) {
      s = makeSprite(color, RADIUS_BUCKETS[bucket], this.dpr);
      this.cache.set(k, s);
    }
    return s;
  }

  /** Size in CSS px a sprite should be drawn at for a star of radius r. */
  static drawSize(r: number): number {
    return r * GLOW * 2;
  }
}
