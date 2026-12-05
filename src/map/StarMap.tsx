import { useEffect, useRef, useState } from 'react';
import type { Catalog } from '../data/types';
import { useStore } from '../store';
import { Camera, type CameraState } from './camera';
import { Renderer } from './renderer';
import { SpatialGrid } from './spatialGrid';
import { Tooltip } from './Tooltip';
import { Gesture } from './gesture';
import { insetsFor } from './insets';
import { currentConstellation, genreColor, GOLD } from '../constellations/current';
import { visibility } from '../filters/predicate';
import { onlyMineSet, skyRings } from '../storage/mySky';
import { useWatchlist } from '../storage/watchlist';

function catalogBounds(cat: Catalog) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < cat.count; i++) {
    if (cat.x[i] < minX) minX = cat.x[i];
    if (cat.x[i] > maxX) maxX = cat.x[i];
    if (cat.y[i] < minY) minY = cat.y[i];
    if (cat.y[i] > maxY) maxY = cat.y[i];
  }
  return { minX, minY, maxX, maxY };
}

const TWEEN_MS = 600;
const easeOutCubic = (k: number) => 1 - Math.pow(1 - k, 3);

interface Tween {
  from: CameraState;
  to: CameraState;
  start: number;
}

export function StarMap({ cat, onStarClick }: { cat: Catalog; onStarClick: (i: number) => void }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const clickRef = useRef(onStarClick);
  clickRef.current = onStarClick;
  const [hover, setHoverLocal] = useState(-1);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const wrap = wrapRef.current!;
    const cam = new Camera();
    const renderer = new Renderer(canvas, cat);
    const grid = new SpatialGrid(cat.x, cat.y, 8);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let dirty = true;
    let tween: Tween | null = null;
    let raf = 0;
    let lastDraw = 0;
    let velocity = { x: 0, y: 0 };
    const pointers = new Map<number, { x: number; y: number }>();
    const t0 = performance.now();

    const resize = () => {
      const r = wrap.getBoundingClientRect();
      cam.resize(r.width, r.height);
      renderer.resize(r.width, r.height, window.devicePixelRatio);
      dirty = true;
    };
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    resize();
    // Start framed on the actual star field (UMAP's bounding box rarely fills the world square).
    Object.assign(cam, cam.fit(catalogBounds(cat), 48));
    if (import.meta.env.DEV) (window as unknown as { __fsCam: Camera }).__fsCam = cam;

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (tween) {
        const k = reduced.matches ? 1 : Math.min(1, (now - tween.start) / TWEEN_MS);
        const e = easeOutCubic(k);
        cam.cx = tween.from.cx + (tween.to.cx - tween.from.cx) * e;
        cam.cy = tween.from.cy + (tween.to.cy - tween.from.cy) * e;
        const lz = Math.log(tween.from.zoom);
        cam.zoom = Math.exp(lz + (Math.log(tween.to.zoom) - lz) * e);
        if (k >= 1) tween = null;
        dirty = true;
      } else if (pointers.size === 0 && Math.abs(velocity.x) + Math.abs(velocity.y) > 0.05) {
        cam.panBy(velocity.x, velocity.y);
        velocity = { x: velocity.x * 0.92, y: velocity.y * 0.92 };
        dirty = true;
      }
      const twinkle = !reduced.matches;
      const due = twinkle && (renderer.animating || now - lastDraw > 50); // dash crawl at 60fps, idle twinkle ~20fps
      if (!dirty && !due) return;
      dirty = false;
      lastDraw = now;
      const st = useStore.getState();
      renderer.frame(cam, { t: (now - t0) / 1000, hover: st.hover, selected: st.selected, twinkle });
    };
    raf = requestAnimationFrame(loop);

    const applyConstellation = () => {
      const st = useStore.getState();
      const c = currentConstellation(cat, st.people, st.mode, st.selection);
      if (c) {
        const genre = st.mode === 'genre' ? st.selection! : undefined;
        renderer.setLayer('constellation', { c, color: genre ? genreColor(cat, genre) : GOLD, genre });
      } else {
        renderer.setLayer('constellation', null);
      }
      const mine = st.onlyMine ? onlyMineSet(cat, useWatchlist.getState().items) : null;
      renderer.setVisibility(visibility(cat, st.filters, c, mine));
      dirty = true;
    };
    applyConstellation();

    const applyMine = () => {
      renderer.setLayer('mine', skyRings(cat, useWatchlist.getState().items));
      dirty = true;
    };
    applyMine();
    const unsubWatch = useWatchlist.subscribe((s, prev) => {
      if (s.items === prev.items) return;
      applyMine();
      if (!useStore.getState().onlyMine) return;
      // The list emptied out under the toggle: switch it off rather than leave a stuck-on control.
      if (!onlyMineSet(cat, s.items)) useStore.getState().setOnlyMine(false);
      else applyConstellation();
    });

    const unsub = useStore.subscribe((s, prev) => {
      if (
        s.mode !== prev.mode ||
        s.selection !== prev.selection ||
        s.people !== prev.people ||
        s.filters !== prev.filters ||
        s.onlyMine !== prev.onlyMine
      )
        applyConstellation();
      if (s.hover !== prev.hover || s.selected !== prev.selected) dirty = true;
      if (s.highlights !== prev.highlights) {
        renderer.setLayer('highlights', s.highlights);
        dirty = true;
      }
      if (s.journey !== prev.journey) {
        renderer.setLayer('journey', s.journey);
        dirty = true;
      }
      if (s.franchise !== prev.franchise) {
        renderer.setLayer('franchise', s.franchise);
        dirty = true;
      }
      if (s.rays !== prev.rays) {
        renderer.setLayer('rays', s.rays);
        dirty = true;
      }
      const req = s.cameraRequest;
      if (!req || req === prev.cameraRequest) return;
      const insets = insetsFor({
        wide: window.matchMedia('(min-width: 720px)').matches,
        conOpen: s.conOpen || !!s.journey,
        filmOpen: s.selected >= 0,
        vh: window.innerHeight,
      });
      const to = req.kind === 'point' ? cam.pointAt(req.cx, req.cy, req.zoom, insets) : cam.fit(req.bounds, 100, insets);
      velocity = { x: 0, y: 0 };
      tween = { from: { cx: cam.cx, cy: cam.cy, zoom: cam.zoom }, to, start: performance.now() };
    });

    // ---- input
    const gesture = new Gesture();
    let pinchDist = 0;
    let lastMove = { t: 0 };

    const local = (e: PointerEvent | WheelEvent) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const hitTest = (x: number, y: number) => {
      const [wx, wy] = cam.toWorld(x, y);
      const vis = renderer.visibility;
      return grid.nearest(wx, wy, renderer.hitRadius(cam), (i) => vis[i] >= 0.15);
    };
    const setHover = (i: number, x: number, y: number) => {
      if (useStore.getState().hover !== i) {
        useStore.getState().setHover(i);
        setHoverLocal(i);
      }
      const tip = tipRef.current;
      if (tip && i >= 0) {
        const tx = Math.max(8, Math.min(x + 14, cam.width - 250));
        const ty = y + 14 > cam.height - 90 ? y - 84 : y + 14;
        tip.style.transform = `translate(${tx}px, ${ty}px)`;
      }
      canvas.style.cursor = i >= 0 ? 'pointer' : pointers.size ? 'grabbing' : 'grab';
    };

    const onDown = (e: PointerEvent) => {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* pointer already gone (synthetic or cancelled) */
      }
      const p = local(e);
      pointers.set(e.pointerId, p);
      velocity = { x: 0, y: 0 };
      tween = null;
      gesture.down(e.pointerId, p.x, p.y);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      }
      lastMove = { t: performance.now() };
    };
    const onMove = (e: PointerEvent) => {
      const p = local(e);
      const prev = pointers.get(e.pointerId);
      if (!prev) {
        if (e.pointerType === 'mouse') setHover(hitTest(p.x, p.y), p.x, p.y);
        return;
      }
      pointers.set(e.pointerId, p);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinchDist > 0) cam.zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d / pinchDist);
        pinchDist = d;
        dirty = true;
        return;
      }
      const dx = p.x - prev.x;
      const dy = p.y - prev.y;
      if (gesture.move(e.pointerId, p.x, p.y)) {
        cam.panBy(dx, dy);
        const now = performance.now();
        const dt = Math.max(1, now - lastMove.t);
        velocity = { x: (dx / dt) * 16, y: (dy / dt) * 16 };
        lastMove = { t: now };
        dirty = true;
        if (useStore.getState().hover !== -1) setHover(-1, p.x, p.y);
      }
    };
    const onUp = (e: PointerEvent) => {
      const p = local(e);
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinchDist = 0;
      if (gesture.up(e.pointerId)) clickRef.current(hitTest(p.x, p.y));
      if (performance.now() - lastMove.t > 80) velocity = { x: 0, y: 0 };
    };
    const onCancel = (e: PointerEvent) => {
      // The browser took the gesture (scroll, system UI): never treat it as a click.
      gesture.cancel(e.pointerId);
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinchDist = 0;
      velocity = { x: 0, y: 0 };
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = local(e);
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      cam.zoomAt(p.x, p.y, Math.exp(-delta * 0.0015));
      tween = null;
      dirty = true;
      setHover(hitTest(p.x, p.y), p.x, p.y);
    };
    const onLeave = () => setHover(-1, 0, 0);

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onCancel);
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      unsub();
      unsubWatch();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onCancel);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('wheel', onWheel);
    };
  }, [cat]);

  return (
    <div ref={wrapRef} className="sky">
      <canvas ref={canvasRef} className="sky-canvas" aria-label="Star map of films" />
      <Tooltip ref={tipRef} cat={cat} index={hover} />
    </div>
  );
}
