import { useEffect, useRef, useState, type ReactNode } from 'react';

const SNAPS = [0.4, 0.9];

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

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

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
