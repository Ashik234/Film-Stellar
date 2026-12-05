import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { buildSearchIndex, type Result } from './searchIndex';

export function SearchBox({ onPerson }: { onPerson: (kind: 'director' | 'actor', id: number) => void }) {
  const cat = useStore((s) => s.catalog);
  const people = useStore((s) => s.people);
  const index = useMemo(() => (cat ? buildSearchIndex(cat, people) : null), [cat, people]);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const results = useMemo(() => (index ? index.search(q, 8) : []), [index, q]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === '/' && !(t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t.isContentEditable)) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => setActive(0), [q]);

  if (!cat) return null;

  const choose = (r: Result) => {
    if (r.kind === 'film') {
      const st = useStore.getState();
      st.select(r.index);
      st.flyTo(r.index);
    } else {
      onPerson(r.kind, r.personId);
    }
    setQ('');
    setOpen(false);
    inputRef.current?.blur();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(results.length - 1, a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === 'Enter' && results[active]) {
      choose(results[active]);
    } else if (e.key === 'Escape') {
      setQ('');
      inputRef.current?.blur();
    }
  };

  const showList = open && results.length > 0;
  return (
    <div className="search" role="search">
      <input
        ref={inputRef}
        className="search-input"
        type="search"
        placeholder="Search films and people  /"
        aria-label="Search films and people"
        aria-expanded={showList}
        aria-controls="search-results"
        aria-activedescendant={showList ? `sr-${active}` : undefined}
        role="combobox"
        autoComplete="off"
        spellCheck={false}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={onKeyDown}
      />
      {showList && (
        <ul id="search-results" className="search-results" role="listbox">
          {results.map((r, k) => (
            <li
              key={r.kind === 'film' ? `f${r.index}` : `${r.kind}${r.personId}`}
              id={`sr-${k}`}
              role="option"
              aria-selected={k === active}
              className={k === active ? 'active' : ''}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(r);
              }}
              onMouseEnter={() => setActive(k)}
            >
              {r.kind === 'film' ? (
                <>
                  <span>{cat.title[r.index]}</span>
                  <span className="muted">{cat.year[r.index]}</span>
                </>
              ) : (
                <>
                  <span>{r.name}</span>
                  <span className="muted">
                    {r.kind === 'director' ? 'Director' : 'Actor'} · {r.count}
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
