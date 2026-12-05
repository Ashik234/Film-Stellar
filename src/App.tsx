import { useEffect, useState } from 'react';
import { loadCatalog } from './data/catalog';
import { setDataVersion } from './data/lazy';
import { StarMap } from './map/StarMap';
import { FilmPanelContainer } from './panel/FilmPanelContainer';
import { useHashSync } from './routing/useHashSync';
import { SearchBox } from './search/SearchBox';
import { useStore } from './store';
import { Footer } from './ui/Footer';

if (import.meta.env.DEV) (window as unknown as { __fs: typeof useStore }).__fs = useStore;

export default function App() {
  const cat = useStore((s) => s.catalog);
  const [error, setError] = useState<string | null>(null);
  useHashSync();

  useEffect(() => {
    loadCatalog()
      .then((c) => {
        setDataVersion(c.built);
        useStore.getState().setCatalog(c);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  const onStarClick = (i: number) => useStore.getState().select(i);

  return (
    <div className="app">
      {cat ? (
        <StarMap cat={cat} onStarClick={onStarClick} />
      ) : (
        <div className="loading">{error ? `Could not load the sky: ${error}` : 'Charting the sky…'}</div>
      )}
      <header className="topbar">
        <h1 className="wordmark">
          Film<span>stellar</span>
        </h1>
        <SearchBox onPerson={(kind, id) => useStore.getState().setConstellation(kind, String(id))} />
      </header>
      <FilmPanelContainer />
      <Footer />
    </div>
  );
}
