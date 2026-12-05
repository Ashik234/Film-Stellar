import { STATUSES, useWatchlist } from './watchlist';

export function WatchControls({ tmdbId }: { tmdbId: number }) {
  const status = useWatchlist((s) => s.items[tmdbId] ?? null);
  return (
    <div className="seg" role="group" aria-label="Watchlist">
      {STATUSES.map((s) => (
        <button
          key={s.key}
          type="button"
          className={`seg-btn ${status === s.key ? 'on' : ''}`}
          aria-pressed={status === s.key}
          onClick={() => useWatchlist.getState().set(tmdbId, status === s.key ? null : s.key)}
        >
          {s.label}
        </button>
      ))}
    </div>
  );
}
