import { useStore } from '../store';
import { clearJourney } from './actions';
import { MAX_HOPS } from './graph';

export function JourneyPanel() {
  const cat = useStore((s) => s.catalog);
  const j = useStore((s) => s.journey);
  const selected = useStore((s) => s.selected);
  if (!cat || !j) return null;
  const open = (i: number) => {
    const st = useStore.getState();
    st.select(i);
    st.flyTo(i);
  };
  return (
    <div className="journey">
      <div className="filters-head">
        <span className="journey-kicker">Journey</span>
        <button type="button" className="icon-btn" aria-label="End journey" onClick={clearJourney}>
          ×
        </button>
      </div>
      <p className="journey-ends">
        <b>{cat.title[j.from]}</b> <span className="muted">to</span> <b>{cat.title[j.to]}</b>
      </p>
      {j.status === 'loading' && <p className="con-hint">Charting a route through kindred films…</p>}
      {j.status === 'none' && <p className="con-hint">No path within {MAX_HOPS} steps.</p>}
      {j.status === 'error' && <p className="con-hint">Could not load the film graph.</p>}
      {j.status === 'ready' && (
        <>
          <p className="con-hint">
            {j.path.length - 1} {j.path.length === 2 ? 'step' : 'steps'}, each film kindred to the one before.
          </p>
          <ol className="journey-list">
            {j.path.map((i, k) => (
              <li key={i}>
                <button
                  type="button"
                  className={`kindred-row ${i === selected ? 'current' : ''}`}
                  aria-current={i === selected ? 'true' : undefined}
                  onClick={() => open(i)}
                >
                  <span className="journey-stop" aria-hidden="true">
                    {k + 1}
                  </span>
                  <span className="kindred-title">
                    {cat.title[i]} <span className="muted">{cat.year[i]}</span>
                  </span>
                  {k > 0 && <span className="kindred-sim">{Math.round(j.sims[k - 1] * 100)}%</span>}
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
