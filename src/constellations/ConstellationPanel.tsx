import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore, type Mode } from '../store';
import { VirtualList } from '../ui/VirtualList';
import { chooseMode, openConstellation } from './actions';
import { currentConstellation } from './current';
import { MODES, type ModeKey } from './modes';

const CHIPS: { key: Mode; label: string }[] = [
  { key: 'director', label: 'Director' },
  { key: 'actor', label: 'Actor' },
  { key: 'genre', label: 'Genre' },
  { key: 'off', label: 'Off' },
];

export function ConstellationPanel() {
  const cat = useStore((s) => s.catalog);
  const people = useStore((s) => s.people);
  const mode = useStore((s) => s.mode);
  const selection = useStore((s) => s.selection);
  const [filter, setFilter] = useState('');
  const careerRef = useRef<HTMLOListElement>(null);

  useEffect(() => setFilter(''), [mode]);

  const list = useMemo(
    () => (cat && mode !== 'off' ? MODES[mode as ModeKey].list({ cat, people }) : []),
    [cat, people, mode],
  );
  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return list;
    const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    return list.filter((x) => norm(x.label).includes(norm(q)));
  }, [list, filter]);

  if (!cat) return null;
  const c = currentConstellation(cat, people, mode, selection);
  const active = list.find((x) => x.key === selection);
  const needsPeople = (mode === 'director' || mode === 'actor') && !people;

  return (
    <div className="con">
      <h3 className="section-title con-title">Draw constellations by</h3>
      <div className="chips con-chips" role="radiogroup" aria-label="Constellation mode">
        {CHIPS.map((ch) => (
          <button
            key={ch.key}
            type="button"
            role="radio"
            aria-checked={mode === ch.key}
            className={`chip ${mode === ch.key ? 'on' : ''}`}
            onClick={() => chooseMode(ch.key)}
          >
            {ch.label}
          </button>
        ))}
      </div>
      {mode === 'off' ? (
        <p className="con-hint">Pick a director, actor or genre and a constellation joins their films across the sky.</p>
      ) : (
        <>
          <p className="con-hint">{MODES[mode as ModeKey].hint}</p>
          <input
            className="con-filter"
            type="search"
            placeholder={`Filter ${list.length.toLocaleString()} ${mode === 'genre' ? 'genres' : 'people'}`}
            aria-label="Filter list"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          {needsPeople ? (
            <p className="con-hint">Loading people…</p>
          ) : (
            <VirtualList
              label={`${MODES[mode as ModeKey].label} list`}
              items={shown}
              rowHeight={34}
              height={260}
              render={(x) => (
                <button
                  type="button"
                  className={`person ${x.key === selection ? 'on' : ''}`}
                  onClick={() => openConstellation(mode, x.key)}
                >
                  <span className="person-name">{x.label}</span>
                  <span className="muted">{x.count}</span>
                </button>
              )}
            />
          )}
          {c && active && (
            <div className="career">
              <b>{active.label}</b>
              <ol ref={careerRef} className="career-list">
                {c.ordered.map((i) => (
                  <li key={i}>
                    <button
                      type="button"
                      onClick={() => {
                        const st = useStore.getState();
                        st.select(i);
                        st.flyTo(i);
                      }}
                    >
                      {cat.year[i]} · {cat.title[i]}
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </>
      )}
    </div>
  );
}
