/** Decides whether a pointer sequence is a click: one pointer, released without moving >5px, not cancelled. */
export class Gesture {
  private start = new Map<number, { x: number; y: number }>();
  private clickable = false;

  down(id: number, x: number, y: number): void {
    this.start.set(id, { x, y });
    this.clickable = this.start.size === 1; // a second finger (pinch) ends any click
  }

  /** Returns true once the gesture has become a drag (or pinch). */
  move(id: number, x: number, y: number): boolean {
    const s = this.start.get(id);
    if (s && Math.hypot(x - s.x, y - s.y) > 5) this.clickable = false;
    return !this.clickable;
  }

  up(id: number): boolean {
    const had = this.start.delete(id);
    return had && this.clickable && this.start.size === 0;
  }

  cancel(id: number): void {
    this.start.delete(id);
    this.clickable = false;
  }
}
