import { forwardRef, useEffect, useState } from 'react';
import { getDetails } from '../data/lazy';
import type { Catalog } from '../data/types';
import { fmtRating, genresOf, posterUrl } from '../data/util';

/** A hover must rest this long before the poster's details chunk is fetched (a sweep loads nothing). */
export const POSTER_HOVER_MS = 250;

interface Props {
  cat: Catalog;
  index: number;
}

export const Tooltip = forwardRef<HTMLDivElement, Props>(function Tooltip({ cat, index }, ref) {
  const [poster, setPoster] = useState<{ i: number; path: string } | null>(null);

  useEffect(() => {
    if (index < 0) return;
    let live = true;
    const t = setTimeout(() => {
      getDetails(index).then(
        (d) => live && setPoster({ i: index, path: d.poster }),
        () => undefined,
      );
    }, POSTER_HOVER_MS);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [index]);

  const path = poster && poster.i === index ? poster.path : '';
  return (
    <div ref={ref} className="tip" role="tooltip" style={{ display: index < 0 ? 'none' : 'block' }}>
      {index >= 0 && (
        <div className="tip-row">
          {path && <img className="tip-poster" src={posterUrl(path, 'w92')} alt={`${cat.title[index]} poster`} width={46} height={69} />}
          <div>
            <b>
              {cat.title[index]} <span className="tip-year">({cat.year[index]})</span>
            </b>
            {cat.director[index] && (
              <div>
                <i>Dir.</i> {cat.director[index]}
              </div>
            )}
            <div>
              <i>★</i> {fmtRating(cat.rating[index])} <i>·</i> {genresOf(cat, index).slice(0, 3).join(', ')}
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
