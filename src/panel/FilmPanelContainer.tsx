import { useCallback, useEffect, useState } from 'react';
import { getDetails, getWatch, loadCollections, loadLocations, loadProviders } from '../data/lazy';
import { useWatchCountry } from '../watch/country';
import { Trailer } from '../watch/Trailer';
import { WatchSection, type Providers, type WatchEntry } from '../watch/WatchSection';
import { indexCollections, type Collection } from '../franchise/collections';
import { FranchiseSection } from '../franchise/FranchiseSection';
import { JourneyPicker } from '../journey/JourneyPicker';
import type { FilmDetails, Loc } from '../data/types';
import { useStore } from '../store';
import { WatchControls } from '../storage/WatchControls';
import { PickButton } from '../taste/PickButton';
import { Sheet } from '../ui/Sheet';
import { FilmPanel, type PersonRole } from './FilmPanel';
import { LocationsSection } from './LocationsMap';

export function FilmPanelContainer({ onPerson }: { onPerson: (role: PersonRole, id: number) => void }) {
  const cat = useStore((s) => s.catalog);
  const selected = useStore((s) => s.selected);
  const people = useStore((s) => s.people);
  const [details, setDetails] = useState<{ i: number; d: FilmDetails } | null>(null);
  const [locations, setLocations] = useState<Record<string, Loc[]> | null>(null);
  const [byFilm, setByFilm] = useState<Map<number, Collection> | null>(null);
  const [providers, setProviders] = useState<Providers | null | undefined>(undefined);
  const [watch, setWatch] = useState<{ i: number; e: WatchEntry | null } | null>(null);
  const country = useWatchCountry((s) => s.country);

  useEffect(() => {
    // A failed load stays `undefined`, so opening the next film tries again.
    if (selected >= 0 && providers === undefined) loadProviders().then(setProviders, () => {});
  }, [selected, providers]);

  useEffect(() => {
    if (selected < 0 || !providers) return;
    let live = true;
    getWatch(selected).then(
      (e) => live && setWatch({ i: selected, e }),
      () => live && setWatch({ i: selected, e: null }),
    );
    return () => {
      live = false;
    };
  }, [selected, providers]);

  useEffect(() => {
    if (selected >= 0 && !byFilm) loadCollections().then((l) => setByFilm(indexCollections(l)), () => setByFilm(new Map()));
  }, [selected, byFilm]);

  const collection = selected >= 0 ? (byFilm?.get(selected) ?? null) : null;
  useEffect(() => {
    useStore.getState().setFranchise(collection ? collection.films : null);
  }, [collection]);

  useEffect(() => {
    if (selected >= 0 && !locations) loadLocations().then(setLocations, () => setLocations({}));
  }, [selected, locations]);

  useEffect(() => {
    if (selected < 0) {
      useStore.getState().setRays(null);
      return;
    }
    let live = true;
    getDetails(selected)
      .then((d) => {
        if (!live) return;
        setDetails({ i: selected, d });
        useStore.getState().setRays({ from: selected, to: d.neighbours });
      })
      .catch(() => live && setDetails(null));
    return () => {
      live = false;
    };
  }, [selected]);

  const close = useCallback(() => useStore.getState().select(-1), []);
  const onFilm = useCallback((i: number) => {
    const st = useStore.getState();
    st.select(i);
    st.flyTo(i);
  }, []);

  if (!cat || selected < 0) return null;
  const d = details && details.i === selected ? details.d : null;
  const w = watch && watch.i === selected ? watch : null;
  return (
    <Sheet open label="Film details" onClose={close}>
      <FilmPanel
        key={selected}
        cat={cat}
        index={selected}
        details={d}
        people={people}
        onPerson={onPerson}
        onFilm={onFilm}
        onClose={close}
        extra={
          <>
            {w?.e?.t && <Trailer key={`trailer-${selected}`} videoKey={w.e.t} title={cat.title[selected]} />}
            {w && (
              <WatchSection
                tmdbId={cat.id[selected]}
                film={{ title: cat.title[selected], year: cat.year[selected] }}
                entry={w.e}
                providers={providers ?? null}
                country={country}
                onCountry={(c) => useWatchCountry.getState().setCountry(c)}
              />
            )}
            <JourneyPicker key={`journey-${selected}`} cat={cat} from={selected} />
            <FranchiseSection cat={cat} collection={collection} current={selected} onFilm={onFilm} />
            <LocationsSection locs={locations?.[String(selected)] ?? []} />
          </>
        }
        actions={
          <>
            <WatchControls tmdbId={cat.id[selected]} />
            <PickButton tmdbId={cat.id[selected]} />
          </>
        }
      />
    </Sheet>
  );
}
