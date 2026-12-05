import { forwardRef } from 'react';
import type { Catalog } from '../data/types';
import { fmtRating, genresOf } from '../data/util';

interface Props {
  cat: Catalog;
  index: number;
}

export const Tooltip = forwardRef<HTMLDivElement, Props>(function Tooltip({ cat, index }, ref) {
  return (
    <div ref={ref} className="tip" role="tooltip" style={{ display: index < 0 ? 'none' : 'block' }}>
      {index >= 0 && (
        <>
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
        </>
      )}
    </div>
  );
});
