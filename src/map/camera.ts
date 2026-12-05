export const WORLD = 1000;
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 40;

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface Insets {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export const NO_INSETS: Insets = { left: 0, right: 0, top: 0, bottom: 0 };

export interface CameraState {
  cx: number;
  cy: number;
  zoom: number;
}

const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

/** World is a 0..1000 square. zoom = 1 fits the whole world in the viewport. */
export class Camera implements CameraState {
  cx = WORLD / 2;
  cy = WORLD / 2;
  zoom = 1;
  width = 1;
  height = 1;

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
  }

  /** Pixels per world unit at zoom 1. */
  get baseScale(): number {
    return (Math.min(this.width, this.height) * 0.92) / WORLD;
  }

  get scale(): number {
    return this.baseScale * this.zoom;
  }

  toScreen(wx: number, wy: number): [number, number] {
    const s = this.scale;
    return [(wx - this.cx) * s + this.width / 2, (wy - this.cy) * s + this.height / 2];
  }

  toWorld(sx: number, sy: number): [number, number] {
    const s = this.scale;
    return [(sx - this.width / 2) / s + this.cx, (sy - this.height / 2) / s + this.cy];
  }

  panBy(dxPx: number, dyPx: number): void {
    const s = this.scale;
    this.cx -= dxPx / s;
    this.cy -= dyPx / s;
    this.clamp();
  }

  zoomAt(sx: number, sy: number, factor: number): void {
    const [wx, wy] = this.toWorld(sx, sy);
    this.zoom = clampZoom(this.zoom * factor);
    const s = this.scale;
    this.cx = wx - (sx - this.width / 2) / s;
    this.cy = wy - (sy - this.height / 2) / s;
    this.clamp();
  }

  /** Camera that frames bounds inside the part of the viewport not covered by panels (insets). */
  fit(b: Bounds, padPx: number, inset: Insets = NO_INSETS): CameraState {
    const bw = Math.max(b.maxX - b.minX, 1e-6);
    const bh = Math.max(b.maxY - b.minY, 1e-6);
    const avW = Math.max(1, this.width - inset.left - inset.right - 2 * padPx);
    const avH = Math.max(1, this.height - inset.top - inset.bottom - 2 * padPx);
    const zoom = clampZoom(Math.min(avW / bw, avH / bh) / this.baseScale);
    return this.pointAt((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, zoom, inset);
  }

  /** Camera that puts world (wx, wy) at the centre of the uncovered area at the given zoom. */
  pointAt(wx: number, wy: number, zoom: number, inset: Insets = NO_INSETS): CameraState {
    const z = clampZoom(zoom);
    const s = this.baseScale * z;
    return { cx: wx - (inset.left - inset.right) / 2 / s, cy: wy - (inset.top - inset.bottom) / 2 / s, zoom: z };
  }

  /** Keep the view centre within the world (plus a margin) so the sky can't be lost. */
  clamp(): void {
    const m = WORLD * 0.15;
    this.cx = Math.min(WORLD + m, Math.max(-m, this.cx));
    this.cy = Math.min(WORLD + m, Math.max(-m, this.cy));
  }
}
