import { useMemo, useState } from 'react';
import type { Catalog } from '../data/types';
import { buildSearchIndex, type SearchIndex } from '../search/searchIndex';
import { startJourney } from './actions';

let cached: { cat: Catalog; index: SearchIndex } | null = null;
const filmIndex = (cat: Catalog) => {
  if (cached?.cat !== cat) cached = { cat, index: buildSearchIndex(cat) };
  return cached.index;
};

/** "Journey to…": pick a destination film; the path is charted from `from`. */
export function JourneyPicker({ cat, from }: { cat: Catalog; from: number }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const results = useMemo(
    () =>
      open && q.trim()
        ? filmIndex(cat)
            .search(q, 7)
            .flatMap((r) => (r.kind === 'film' && r.index !== from ? [r.index] : []))
            .slice(0, 6)
        : [],
    [open, q, cat, from],
  );
  const go = (to: number) => {
    setOpen(false);
    setQ('');
    void startJourney(from, to);
  };

  if (!open) {
    return (
      <button type="button" className="journey-btn" onClick={() => setOpen(true)}>
        ⇝ Journey to another film…
      </button>
    );
  }
  return (
    <div className="journey-pick">
      <input
        className="con-filter"
        type="search"
        autoFocus
        placeholder={`From ${cat.title[from]} to…`}
        aria-label="Journey destination"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            setOpen(false);
          } else if (e.key === 'ArrowDown') setActive((a) => Math.min(a + 1, results.length - 1));
          else if (e.key === 'ArrowUp') setActive((a) => Math.max(a - 1, 0));
          else if (e.key === 'Enter' && results[active] !== undefined) go(results[active]);
        }}
      />
      {results.length > 0 && (
        <ul className="journey-results" role="listbox" aria-label="Destinations">
          {results.map((i, k) => (
            <li key={i} role="option" aria-selected={k === active}>
              <button type="button" className={`kindred-row ${k === active ? 'current' : ''}`} onClick={() => go(i)}>
                <span className="kindred-title">{cat.title[i]}</span>
                <span className="muted">{cat.year[i]}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
