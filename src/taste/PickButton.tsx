import { useState } from 'react';
import { usePicks } from './picks';
import { MAX_PICKS } from './rank';

export function PickButton({ tmdbId }: { tmdbId: number }) {
  const inPicks = usePicks((s) => s.ids.includes(tmdbId));
  const [full, setFull] = useState(false);
  return (
    <div className="pick-btn-wrap">
      <button
        type="button"
        className={`pick-btn ${inPicks ? 'on' : ''}`}
        aria-pressed={inPicks}
        onClick={() => {
          const p = usePicks.getState();
          if (inPicks) p.remove(tmdbId);
          else setFull(!p.add(tmdbId));
        }}
      >
        {inPicks ? '♥ In your picks' : '♡ Add to picks'}
      </button>
      {full && <span className="muted pick-full">Up to {MAX_PICKS} picks — remove one first.</span>}
    </div>
  );
}
