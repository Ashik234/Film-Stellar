/** Faint twinkling background dust with slight parallax. */
export class Sky {
  private u: Float32Array;
  private v: Float32Array;
  private r: Float32Array;
  private a: Float32Array;

  constructor(count = 420, seed = 7) {
    let s = seed;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    this.u = new Float32Array(count);
    this.v = new Float32Array(count);
    this.r = new Float32Array(count);
    this.a = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      this.u[i] = rnd();
      this.v[i] = rnd();
      this.r[i] = rnd() * 1.1 + 0.2;
      this.a[i] = rnd() * 0.5 + 0.1;
    }
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, panX: number, panY: number, twinkle: boolean) {
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
    bg.addColorStop(0, '#11131f');
    bg.addColorStop(1, '#06070b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const n = Math.min(this.u.length, Math.round(260 * ((w * h) / (1200 * 800))) + 80);
    ctx.fillStyle = '#cfd6ff';
    for (let i = 0; i < n; i++) {
      const x = ((this.u[i] * w - panX * 0.04) % w + w) % w;
      const y = ((this.v[i] * h - panY * 0.04) % h + h) % h;
      const tw = twinkle ? 0.7 + 0.3 * Math.sin(t * 1.3 + this.u[i] * 40) : 0.85;
      ctx.globalAlpha = this.a[i] * tw;
      ctx.beginPath();
      ctx.arc(x, y, this.r[i], 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
