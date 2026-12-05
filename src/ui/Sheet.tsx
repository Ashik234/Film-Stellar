import { useEffect, useRef, useState, type ReactNode } from 'react';

const SNAPS = [0.4, 0.9];

/** Open sheets, most recent last: Escape closes only the top one. */
const stack: { close: () => void }[] = [];
const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || (t instanceof HTMLElement && t.isContentEditable);
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || isTyping(e.target) || stack.length === 0) return;
    stack[stack.length - 1].close();
  });
}

/** Join the shared Escape stack while `open`: Escape calls `close` only when this is the topmost entry. */
export function useEscape(open: boolean, close: () => void): void {
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!open) return;
    const entry = { close: () => closeRef.current() };
    stack.push(entry);
    return () => {
      const k = stack.indexOf(entry);
      if (k >= 0) stack.splice(k, 1);
    };
  }, [open]);
}

export function useMediaQuery(q: string): boolean {
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [q]);
  return m;
}

interface Props {
  open: boolean;
  onClose: () => void;
  label: string;
  side?: 'left' | 'right';
  children: ReactNode;
}

/** Side panel at >=720px; draggable bottom sheet (snaps 40% / 90%) below. */
export function Sheet({ open, onClose, label, side = 'right', children }: Props) {
  const wide = useMediaQuery('(min-width: 720px)');
  const [snap, setSnap] = useState(SNAPS[0]);
  const [dragH, setDragH] = useState<number | null>(null);
  const start = useRef<{ y: number; h: number } | null>(null);

  useEffect(() => {
    if (open) setSnap(SNAPS[0]);
  }, [open]);

  useEscape(open, onClose);

  if (!open) return null;

  if (wide) {
    return (
      <aside className={`sheet sheet-${side}`} aria-label={label}>
        <div className="sheet-body">{children}</div>
      </aside>
    );
  }

  const vh = window.innerHeight;
  const onDown = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    start.current = { y: e.clientY, h: snap * vh };
  };
  const onMove = (e: React.PointerEvent) => {
    if (!start.current) return;
    setDragH(Math.max(60, Math.min(vh * 0.95, start.current.h + (start.current.y - e.clientY))));
  };
  const onUp = () => {
    if (!start.current) return;
    const h = (dragH ?? start.current.h) / vh;
    start.current = null;
    setDragH(null);
    if (h < 0.22) return onClose();
    setSnap(SNAPS.reduce((a, b) => (Math.abs(b - h) < Math.abs(a - h) ? b : a)));
  };

  return (
    <aside
      className="sheet sheet-bottom"
      aria-label={label}
      style={{ height: dragH ?? snap * vh, transition: dragH === null ? 'height .2s ease' : 'none' }}
    >
      <div
        className="sheet-handle"
        role="slider"
        aria-label="Resize panel"
        aria-valuenow={Math.round(snap * 100)}
        tabIndex={0}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') setSnap(SNAPS[1]);
          if (e.key === 'ArrowDown') setSnap(SNAPS[0]);
        }}
      >
        <span />
      </div>
      <div className="sheet-body">{children}</div>
    </aside>
  );
}
