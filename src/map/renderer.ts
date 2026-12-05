import type { Constellation } from '../constellations/modes';
import type { Catalog } from '../data/types';
import { starLabel } from '../data/util';
import type { SkyRings } from '../storage/mySky';
import type { Highlights, JourneyState, Rays } from '../store';
import type { Camera } from './camera';
import { Sky } from './sky';
import { bucketFor, drawSize, RADIUS_BUCKETS, regionColor, SpriteAtlas } from './sprites';
import { pickTwinklers, twinklePhase } from './twinkle';

export interface ConstellationLayer {
  c: Constellation;
  color: string;
  /** In genre mode: the genre whose region labels light up. */
  genre?: string;
}

export interface FrameState {
  t: number; // seconds
  hover: number;
  selected: number;
  twinkle: boolean;
}

export function starRadius(size: number, zoom: number): number {
  return (0.7 + 2.8 * size) * Math.min(Math.sqrt(zoom), 4);
}

const MEMBER_COLOR = '#ffe2a0';
const MEMBER_SCALE = 1.6;
const LABEL_FONT = '11px "Inter Tight", system-ui, sans-serif';
const REGION_FONT = '600 11px "Inter Tight", system-ui, sans-serif';
const MAX_R = RADIUS_BUCKETS[RADIUS_BUCKETS.length - 1];

/**
 * The ~13k film stars are rendered into an offscreen layer (viewport + margin) and blitted each frame.
 * Panning is a translate; zooming scales the cached layer and re-renders at most every
 * LAYER_REFRESH_MS, and once more when the zoom settles. Constellation members, lines, labels and
 * rings stay live, and so do ~300 of the brightest stars (spread across regions), which twinkle.
 */
const LAYER_REFRESH_MS = 100;
const ZOOM_SETTLE_MS = 120;

interface LayerCam {
  cx: number;
  cy: number;
  zoom: number;
  scale: number;
  margin: number;
  t: number;
}

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private atlas: SpriteAtlas | null = null;
  private memberRow = 0;
  private sky = new Sky();
  private colors: string[];
  private width = 1;
  private height = 1;
  private dpr = 1;
  visibility: Float32Array;
  /** Non-member stars grouped by visibility (dimmest first), each in reverse index order. */
  private passes: { vis: number; idx: Int32Array }[] = [];
  private rays: Rays | null = null;
  private con: ConstellationLayer | null = null;
  private highlights: Highlights | null = null;
  private mine: SkyRings | null = null;
  private franchise: number[] | null = null;
  private journey: JourneyState | null = null;
  /** Journey stops carry their own labels: the ambient star labels skip them. */
  private journeyStop = new Set<number>();
  private member = new Uint8Array(0);
  /** Brightest stars per region: drawn live with their own twinkle phase, kept out of the cache. */
  private twinkler: Uint8Array;
  private twinklerIdx: Int32Array;
  private phase: Float32Array;
  private layer = document.createElement('canvas');
  private layerCtx = this.layer.getContext('2d')!;
  private layerCam: LayerCam | null = null;
  private layerDirty = true;
  private lastZoom = 0;
  private lastZoomChange = 0;
  /** Cluster indices, largest first: big regions win label collisions. */
  private clusterOrder: number[];

  constructor(
    private canvas: HTMLCanvasElement,
    private cat: Catalog,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.colors = cat.clusters.map((_, c) => regionColor(c));
    if (this.colors.length === 0) this.colors.push(regionColor(0));
    this.memberRow = this.colors.length;
    this.visibility = new Float32Array(cat.count).fill(1);
    this.twinkler = pickTwinklers(cat, 300);
    const tw: number[] = [];
    for (let i = cat.count - 1; i >= 0; i--) if (this.twinkler[i]) tw.push(i);
    this.twinklerIdx = Int32Array.from(tw);
    this.phase = new Float32Array(cat.count);
    for (const i of tw) this.phase[i] = twinklePhase(cat.id[i]);
    const counts = new Array(cat.clusters.length).fill(0);
    for (let i = 0; i < cat.count; i++) counts[cat.cluster[i]]++;
    this.clusterOrder = counts.map((_, c) => c).sort((a, b) => counts[b] - counts[a]);
    this.buildPasses();
  }

  resize(width: number, height: number, devicePixelRatio: number): void {
    this.dpr = Math.min(2, devicePixelRatio || 1);
    this.width = width;
    this.height = height;
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    this.atlas = new SpriteAtlas([...this.colors, MEMBER_COLOR], this.dpr);
    this.layerDirty = true;
  }

  setLayer(name: 'rays', data: Rays | null): void;
  setLayer(name: 'constellation', data: ConstellationLayer | null): void;
  setLayer(name: 'highlights', data: Highlights | null): void;
  setLayer(name: 'mine', data: SkyRings | null): void;
  setLayer(name: 'franchise', data: number[] | null): void;
  setLayer(name: 'journey', data: JourneyState | null): void;
  setLayer(
    name: 'rays' | 'constellation' | 'highlights' | 'mine' | 'franchise' | 'journey',
    data: Rays | ConstellationLayer | Highlights | SkyRings | number[] | JourneyState | null,
  ): void {
    if (name === 'rays') this.rays = data as Rays | null;
    else if (name === 'journey') {
      this.journey = data as JourneyState | null;
      this.journeyStop = new Set(this.journey?.path ?? []);
    }
    else if (name === 'franchise') this.franchise = data as number[] | null;
    else if (name === 'mine') this.mine = data as SkyRings | null;
    else if (name === 'highlights') this.highlights = data as Highlights | null;
    else {
      this.con = data as ConstellationLayer | null;
      this.member = new Uint8Array(this.cat.count);
      for (const i of this.con?.c.members ?? []) this.member[i] = 1;
      this.buildPasses();
    }
  }

  /** True while something needs drawing every frame (the dash crawl). */
  get animating(): boolean {
    return this.con !== null && this.con.c.edges.length > 0;
  }

  setVisibility(alpha: Float32Array): void {
    this.visibility = alpha;
    this.buildPasses();
  }

  private buildPasses(): void {
    const byVis = new Map<number, number[]>();
    for (let i = this.cat.count - 1; i >= 0; i--) {
      const vis = this.visibility[i];
      if (vis <= 0 || this.member[i] || this.twinkler[i]) continue;
      let list = byVis.get(vis);
      if (!list) byVis.set(vis, (list = []));
      list.push(i);
    }
    this.passes = [...byVis.entries()].sort((a, b) => a[0] - b[0]).map(([vis, idx]) => ({ vis, idx: Int32Array.from(idx) }));
    this.layerDirty = true;
  }

  frame(cam: Camera, fs: FrameState): void {
    const { ctx, width: w, height: h } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const s = cam.scale;
    this.sky.draw(ctx, w, h, fs.t, cam.cx * s, cam.cy * s, fs.twinkle);
    this.drawRays(cam);
    this.drawConstellationLines(cam, fs);
    this.blitStarLayer(cam);
    this.drawTwinklers(cam, fs);
    // Above the star field (under it, bright neighbours and the kindred rays swallow it), below members/labels.
    this.drawFranchise(cam);
    this.drawMembers(cam);
    this.drawRegionLabels(cam); // above the stars so dense regions don't swallow them
    if (cam.zoom > 4) this.drawStarLabels(cam);
    this.drawConstellationLabels(cam);
    this.drawHighlights(cam);
    this.drawJourney(cam);
    this.drawMine(cam);
    this.drawRing(cam, fs.selected, '#d9b56a', 6, 1.5);
    this.drawRing(cam, fs.hover, '#ffffff', 5, 1);
  }

  // ---------------------------------------------------------------- star layer

  private blitStarLayer(cam: Camera): void {
    const now = performance.now();
    if (cam.zoom !== this.lastZoom) {
      this.lastZoom = cam.zoom;
      this.lastZoomChange = now;
    }
    const L = this.layerCam;
    let needs = this.layerDirty || !L;
    if (L && !needs) {
      const k = cam.scale / L.scale;
      const [sx, sy] = this.layerOrigin(cam, L);
      const covered =
        sx <= 0 && sy <= 0 && sx + (this.width + 2 * L.margin) * k >= this.width && sy + (this.height + 2 * L.margin) * k >= this.height;
      if (cam.zoom === L.zoom) needs = !covered;
      else needs = now - this.lastZoomChange > ZOOM_SETTLE_MS || now - L.t > LAYER_REFRESH_MS;
    }
    if (needs) this.renderLayer(cam, now);
    const C = this.layerCam!;
    const k = cam.scale / C.scale;
    const [sx, sy] = this.layerOrigin(cam, C);
    this.ctx.drawImage(this.layer, sx, sy, (this.width + 2 * C.margin) * k, (this.height + 2 * C.margin) * k);
  }

  /** Screen position (CSS px) of the layer's top-left corner under the current camera. */
  private layerOrigin(cam: Camera, L: LayerCam): [number, number] {
    const wx = L.cx + (-L.margin - this.width / 2) / L.scale;
    const wy = L.cy + (-L.margin - this.height / 2) / L.scale;
    return cam.toScreen(wx, wy);
  }

  private renderLayer(cam: Camera, now: number): void {
    const { cat, width: w, height: h, dpr } = this;
    const atlas = this.atlas;
    if (!atlas) return;
    const margin = Math.min(256, Math.round(Math.max(w, h) * 0.25));
    const LW = w + 2 * margin;
    const LH = h + 2 * margin;
    if (this.layer.width !== Math.round(LW * dpr) || this.layer.height !== Math.round(LH * dpr)) {
      this.layer.width = Math.round(LW * dpr);
      this.layer.height = Math.round(LH * dpr);
    }
    const g = this.layerCtx;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, LW, LH);
    const s = cam.scale;
    const ox = LW / 2 - cam.cx * s;
    const oy = LH / 2 - cam.cy * s;
    const rScale = Math.min(Math.sqrt(cam.zoom), 4);
    const dots = cam.zoom < 1.5;
    for (const pass of this.passes) {
      g.globalAlpha = pass.vis * 0.92;
      const idx = pass.idx;
      for (let k = 0; k < idx.length; k++) {
        const i = idx[k];
        const x = cat.x[i] * s + ox;
        const y = cat.y[i] * s + oy;
        const r = Math.min(MAX_R, (0.7 + 2.8 * cat.size[i]) * rScale);
        const half = r * 5;
        if (x < -half || y < -half || x > LW + half || y > LH + half) continue;
        if (dots && r < 1.2) {
          g.fillStyle = this.colors[cat.cluster[i]] ?? this.colors[0];
          g.fillRect(x - r, y - r, r * 2, r * 2);
        } else {
          atlas.draw(g, cat.cluster[i] < this.memberRow ? cat.cluster[i] : 0, bucketFor(r), x, y, drawSize(r));
        }
      }
    }
    g.globalAlpha = 1;
    this.layerCam = { cx: cam.cx, cy: cam.cy, zoom: cam.zoom, scale: s, margin, t: now };
    this.layerDirty = false;
  }

  private drawTwinklers(cam: Camera, fs: FrameState): void {
    const atlas = this.atlas;
    if (!atlas) return;
    const { ctx, cat, width: w, height: h } = this;
    const s = cam.scale;
    const ox = w / 2 - cam.cx * s;
    const oy = h / 2 - cam.cy * s;
    const rScale = Math.min(Math.sqrt(cam.zoom), 4);
    const idx = this.twinklerIdx;
    for (let k = 0; k < idx.length; k++) {
      const i = idx[k];
      const vis = this.visibility[i];
      if (vis <= 0 || this.member[i]) continue;
      const x = cat.x[i] * s + ox;
      const y = cat.y[i] * s + oy;
      const r = Math.min(MAX_R, (0.7 + 2.8 * cat.size[i]) * rScale);
      const d = drawSize(r);
      if (x < -d || y < -d || x > w + d || y > h + d) continue;
      const tw = fs.twinkle ? 0.72 + 0.28 * Math.sin(fs.t * 1.6 + this.phase[i]) : 0.92;
      ctx.globalAlpha = vis * tw;
      atlas.draw(ctx, cat.cluster[i] < this.memberRow ? cat.cluster[i] : 0, bucketFor(r), x, y, d);
    }
    ctx.globalAlpha = 1;
  }

  private drawMembers(cam: Camera): void {
    const con = this.con;
    const atlas = this.atlas;
    if (!con || !atlas) return;
    const { ctx, cat, width: w, height: h } = this;
    const s = cam.scale;
    const ox = w / 2 - cam.cx * s;
    const oy = h / 2 - cam.cy * s;
    const rScale = Math.min(Math.sqrt(cam.zoom), 4);
    for (const i of con.c.members) {
      if (this.visibility[i] <= 0) continue;
      const x = cat.x[i] * s + ox;
      const y = cat.y[i] * s + oy;
      const r = Math.max(1.6, (0.7 + 2.8 * cat.size[i]) * rScale * MEMBER_SCALE);
      const d = drawSize(r);
      if (x < -d || y < -d || x > w + d || y > h + d) continue;
      ctx.globalAlpha = Math.max(0.85, this.visibility[i]);
      atlas.draw(ctx, this.memberRow, bucketFor(Math.min(r, MAX_R)), x, y, d);
    }
    ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- overlays

  private drawRegionLabels(cam: Camera): void {
    const alpha = cam.zoom <= 3 ? 1 : Math.max(0, 1 - (cam.zoom - 3) / 3);
    const genre = this.con?.genre?.toLowerCase();
    if (alpha <= 0 && !genre) return;
    const { ctx } = this;
    ctx.font = REGION_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '1.5px';
    // Quieter while a constellation is dimming the sky, so the active stars lead.
    const base = this.con ? 0.3 : 0.6;
    const faint = `rgba(214,218,235,${base * alpha})`;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    const clusters = this.cat.clusters;
    const isLit = (k: number) => genre !== undefined && clusters[k].name.toLowerCase().includes(genre);
    // Lit (genre) labels first, then by region size; skip any label that would overlap one already placed.
    const order = [...this.clusterOrder].sort((a, b) => Number(isLit(b)) - Number(isLit(a)));
    const placed: [number, number, number, number][] = [];
    for (const k of order) {
      const c = clusters[k];
      const lit = isLit(k);
      if (!lit && alpha <= 0) continue;
      const [x, y] = cam.toScreen(c.x, c.y);
      const text = c.name.toUpperCase();
      const hw = ctx.measureText(text).width / 2 + 6;
      const box: [number, number, number, number] = [x - hw, y - 9, x + hw, y + 9];
      if (placed.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
      placed.push(box);
      ctx.strokeStyle = `rgba(6,8,16,${0.75 * (lit ? 1 : alpha)})`;
      ctx.strokeText(text, x, y);
      ctx.fillStyle = lit ? this.con!.color : faint;
      ctx.fillText(text, x, y);
    }
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '0px';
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
      if (this.visibility[i] < 0.5 || (this.con && this.member[i]) || this.journeyStop.has(i)) continue;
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

  /** The open film's collection joined in release order: a thin silver line with small joints. */
  private drawFranchise(cam: Camera): void {
    const f = this.franchise;
    if (!f || f.length < 2) return;
    const { ctx, cat } = this;
    ctx.save();
    ctx.strokeStyle = 'rgba(214, 222, 236, 0.72)';
    ctx.lineWidth = 1.3;
    ctx.shadowColor = 'rgba(214, 222, 236, 0.6)';
    ctx.shadowBlur = 4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    f.forEach((i, k) => {
      const [x, y] = cam.toScreen(cat.x[i], cat.y[i]);
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(225, 231, 242, 0.8)';
    ctx.lineWidth = 1;
    for (const i of f) {
      const [x, y] = cam.toScreen(cat.x[i], cat.y[i]);
      ctx.beginPath();
      ctx.arc(x, y, starRadius(cat.size[i], cam.zoom) + 2.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** A journey: glowing coral path with numbered, labelled stops. */
  private drawJourney(cam: Camera): void {
    const j = this.journey;
    if (!j || j.path.length < 2) return;
    const { ctx, cat } = this;
    const pts = j.path.map((i) => cam.toScreen(cat.x[i], cat.y[i]));
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const passes: [number, number][] = [
      [7, 0.16],
      [1.8, 0.95],
    ];
    for (const [w, a] of passes) {
      ctx.strokeStyle = `rgba(255, 158, 122, ${a})`;
      ctx.lineWidth = w;
      ctx.beginPath();
      pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
    ctx.textBaseline = 'middle';
    pts.forEach(([x, y], k) => {
      ctx.fillStyle = 'rgba(10, 12, 20, 0.92)';
      ctx.strokeStyle = 'rgba(255, 158, 122, 0.95)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(x, y, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = '600 10px "Inter Tight", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd9c9';
      ctx.fillText(String(k + 1), x, y + 0.5);
      ctx.font = LABEL_FONT;
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255, 228, 216, 0.92)';
      ctx.fillText(starLabel(cat, j.path[k]), x + 13, y);
    });
    ctx.restore();
  }

  /** Watchlist rings: live overlay, so the cached star layer never changes with the watchlist. */
  private drawMine(cam: Camera): void {
    const m = this.mine;
    if (!m || m.idx.length === 0) return;
    const { ctx, cat, width: w, height: h } = this;
    ctx.lineWidth = 1.2;
    for (let k = 0; k < m.idx.length; k++) {
      const i = m.idx[k];
      const vis = this.visibility[i];
      if (vis <= 0) continue;
      const [x, y] = cam.toScreen(cat.x[i], cat.y[i]);
      const r = starRadius(cat.size[i], cam.zoom) + 3;
      if (x < -r || y < -r || x > w + r || y > h + r) continue;
      ctx.globalAlpha = vis >= 0.5 ? 0.9 : 0.35;
      ctx.strokeStyle = m.color[k];
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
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
