import { useMemo, useState, type ReactNode } from 'react';
import { MEDIA } from '../config/media';
import type { Catalog, FilmDetails, People, PersonRef } from '../data/types';
import { fmtRating, fmtRuntime, genresOf, posterUrl } from '../data/util';
import { KindredList } from './KindredList';

export type PersonRole = 'director' | 'actor';

export interface FilmPanelProps {
  cat: Catalog;
  index: number;
  details: FilmDetails | null;
  people: People | null;
  onPerson: (role: PersonRole, id: number) => void;
  onFilm: (i: number) => void;
  onClose: () => void;
  /** Extra sections (watchlist, picks, locations) slotted in by the container. */
  actions?: ReactNode;
  extra?: ReactNode;
}

function Names({
  list,
  known,
  role,
  onPerson,
}: {
  list: PersonRef[];
  known: Set<number>;
  role: PersonRole;
  onPerson: FilmPanelProps['onPerson'];
}) {
  return (
    <span className="names">
      {list.map((p, k) => (
        <span key={p.id}>
          {known.has(p.id) ? (
            <button type="button" className="name-link" onClick={() => onPerson(role, p.id)}>
              {p.name}
            </button>
          ) : (
            <span className="name-plain">{p.name}</span>
          )}
          {k < list.length - 1 ? ', ' : ''}
        </span>
      ))}
    </span>
  );
}

export function FilmPanel({ cat, index: i, details, people, onPerson, onFilm, onClose, actions, extra }: FilmPanelProps) {
  const knownDirectors = useMemo(() => new Set(people?.directors.map((p) => p.id)), [people]);
  const knownActors = useMemo(() => new Set(people?.actors.map((p) => p.id)), [people]);
  const [brokenPoster, setBrokenPoster] = useState('');
  const url = details ? posterUrl(details.poster) : '';
  const poster = url && url !== brokenPoster ? url : '';
  const runtime = details ? fmtRuntime(details.runtime) : '';

  return (
    <article className="film">
      <button type="button" className="icon-btn film-close" aria-label="Close" onClick={onClose}>
        ×
      </button>
      <div className="film-head">
        {!details ? (
          <div className="film-poster" aria-hidden="true" />
        ) : poster ? (
          <img
            className="film-poster"
            src={poster}
            alt={`${cat.title[i]} poster`}
            loading="lazy"
            onError={() => setBrokenPoster(poster)}
          />
        ) : (
          <div className="film-poster poster-ph" data-testid="poster-placeholder" aria-hidden="true">
            {cat.title[i].slice(0, 1)}
          </div>
        )}
        <div className="film-meta">
          <h2 className="film-title">{cat.title[i]}</h2>
          {details && details.originalTitle && details.originalTitle !== cat.title[i] && (
            <div className="film-orig">{details.originalTitle}</div>
          )}
          <div className="film-facts">
            <span>{cat.year[i]}</span>
            {runtime && <span>{runtime}</span>}
            <span className="film-rating">★ {fmtRating(cat.rating[i])}</span>
          </div>
          <div className="chips">
            {genresOf(cat, i).map((g) => (
              <span key={g} className="chip chip-static">
                {g}
              </span>
            ))}
          </div>
          {actions}
        </div>
      </div>

      {details ? (
        <>
          {details.directors.length > 0 && (
            <p className="film-credit">
              <span className="label">Directed by</span>{' '}
              <Names list={details.directors} known={knownDirectors} role="director" onPerson={onPerson} />
            </p>
          )}
          {details.cast.length > 0 && (
            <p className="film-credit">
              <span className="label">Starring</span>{' '}
              <Names list={details.cast} known={knownActors} role="actor" onPerson={onPerson} />
            </p>
          )}
          {details.overview && <p className="film-overview">{details.overview}</p>}
          {extra}
          <KindredList cat={cat} neighbours={details.neighbours} sims={details.sims} onFilm={onFilm} />
          <a
            className="film-tmdb"
            href={`https://www.themoviedb.org/${MEDIA.tmdbPath}/${details.tmdbId}`}
            target="_blank"
            rel="noreferrer"
          >
            View on TMDB ↗
          </a>
        </>
      ) : (
        <p className="film-loading">Loading…</p>
      )}
    </article>
  );
}
