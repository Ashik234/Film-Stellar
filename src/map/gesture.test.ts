import { describe, expect, it } from 'vitest';
import { Gesture } from './gesture';

describe('Gesture', () => {
  it('a tap is a click', () => {
    const g = new Gesture();
    g.down(1, 100, 100);
    expect(g.up(1)).toBe(true);
  });

  it('a drag is not a click', () => {
    const g = new Gesture();
    g.down(1, 100, 100);
    g.move(1, 112, 100);
    expect(g.up(1)).toBe(false);
  });

  it('a cancelled touch is never a click', () => {
    const g = new Gesture();
    g.down(1, 100, 100);
    g.cancel(1);
    expect(g.up(1)).toBe(false);
  });

  it('a pinch is not a click', () => {
    const g = new Gesture();
    g.down(1, 100, 100);
    g.down(2, 200, 200);
    expect(g.up(2)).toBe(false);
    expect(g.up(1)).toBe(false);
  });
});
