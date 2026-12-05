import { useMemo, useState } from 'react';
import type { CodeName } from '../data/types';

interface Props {
  label: string;
  table: CodeName[];
  counts: number[];
  selected: number[];
  onChange: (next: number[]) => void;
}

/** Searchable multi-select over a lookup table: chosen entries first, then most films first. */
export function FacetPicker({ label, table, counts, selected, onChange }: Props) {
  const [q, setQ] = useState('');
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const idx = table
      .map((_, k) => k)
      .filter((k) => counts[k] > 0)
      .filter((k) => !needle || table[k].name.toLowerCase().includes(needle) || table[k].code.toLowerCase() === needle);
    const on = new Set(selected);
    return [...idx.filter((k) => on.has(k)), ...idx.filter((k) => !on.has(k))];
  }, [q, table, counts, selected]);
  if (table.length === 0) return null;

  const toggle = (k: number) => onChange(selected.includes(k) ? selected.filter((x) => x !== k) : [...selected, k]);
  return (
    <section className="facet">
      <h4 className="filters-label">
        {label}
        {selected.length > 0 && (
          <button type="button" className="link-btn" onClick={() => onChange([])}>
            Clear {selected.length}
          </button>
        )}
      </h4>
      <input
        className="con-filter"
        type="search"
        placeholder={`Search ${table.length} ${label.toLowerCase()}…`}
        aria-label={`Search ${label.toLowerCase()}`}
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <ul className="facet-list" aria-label={label}>
        {rows.map((k) => {
          const on = selected.includes(k);
          return (
            <li key={table[k].code}>
              <button type="button" className={`facet-row ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => toggle(k)}>
                <span className="facet-check" aria-hidden="true">
                  {on ? '✓' : ''}
                </span>
                <span className="facet-name">{table[k].name}</span>
                <span className="muted">{counts[k].toLocaleString()}</span>
              </button>
            </li>
          );
        })}
        {rows.length === 0 && <li className="muted facet-none">No match</li>}
      </ul>
    </section>
  );
}
