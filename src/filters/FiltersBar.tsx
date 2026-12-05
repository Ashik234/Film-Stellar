import { useMemo } from 'react';
import { useStore } from '../store';
import { FacetPicker } from './FacetPicker';
import { countMatches, EMPTY_FILTERS, facetCounts, filtersActive, type Filters } from './predicate';

const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export function FiltersBar({ onClose }: { onClose: () => void }) {
  const cat = useStore((s) => s.catalog);
  const f = useStore((s) => s.filters);
  const set = (patch: Partial<Filters>) => useStore.getState().setFilters({ ...f, ...patch });

  const decades = useMemo(() => {
    if (!cat) return [];
    let lo = 3000;
    let hi = 0;
    for (let i = 0; i < cat.count; i++) {
      lo = Math.min(lo, cat.year[i]);
      hi = Math.max(hi, cat.year[i]);
    }
    const out: number[] = [];
    for (let d = Math.floor(lo / 10) * 10; d <= hi; d += 10) out.push(d);
    return out;
  }, [cat]);
  const n = useMemo(() => (cat ? countMatches(cat, f) : 0), [cat, f]);
  const countryCounts = useMemo(() => (cat ? facetCounts(cat.country, cat.countries.length) : []), [cat]);
  const langCounts = useMemo(() => (cat ? facetCounts(cat.lang, cat.languages.length) : []), [cat]);

  if (!cat) return null;
  const genreOrder = cat.genres.map((g, b) => ({ g, b })).sort((a, z) => a.g.localeCompare(z.g));

  return (
    <div className="filters" role="dialog" aria-label="Filters">
      <div className="filters-head">
        <span className="filters-count">
          <b>{n.toLocaleString()}</b> of {cat.count.toLocaleString()} films match
        </span>
        {filtersActive(f) && (
          <button type="button" className="link-btn" onClick={() => useStore.getState().setFilters(EMPTY_FILTERS)}>
            Reset
          </button>
        )}
        <button type="button" className="icon-btn" aria-label="Close filters" onClick={onClose}>
          ×
        </button>
      </div>

      <label className={`gem-toggle ${f.gems ? 'on' : ''}`}>
        <input type="checkbox" checked={f.gems} onChange={(e) => set({ gems: e.target.checked })} />
        <span className="gem-title">Hidden gems</span>
        <span className="muted">
          rated {cat.gems.minRating.toFixed(1)}+ with ≤ {cat.gems.maxVotes.toLocaleString()} votes
        </span>
      </label>

      <h4 className="filters-label">
        Minimum rating <span className="filters-value">{f.minRating ? (f.minRating / 10).toFixed(1) : 'any'}</span>
      </h4>
      <input
        className="slider"
        type="range"
        min={0}
        max={90}
        step={5}
        value={f.minRating}
        aria-label="Minimum rating"
        onChange={(e) => set({ minRating: Number(e.target.value) })}
      />

      <h4 className="filters-label">Decade</h4>
      <div className="chips">
        {decades.map((d) => (
          <button
            key={d}
            type="button"
            className={`chip ${f.decades.includes(d) ? 'on' : ''}`}
            aria-pressed={f.decades.includes(d)}
            onClick={() => set({ decades: toggle(f.decades, d) })}
          >
            {d}s
          </button>
        ))}
      </div>

      {cat.languages.length > 0 && (
        <>
          <h4 className="filters-label">World cinema</h4>
          <div className="chips">
            <button
              type="button"
              className={`chip ${f.outsideHollywood ? 'on' : ''}`}
              aria-pressed={f.outsideHollywood}
              title="Original language is not English"
              onClick={() => set({ outsideHollywood: !f.outsideHollywood })}
            >
              Outside Hollywood
            </button>
          </div>
          <FacetPicker
            label="Countries"
            table={cat.countries}
            counts={countryCounts}
            selected={f.countries}
            onChange={(countries) => set({ countries })}
          />
          <FacetPicker
            label="Languages"
            table={cat.languages}
            counts={langCounts}
            selected={f.langs}
            onChange={(langs) => set({ langs })}
          />
        </>
      )}

      <h4 className="filters-label">Genre</h4>
      <div className="chips">
        {genreOrder.map(({ g, b }) => (
          <button
            key={g}
            type="button"
            className={`chip ${f.genres.includes(b) ? 'on' : ''}`}
            aria-pressed={f.genres.includes(b)}
            onClick={() => set({ genres: toggle(f.genres, b) })}
          >
            {g}
          </button>
        ))}
      </div>
    </div>
  );
}
