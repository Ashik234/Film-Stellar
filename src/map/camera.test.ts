import { describe, expect, it } from 'vitest';
import { Camera } from './camera';

const cam = () => {
  const c = new Camera();
  c.resize(800, 600);
  return c;
};

describe('Camera', () => {
  it('toWorld(toScreen(p)) ≈ p', () => {
    const c = cam();
    c.cx = 300;
    c.cy = 700;
    c.zoom = 3.7;
    const [sx, sy] = c.toScreen(123.4, 567.8);
    const [wx, wy] = c.toWorld(sx, sy);
    expect(wx).toBeCloseTo(123.4, 4);
    expect(wy).toBeCloseTo(567.8, 4);
  });

  it('starts centred on the world showing all of it', () => {
    const c = cam();
    const [x0, y0] = c.toScreen(0, 0);
    const [x1, y1] = c.toScreen(1000, 1000);
    expect(x0).toBeGreaterThanOrEqual(0);
    expect(y0).toBeGreaterThanOrEqual(0);
    expect(x1).toBeLessThanOrEqual(800);
    expect(y1).toBeLessThanOrEqual(600);
  });

  it('zoomAt keeps the world point under the cursor fixed', () => {
    const c = cam();
    const before = c.toWorld(610, 140);
    c.zoomAt(610, 140, 2.5);
    const after = c.toWorld(610, 140);
    expect(after[0]).toBeCloseTo(before[0], 4);
    expect(after[1]).toBeCloseTo(before[1], 4);
    expect(c.zoom).toBeCloseTo(2.5, 6);
  });

  it('clamps zoom to [0.5, 40]', () => {
    const c = cam();
    c.zoomAt(400, 300, 1000);
    expect(c.zoom).toBe(40);
    c.zoomAt(400, 300, 0.00001);
    expect(c.zoom).toBe(0.5);
  });

  it('panBy moves the view by pixels', () => {
    const c = cam();
    const [wx] = c.toWorld(400, 300);
    c.panBy(100, 0);
    const [wx2] = c.toWorld(500, 300);
    expect(wx2).toBeCloseTo(wx, 4);
  });

  it('fit contains all bounds within padding', () => {
    const c = cam();
    const b = { minX: 200, minY: 400, maxX: 260, maxY: 430 };
    const t = c.fit(b, 40);
    const probe = new Camera();
    probe.resize(800, 600);
    Object.assign(probe, t);
    const [ax, ay] = probe.toScreen(b.minX, b.minY);
    const [bx, by] = probe.toScreen(b.maxX, b.maxY);
    expect(ax).toBeGreaterThanOrEqual(39.9);
    expect(ay).toBeGreaterThanOrEqual(39.9);
    expect(bx).toBeLessThanOrEqual(760.1);
    expect(by).toBeLessThanOrEqual(560.1);
    expect(c.zoom).toBe(1); // fit does not mutate
  });

  it('fit of a single point caps zoom', () => {
    const t = cam().fit({ minX: 5, minY: 5, maxX: 5, maxY: 5 }, 40);
    expect(t.zoom).toBeLessThanOrEqual(40);
    expect(t.cx).toBe(5);
  });

  it('fit with insets centres the bounds in the uncovered area', () => {
    const c = cam();
    const b = { minX: 400, minY: 400, maxX: 420, maxY: 420 };
    const t = c.fit(b, 40, { left: 300, right: 0, top: 0, bottom: 0 });
    const probe = new Camera();
    probe.resize(800, 600);
    Object.assign(probe, t);
    const [mx] = probe.toScreen(410, 410);
    expect(mx).toBeCloseTo(300 + 500 / 2, 3);
    const [ax] = probe.toScreen(b.minX, b.minY);
    expect(ax).toBeGreaterThanOrEqual(339.9);
  });

  it('pointAt offsets the centre for insets', () => {
    const c = cam();
    const t = c.pointAt(500, 500, 4, { left: 0, right: 400, top: 0, bottom: 0 });
    const probe = new Camera();
    probe.resize(800, 600);
    Object.assign(probe, t);
    expect(probe.toScreen(500, 500)[0]).toBeCloseTo(200, 3);
  });
});
