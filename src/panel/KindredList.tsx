import type { Catalog } from '../data/types';

export function KindredList({
  cat,
  neighbours,
  sims,
  onFilm,
}: {
  cat: Catalog;
  neighbours: number[];
  sims: number[];
  onFilm: (i: number) => void;
}) {
  if (neighbours.length === 0) return null;
  return (
    <section className="kindred">
      <h3 className="section-title">Kindred films</h3>
      <ol className="kindred-list">
        {neighbours.map((j, k) => (
          <li key={j}>
            <button type="button" className="kindred-row" onClick={() => onFilm(j)}>
              <span className="kindred-title">
                {cat.title[j]} <span className="muted">{cat.year[j]}</span>
              </span>
              <span className="kindred-sim">{Math.round(sims[k] * 100)}%</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
