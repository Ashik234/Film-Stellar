import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { useEscape } from '../ui/Sheet';
import { dismissTour, shouldShowTour, STEPS } from './tourState';

const CARD_W = 300;
const GAP = 12;

/** Three-step first-visit tour pointing at the real controls. */
export function Tour({ initialHash }: { initialHash: string }) {
  const [open, setOpen] = useState(() => shouldShowTour(initialHash));
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const s = STEPS[step];

  const finish = () => {
    dismissTour();
    setOpen(false);
  };
  useEscape(open, finish);

  // Opening a film means the visitor is exploring on their own: the tour steps aside for good.
  const selected = useStore((st) => st.selected);
  const startSelected = useRef(selected);
  useEffect(() => {
    if (open && selected >= 0 && selected !== startSelected.current) finish();
  }, [open, selected]);

  useLayoutEffect(() => {
    if (!open) return;
    const update = () => setRect(document.querySelector(s.target)?.getBoundingClientRect() ?? null);
    update();
    document.fonts?.ready.then(update, () => {}); // toolbar width settles once the UI font loads
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [open, s.target]);

  useEffect(() => {
    if (open) nextRef.current?.focus({ preventScroll: true });
  }, [open, step]);

  if (!open) return null;

  const last = step === STEPS.length - 1;
  const vw = typeof window === 'undefined' ? 1024 : window.innerWidth;
  const vh = typeof window === 'undefined' ? 768 : window.innerHeight;
  const w = Math.min(CARD_W, vw - 2 * GAP);
  const spot = rect && !s.wide ? rect : null;
  const style: React.CSSProperties = spot
    ? { top: spot.bottom + GAP, left: Math.max(GAP, Math.min(spot.right - w, vw - w - GAP)), width: w }
    : { top: Math.round(vh * 0.38), left: Math.round((vw - w) / 2), width: w };

  return (
    <>
      {spot && (
        <div
          className="tour-spot"
          aria-hidden="true"
          style={{ top: spot.top - 4, left: spot.left - 4, width: spot.width + 8, height: spot.height + 8 }}
        />
      )}
      <div className={`tour-card ${spot ? 'has-arrow' : ''}`} role="dialog" aria-label="Filmstellar tour" aria-describedby="tour-text" style={style}>
        {spot && <span className="tour-arrow" style={{ left: spot.left + spot.width / 2 - (style.left as number) - 6 }} />}
        <p className="tour-text" id="tour-text">
          {s.text}
        </p>
        <div className="tour-foot">
          <span className="tour-step">
            {step + 1} / {STEPS.length}
          </span>
          <button type="button" className="tour-skip" onClick={finish}>
            Skip
          </button>
          <button
            type="button"
            className="tour-next"
            ref={nextRef}
            onClick={() => (last ? finish() : setStep(step + 1))}
          >
            {last ? 'Done' : 'Next'}
          </button>
        </div>
      </div>
    </>
  );
}
