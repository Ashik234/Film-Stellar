import type { Catalog } from '../data/types';
import { starLabel } from '../data/util';
import type { Camera } from './camera';
import { bucketFor, regionColor, SpriteBank, RADIUS_BUCKETS } from './sprites';
import { Sky } from './sky';
import type { Highlights, Rays } from '../store';
import type { Constellation } from '../constellations/modes';

export interface ConstellationLayer {
  c: Constellation;
  color: string;
  /** In genre mode: the genre whose region labels light up. */
  genre?: string;
}

const MEMBER_COLOR = '#ffe2a0';
const MEMBER_SCALE = 1.6;

export interface FrameState {
  t: number; // seconds
  hover: number;
  selected: number;
  twinkle: boolean;
}

export function starRadius(size: number, zoom: number): number {
  return (0.7 + 2.8 * size) * Math.min(Math.sqrt(zoom), 4);
}

const LABEL_FONT = '11px "Inter Tight", system-ui, sans-serif';
const REGION_FONT = '600 11px "Inter Tight", system-ui, sans-serif';

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private sprites: SpriteBank;
  private sky = new Sky();
  private colors: string[];
  private phase: Float32Array;
  private width = 1;
  private height = 1;
  private dpr = 1;
  visibility: Float32Array;
  private rays: Rays | null = null;
  private con: ConstellationLayer | null = null;
  private highlights: Highlights | null = null;
  private member = new Uint8Array(0);

  constructor(
    private canvas: HTMLCanvasElement,
    private cat: Catalog,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.sprites = new SpriteBank(1);
    this.colors = Array.from({ length: 256 }, (_, c) => regionColor(c));
    this.phase = new Float32Array(cat.count);
    for (let i = 0; i < cat.count; i++) this.phase[i] = ((cat.id[i] * 2654435761) % 6283) / 1000;
    this.visibility = new Float32Array(cat.count).fill(1);
  }

  resize(width: number, height: number, devicePixelRatio: number): void {
    this.dpr = Math.min(2, devicePixelRatio || 1);
    this.width = width;
    this.height = height;
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    this.sprites = new SpriteBank(this.dpr);
  }

  setLayer(name: 'rays', data: Rays | null): void;
  setLayer(name: 'constellation', data: ConstellationLayer | null): void;
  setLayer(name: 'highlights', data: Highlights | null): void;
  setLayer(name: 'rays' | 'constellation' | 'highlights', data: Rays | ConstellationLayer | Highlights | null): void {
    if (name === 'rays') this.rays = data as Rays | null;
    else if (name === 'highlights') this.highlights = data as Highlights | null;
    else {
      this.con = data as ConstellationLayer | null;
      this.member = new Uint8Array(this.cat.count);
      for (const i of this.con?.c.members ?? []) this.member[i] = 1;
    }
  }

  /** True while something needs drawing every frame (the dash crawl). */
  get animating(): boolean {
    return this.con !== null && this.con.c.edges.length > 0;
  }

  setVisibility(alpha: Float32Array): void {
    this.visibility = alpha;
  }

  frame(cam: Camera, fs: FrameState): void {
    const { ctx, width: w, height: h } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const s = cam.scale;
    this.sky.draw(ctx, w, h, fs.t, cam.cx * s, cam.cy * s, fs.twinkle);
    this.drawRegionLabels(cam);
    this.drawRays(cam);
    this.drawConstellationLines(cam, fs);
    this.drawStars(cam, fs);
    if (cam.zoom > 4) this.drawStarLabels(cam);
    this.drawConstellationLabels(cam);
    this.drawHighlights(cam);
    this.drawRing(cam, fs.selected, '#d9b56a', 6, 1.5);
    this.drawRing(cam, fs.hover, '#ffffff', 5, 1);
  }

  private drawRegionLabels(cam: Camera): void {
    const alpha = cam.zoom <= 3 ? 1 : Math.max(0, 1 - (cam.zoom - 3) / 3);
    const genre = this.con?.genre?.toLowerCase();
    if (alpha <= 0 && !genre) return;
    const { ctx } = this;
    ctx.font = REGION_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '1.5px';
    const faint = `rgba(200,205,225,${0.28 * alpha})`;
    for (const c of this.cat.clusters) {
      const lit = genre !== undefined && c.name.toLowerCase().includes(genre);
      if (!lit && alpha <= 0) continue;
      const [x, y] = cam.toScreen(c.x, c.y);
      ctx.fillStyle = lit ? this.con!.color : faint;
      ctx.fillText(c.name.toUpperCase(), x, y);
    }
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '0px';
  }

  private drawStars(cam: Camera, fs: FrameState): void {
    const { ctx, cat, width: w, height: h } = this;
    const s = cam.scale;
    const ox = w / 2 - cam.cx * s;
    const oy = h / 2 - cam.cy * s;
    const rScale = Math.min(Math.sqrt(cam.zoom), 4);
    const dots = cam.zoom < 1.5;
    const maxR = RADIUS_BUCKETS[RADIUS_BUCKETS.length - 1];
    const member = this.con ? this.member : null;
    for (let i = cat.count - 1; i >= 0; i--) {
      const vis = this.visibility[i];
      if (vis <= 0 || (member && member[i])) continue;
      const x = cat.x[i] * s + ox;
      const y = cat.y[i] * s + oy;
      const r = Math.min(maxR, (0.7 + 2.8 * cat.size[i]) * rScale);
      const half = r * 5;
      if (x < -half || y < -half || x > w + half || y > h + half) continue;
      const tw = fs.twinkle ? 0.82 + 0.18 * Math.sin(fs.t * 2 + this.phase[i]) : 0.92;
      ctx.globalAlpha = vis * tw;
      if (dots && r < 1.2) {
        ctx.fillStyle = this.colors[cat.cluster[i]];
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
        continue;
      }
      const sprite = this.sprites.get(this.colors[cat.cluster[i]], bucketFor(r));
      const d = SpriteBank.drawSize(r);
      ctx.drawImage(sprite, x - d / 2, y - d / 2, d, d);
    }
    if (this.con) {
      for (const i of this.con.c.members) {
        if (this.visibility[i] <= 0) continue;
        const x = cat.x[i] * s + ox;
        const y = cat.y[i] * s + oy;
        const r = Math.max(1.6, (0.7 + 2.8 * cat.size[i]) * rScale * MEMBER_SCALE);
        const d = SpriteBank.drawSize(r);
        if (x < -d || y < -d || x > w + d || y > h + d) continue;
        ctx.globalAlpha = Math.max(0.85, this.visibility[i]);
        ctx.drawImage(this.sprites.get(MEMBER_COLOR, bucketFor(Math.min(r, maxR))), x - d / 2, y - d / 2, d, d);
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawConstellationLines(cam: Camera, fs: FrameState): void {
    const con = this.con;
    if (!con || con.c.edges.length === 0) return;
    const { ctx, cat } = this;
    ctx.beginPath();
    for (const [a, b] of con.c.edges) {
      const [x0, y0] = cam.toScreen(cat.x[a], cat.y[a]);
      const [x1, y1] = cam.toScreen(cat.x[b], cat.y[b]);
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
    }
    ctx.save();
    ctx.strokeStyle = con.color;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.12;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1.3;
    ctx.shadowColor = con.color;
    ctx.shadowBlur = 10;
    ctx.setLineDash([5, 5]);
    ctx.lineDashOffset = fs.twinkle ? -fs.t * 18 : 0;
    ctx.stroke();
    ctx.restore();
  }

  private drawHighlights(cam: Camera): void {
    const h = this.highlights;
    if (!h) return;
    const { ctx, cat } = this;
    const [x0, y0] = cam.toScreen(h.cx, h.cy);
    ctx.save();
    ctx.strokeStyle = 'rgba(217,181,106,0.55)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([2, 6]);
    for (const i of h.to) {
      const [x1, y1] = cam.toScreen(cat.x[i], cat.y[i]);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.font = LABEL_FONT;
    for (const i of h.to) {
      const [x, y] = cam.toScreen(cat.x[i], cat.y[i]);
      const r = starRadius(cat.size[i], cam.zoom) + 7;
      ctx.strokeStyle = '#d9b56a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(240,235,220,0.95)';
      ctx.fillText(starLabel(cat, i), x + r + 4, y + 4);
    }
    ctx.fillStyle = 'rgba(217,181,106,0.8)';
    for (const p of h.from) {
      const [x, y] = cam.toScreen(cat.x[p], cat.y[p]);
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawConstellationLabels(cam: Camera): void {
    const con = this.con;
    if (!con) return;
    const { ctx, cat, width: w, height: h } = this;
    ctx.font = LABEL_FONT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(240,235,220,0.92)';
    for (const i of con.c.labels) {
      const [x, y] = cam.toScreen(cat.x[i], cat.y[i]);
      if (x < -20 || y < 0 || x > w || y > h + 10) continue;
      ctx.fillText(starLabel(cat, i), x + 8, y - 6);
    }
  }

  private drawRays(cam: Camera): void {
    const r = this.rays;
    if (!r || r.from < 0) return;
    const { ctx, cat } = this;
    const [x0, y0] = cam.toScreen(cat.x[r.from], cat.y[r.from]);
    ctx.lineWidth = 1;
    for (let k = 0; k < r.to.length; k++) {
      const j = r.to[k];
      const [x1, y1] = cam.toScreen(cat.x[j], cat.y[j]);
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, 'rgba(138,180,255,0.42)');
      g.addColorStop(1, 'rgba(138,180,255,0.06)');
      ctx.strokeStyle = g;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
  }

  private drawStarLabels(cam: Camera): void {
    const { ctx, cat, width: w, height: h } = this;
    const CW = 120;
    const CH = 18;
    const cols = Math.ceil(w / CW) + 1;
    const used = new Set<number>();
    ctx.font = LABEL_FONT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(233,230,223,0.62)';
    let placed = 0;
    for (let i = 0; i < cat.count && placed < 60; i++) {
      if (this.visibility[i] < 0.5 || (this.con && this.member[i])) continue;
      const [x, y] = cam.toScreen(cat.x[i], cat.y[i]);
      if (x < 0 || y < 12 || x > w - 40 || y > h) continue;
      const cell = Math.floor(y / CH) * cols + Math.floor(x / CW);
      if (used.has(cell) || used.has(cell + 1)) continue;
      used.add(cell);
      used.add(cell + 1);
      ctx.fillText(starLabel(cat, i), x + 8, y - 6);
      placed++;
    }
  }

  private drawRing(cam: Camera, i: number, color: string, pad: number, width: number): void {
    if (i < 0) return;
    const { ctx, cat } = this;
    const [x, y] = cam.toScreen(cat.x[i], cat.y[i]);
    const r = starRadius(cat.size[i], cam.zoom);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(x, y, r + pad, 0, Math.PI * 2);
    ctx.stroke();
  }

  /** World-space hit radius for hover/click. */
  hitRadius(cam: Camera): number {
    return Math.max(10, starRadius(0.5, cam.zoom) + 4) / cam.scale;
  }
}
