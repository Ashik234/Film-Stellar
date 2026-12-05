import { useEffect, useState } from 'react';
import { clickStar, openConstellation } from './constellations/actions';
import { ConstellationPanel } from './constellations/ConstellationPanel';
import { loadCatalog } from './data/catalog';
import { surpriseMe } from './discover/surpriseMe';
import { FiltersBar } from './filters/FiltersBar';
import { WatchlistDrawer } from './storage/WatchlistDrawer';
import { TastePanel } from './taste/TastePanel';
import { usePicks } from './taste/picks';
import { useWatchlist } from './storage/watchlist';
import { filtersActive } from './filters/predicate';
import { setDataVersion } from './data/lazy';
import { StarMap } from './map/StarMap';
import { FilmPanelContainer } from './panel/FilmPanelContainer';
import { useHashSync } from './routing/useHashSync';
import { SearchBox } from './search/SearchBox';
import { useStore } from './store';
import { Footer } from './ui/Footer';
import { Tour } from './tour/Tour';
import { clearJourney } from './journey/actions';
import { JourneyPanel } from './journey/JourneyPanel';
import { Sheet, useMediaQuery } from './ui/Sheet';

if (import.meta.env.DEV) (window as unknown as { __fs: typeof useStore }).__fs = useStore;

export default function App() {
  const cat = useStore((s) => s.catalog);
  const selected = useStore((s) => s.selected);
  const mode = useStore((s) => s.mode);
  const filters = useStore((s) => s.filters);
  const onlyMine = useStore((s) => s.onlyMine);
  const [drawer, setDrawer] = useState<'filters' | 'watchlist' | 'taste' | null>(null);
  const pickCount = usePicks((s) => s.ids.length);
  const filtersOpen = drawer === 'filters';
  const watchCount = useWatchlist((s) => Object.keys(s.items).length);
  const toggleDrawer = (d: 'filters' | 'watchlist' | 'taste') => setDrawer((cur) => (cur === d ? null : d));
  const wide = useMediaQuery('(min-width: 720px)');
  const [error, setError] = useState<string | null>(null);
  // Captured before routing can rewrite it: the tour never shows to visitors who arrived on a deep link.
  const [initialHash] = useState(() => window.location.hash);
  const conOpen = useStore((s) => s.conOpen);
  const setConOpen = (v: boolean | ((o: boolean) => boolean)) =>
    useStore.getState().setConOpen(typeof v === 'function' ? v(useStore.getState().conOpen) : v);
  useHashSync();

  useEffect(() => {
    loadCatalog()
      .then((c) => {
        setDataVersion(c.built);
        usePicks.getState().prune((id) => c.byTmdbId.has(id));
        useStore.getState().setCatalog(c);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  // Phones have room for one sheet: a film takes over from the constellation panel.
  useEffect(() => {
    if (!wide && selected >= 0) {
      setConOpen(false);
      setDrawer(null);
    }
  }, [wide, selected]);

  const journey = useStore((s) => s.journey);
  const onPerson = (kind: 'director' | 'actor', id: number) => {
    clearJourney();
    useStore.getState().select(-1);
    openConstellation(kind, String(id));
  };

  return (
    <div className="app">
      {cat ? (
        <StarMap cat={cat} onStarClick={clickStar} />
      ) : (
        <div className="loading">{error ? `Could not load the sky: ${error}` : 'Charting the sky…'}</div>
      )}
      <header className="topbar">
        <h1 className="wordmark">
          Film<span>stellar</span>
        </h1>
        <SearchBox onPerson={onPerson} />
        <div className="toolbar">
          <button
            type="button"
            className="tool"
            aria-label="Surprise me"
            title="Fly to a random hidden gem"
            disabled={!cat}
            onClick={() => void surpriseMe()}
          >
            <span aria-hidden="true">✧</span> <span className="tool-label">Surprise</span>
          </button>
          <button
            type="button"
            className={`tool ${filtersOpen ? 'on' : ''} ${filtersActive(filters) ? 'live' : ''}`}
            aria-pressed={filtersOpen}
            aria-label="Filters"
            onClick={() => toggleDrawer('filters')}
          >
            <span aria-hidden="true">⚲</span> <span className="tool-label">Filters</span>
          </button>
          <button
            type="button"
            className={`tool ${drawer === 'taste' ? 'on' : ''}`}
            aria-pressed={drawer === 'taste'}
            aria-label="Taste picks"
            onClick={() => toggleDrawer('taste')}
          >
            <span aria-hidden="true">♡</span> <span className="tool-label">Taste</span>
            {pickCount > 0 && <span className="badge">{pickCount}</span>}
          </button>
          <button
            type="button"
            className={`tool ${drawer === 'watchlist' ? 'on' : ''} ${onlyMine ? 'live' : ''}`}
            aria-pressed={drawer === 'watchlist'}
            aria-label="Watchlist"
            onClick={() => toggleDrawer('watchlist')}
          >
            <span aria-hidden="true">☰</span> <span className="tool-label">Watchlist</span>
            {watchCount > 0 && <span className="badge">{watchCount}</span>}
          </button>
          <button
            type="button"
            className={`tool ${conOpen ? 'on' : ''} ${mode !== 'off' ? 'live' : ''}`}
            aria-pressed={conOpen}
            aria-label="Constellations"
            onClick={() => {
              if (!wide) useStore.getState().select(-1);
              clearJourney(); // both live on the left
              setConOpen((o) => !o);
            }}
          >
            <span aria-hidden="true">✦</span> <span className="tool-label">Constellations</span>
          </button>
        </div>
      </header>
      <div className={`drawer-host ${wide && selected >= 0 ? 'beside-panel' : ''}`}>
      {filtersOpen && cat && <FiltersBar onClose={() => setDrawer(null)} />}
      {drawer === 'watchlist' && cat && <WatchlistDrawer onClose={() => setDrawer(null)} />}
      {drawer === 'taste' && cat && <TastePanel onClose={() => setDrawer(null)} />}
      </div>
      <Sheet open={conOpen && !!cat} side="left" label="Constellations" onClose={() => setConOpen(false)}>
        <ConstellationPanel />
      </Sheet>
      {/* Phones have room for one sheet: an open stop's film panel covers the list until it closes. */}
      <Sheet open={!!journey && !!cat && (wide || selected < 0)} side="left" label="Journey" onClose={clearJourney}>
        <JourneyPanel />
      </Sheet>
      <FilmPanelContainer onPerson={onPerson} />
      <Footer />
      {cat && <Tour initialHash={initialHash} />}
    </div>
  );
}
