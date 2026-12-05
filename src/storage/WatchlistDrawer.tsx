import { useStore } from '../store';
import { RING_COLORS, regionCounts } from './mySky';
import { STATUSES, useWatchlist } from './watchlist';

const TOP_REGIONS = 6;

export function WatchlistDrawer({ onClose }: { onClose: () => void }) {
  const cat = useStore((s) => s.catalog);
  const items = useWatchlist((s) => s.items);
  const onlyMine = useStore((s) => s.onlyMine);
  if (!cat) return null;
  const entries = Object.entries(items)
    .map(([id, status]) => ({ i: cat.byTmdbId.get(Number(id)), status }))
    .filter((e): e is { i: number; status: (typeof STATUSES)[number]['key'] } => e.i !== undefined);

  const watchedRegions = regionCounts(
    cat,
    entries.filter((e) => e.status === 'watched').map((e) => e.i),
  );

  const open = (i: number) => {
    const st = useStore.getState();
    st.select(i);
    st.flyTo(i);
    onClose();
  };

  return (
    <div className="filters watchlist" role="dialog" aria-label="Watchlist">
      <div className="filters-head">
        <span className="filters-count">
          <b>{entries.length}</b> in your lists
        </span>
        <button type="button" className="icon-btn" aria-label="Close watchlist" onClick={onClose}>
          ×
        </button>
      </div>
      {entries.length === 0 && (
        <p className="con-hint">Open any film and mark it Watching, Plan or Watched. Lists stay in this browser.</p>
      )}
      {(entries.length > 0 || onlyMine) && (
        <>
          <label className={`gem-toggle ${onlyMine ? 'on' : ''}`}>
            <input
              type="checkbox"
              checked={onlyMine}
              onChange={(e) => useStore.getState().setOnlyMine(e.target.checked)}
            />
            <span className="gem-title">Show only my films</span>
            <span className="muted">dim every star that isn't on your lists</span>
          </label>
          <p className="ring-key" aria-label="Ring colours">
            {STATUSES.map(({ key, label }) => (
              <span key={key}>
                <i style={{ borderColor: RING_COLORS[key] }} aria-hidden="true" /> {label}
              </span>
            ))}
          </p>
        </>
      )}
      {STATUSES.map(({ key, label }) => {
        const list = entries.filter((e) => e.status === key).sort((a, b) => cat.title[a.i].localeCompare(cat.title[b.i]));
        if (!list.length) return null;
        return (
          <section key={key}>
            <h4 className="filters-label">
              {label} <span className="filters-value">{list.length}</span>
            </h4>
            <ul className="wl-list">
              {list.map(({ i }) => (
                <li key={i}>
                  <button type="button" className="kindred-row" onClick={() => open(i)}>
                    <span className="kindred-title">{cat.title[i]}</span>
                    <span className="muted">{cat.year[i]}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {watchedRegions.length > 0 && (
        <section>
          <h4 className="filters-label">Watched by region</h4>
          <ul className="wl-list region-counts">
            {watchedRegions.slice(0, TOP_REGIONS).map((r) => (
              <li key={r.name}>
                <span>{r.name}</span> <b>{r.n}</b>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
