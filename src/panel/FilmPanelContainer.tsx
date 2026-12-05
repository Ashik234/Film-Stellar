import { useCallback, useEffect, useState } from 'react';
import { getDetails } from '../data/lazy';
import type { FilmDetails } from '../data/types';
import { useStore } from '../store';
import { WatchControls } from '../storage/WatchControls';
import { PickButton } from '../taste/PickButton';
import { Sheet } from '../ui/Sheet';
import { FilmPanel, type PersonRole } from './FilmPanel';

export function FilmPanelContainer({ onPerson }: { onPerson: (role: PersonRole, id: number) => void }) {
  const cat = useStore((s) => s.catalog);
  const selected = useStore((s) => s.selected);
  const people = useStore((s) => s.people);
  const [details, setDetails] = useState<{ i: number; d: FilmDetails } | null>(null);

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
