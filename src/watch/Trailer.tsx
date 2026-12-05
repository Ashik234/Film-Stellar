import { useEffect, useRef, useState } from 'react';
import { useEscape } from '../ui/Sheet';

/** "▶ Trailer": nothing loads from YouTube until clicked; closing (or Escape) unmounts the player. */
export function Trailer({ videoKey, title }: { videoKey: string; title: string }) {
  const [open, setOpen] = useState(false);
  useEscape(open, () => setOpen(false));
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open) closeRef.current?.focus();
  }, [open]);
  if (!open) {
    return (
      <button type="button" className="trailer-btn" onClick={() => setOpen(true)}>
        ▶ Trailer
      </button>
    );
  }
  return (
    <div className="trailer">
      <iframe
        src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoKey)}?autoplay=1&rel=0`}
        title={`${title} trailer`}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        referrerPolicy="strict-origin-when-cross-origin"
      />
      <button
        type="button"
        ref={closeRef}
        className="icon-btn trailer-close"
        aria-label="Close trailer"
        onClick={() => setOpen(false)}
      >
        ×
      </button>
    </div>
  );
}
