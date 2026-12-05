import type { Catalog } from '../data/types';
import type { Collection } from './collections';

interface Props {
  cat: Catalog;
  collection: Collection | null;
  current: number;
  onFilm: (i: number) => void;
}

export function FranchiseSection({ cat, collection, current, onFilm }: Props) {
  if (!collection) return null;
  return (
    <section className="franchise">
      <h3 className="section-title">
        Part of {collection.name} ({collection.films.length})
      </h3>
      <ol className="kindred-list">
        {collection.films.map((i) => (
          <li key={i}>
            <button
              type="button"
              className={`kindred-row ${i === current ? 'current' : ''}`}
              aria-current={i === current ? 'true' : undefined}
              onClick={() => i !== current && onFilm(i)}
            >
              <span className="kindred-title">{cat.title[i]}</span>
              <span className="muted">{cat.year[i]}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
