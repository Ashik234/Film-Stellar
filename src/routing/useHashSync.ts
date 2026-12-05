import { useEffect } from 'react';
import { openConstellation } from '../constellations/actions';
import { clearJourney, startJourney } from '../journey/actions';
import { loadPeople } from '../data/lazy';
import { useStore } from '../store';
import type { Catalog } from '../data/types';
import { formatRoute, parseHash, resolveRoute, routeFor } from './hashRoute';

/**
 * Applies location.hash to the store. 'people' re-runs (after people.json loads) only retry a link that
 * could not be resolved yet (a person link) — never re-select/re-fly an already applied film link.
 */
export function createRouteApplier(cat: Catalog, getHash: () => string): (phase: 'hash' | 'people') => void {
  let applied: string | null = null;
  return (phase) => {
    const hash = getHash();
    if (phase === 'people' && hash === applied) return;
    const st = useStore.getState();
    const r = resolveRoute(parseHash(hash), cat, st.people);
    if (!r) return;
    applied = hash;
    if (r.journey) {
      const j = st.journey;
      if (!j || j.from !== r.journey.from || j.to !== r.journey.to || j.status === 'error')
        void startJourney(r.journey.from, r.journey.to);
      return;
    }
    if (st.journey) clearJourney(); // the link moved on from the journey
    if (r.select !== undefined) {
      st.select(r.select);
      st.flyTo(r.select);
    }
    if (r.mode && r.selection) {
      if (st.selected >= 0) st.select(-1); // otherwise the open film's route would overwrite this link
      if (r.mode !== st.mode || r.selection !== st.selection) openConstellation(r.mode, r.selection);
    }
  };
}

/** Two-way sync between location.hash and the store. Unknown ids in a link are ignored. */
export function useHashSync(): void {
  const cat = useStore((s) => s.catalog);

  useEffect(() => {
    if (!cat) return;
    const applyRoute = createRouteApplier(cat, () => location.hash);
    const apply = () => applyRoute('hash');
    apply();
    window.addEventListener('hashchange', apply);

    // People arrive after first paint; person links resolve once they do.
    const idle = (cb: () => void) =>
      'requestIdleCallback' in window ? window.requestIdleCallback(cb, { timeout: 2000 }) : setTimeout(cb, 300);
    idle(() => {
      loadPeople()
        .then((p) => {
          useStore.getState().setPeople(p);
          applyRoute('people');
        })
        .catch(() => {
          /* constellations stay unavailable; the map still works */
        });
    });

    const unsub = useStore.subscribe((s, prev) => {
      if (
        s.selected === prev.selected &&
        s.mode === prev.mode &&
        s.selection === prev.selection &&
        s.journey === prev.journey
      )
        return;
      const h = formatRoute(routeFor(cat, s.selected, s.mode, s.selection, s.journey));
      if (h !== location.hash && !(h === '' && location.hash === '')) {
        history.replaceState(null, '', h || location.pathname + location.search);
      }
    });
    return () => {
      window.removeEventListener('hashchange', apply);
      unsub();
    };
  }, [cat]);
}
