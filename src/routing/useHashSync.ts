import { useEffect } from 'react';
import { openConstellation } from '../constellations/actions';
import { loadPeople } from '../data/lazy';
import { useStore } from '../store';
import { formatRoute, parseHash, resolveRoute, routeFor } from './hashRoute';

/** Two-way sync between location.hash and the store. Unknown ids in a link are ignored. */
export function useHashSync(): void {
  const cat = useStore((s) => s.catalog);

  useEffect(() => {
    if (!cat) return;
    const apply = () => {
      const st = useStore.getState();
      const r = resolveRoute(parseHash(location.hash), cat, st.people);
      if (!r) return;
      if (r.select !== undefined) {
        st.select(r.select);
        st.flyTo(r.select);
      }
      if (r.mode && r.selection && (r.mode !== st.mode || r.selection !== st.selection)) openConstellation(r.mode, r.selection);
    };
    apply();
    window.addEventListener('hashchange', apply);

    // People arrive after first paint; person links resolve once they do.
    const idle = (cb: () => void) =>
      'requestIdleCallback' in window ? window.requestIdleCallback(cb, { timeout: 2000 }) : setTimeout(cb, 300);
    idle(() => {
      loadPeople()
        .then((p) => {
          useStore.getState().setPeople(p);
          apply();
        })
        .catch(() => {
          /* constellations stay unavailable; the map still works */
        });
    });

    const unsub = useStore.subscribe((s, prev) => {
      if (s.selected === prev.selected && s.mode === prev.mode && s.selection === prev.selection) return;
      const h = formatRoute(routeFor(cat, s.selected, s.mode, s.selection));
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
