import { useEffect, useMemo, useState } from 'react';
import { getDetails, loadVectors } from '../data/lazy';
import type { Vectors } from '../data/types';
import { posterUrl } from '../data/util';
import { useWatchlist } from '../storage/watchlist';
import { useStore } from '../store';
import { usePicks } from './picks';
import { MAX_PICKS, pickPair, rankAll, scoreAll, tasteVector, type Pair } from './rank';

export function TastePanel({ onClose }: { onClose: () => void }) {
  const cat = useStore((s) => s.catalog);
  const ids = usePicks((s) => s.ids);
  const watched = useWatchlist((s) => s.items);
  const [vecs, setVecs] = useState<Vectors | null>(null);
  const [error, setError] = useState(false);
  const [shown, setShown] = useState<Set<number>>(new Set());
  const [pair, setPair] = useState<Pair>({ confident: null, wildcard: null });
  const [posters, setPosters] = useState<Record<number, string>>({});

  // Posters live in the lazily loaded details chunks.
  useEffect(() => {
    for (const i of [pair.confident, pair.wildcard]) {
      if (i === null || i in posters) continue;
      getDetails(i).then((d) => setPosters((p) => ({ ...p, [i]: d.poster })), () => setPosters((p) => ({ ...p, [i]: '' })));
    }
  }, [pair, posters]);

  useEffect(() => {
    loadVectors().then(setVecs, () => setError(true));
  }, []);

  const picks = useMemo(
    () => (cat ? ids.map((id) => cat.byTmdbId.get(id)).filter((i): i is number => i !== undefined) : []),
    [cat, ids],
  );

  const ranking = useMemo(() => {
    if (!cat || !vecs || picks.length === 0) return null;
    const q = tasteVector(vecs.data, vecs.dim, picks);
    const exclude = new Set(picks);
    for (const [id, st] of Object.entries(watched)) {
      if (st !== 'watched') continue;
      const i = cat.byTmdbId.get(Number(id));
      if (i !== undefined) exclude.add(i);
    }
    return { ranked: rankAll(vecs.data, vecs.dim, q, exclude), scores: scoreAll(vecs.data, vecs.dim, q) };
  }, [cat, vecs, picks, watched]);

  // New picks or watched marks start a fresh sequence of pairs.
  useEffect(() => {
    if (!cat || !ranking) {
      setPair({ confident: null, wildcard: null });
      return;
    }
    const fresh = new Set<number>();
    setShown(fresh);
    setPair(pickPair(cat, ranking.ranked, ranking.scores, picks, fresh));
  }, [cat, ranking, picks]);

  // Light up both results on the map with rays from the picks' centroid.
  useEffect(() => {
    const st = useStore.getState();
    const to = [pair.confident, pair.wildcard].filter((i): i is number => i !== null);
    if (!cat || to.length === 0 || picks.length === 0) {
      st.setHighlights(null);
      return;
    }
    const cx = picks.reduce((s, i) => s + cat.x[i], 0) / picks.length;
    const cy = picks.reduce((s, i) => s + cat.y[i], 0) / picks.length;
    st.setHighlights({ cx, cy, to, from: picks });
  }, [cat, pair, picks]);
  useEffect(() => () => useStore.getState().setHighlights(null), []);

  if (!cat) return null;

  const next = () => {
    if (!ranking) return;
    const s = new Set(shown);
    if (pair.confident !== null) s.add(pair.confident);
    if (pair.wildcard !== null) s.add(pair.wildcard);
    setShown(s);
    setPair(pickPair(cat, ranking.ranked, ranking.scores, picks, s));
  };
  const open = (i: number) => {
    const st = useStore.getState();
    st.select(i);
    st.flyTo(i);
  };

  const card = (label: string, blurb: string, i: number | null) => (
    <div className={`taste-card ${i === null ? 'empty' : ''}`}>
      <div className="taste-card-label">{label}</div>
      {i === null ? (
        <p className="muted">{blurb}</p>
      ) : (
        <button type="button" className="taste-card-body" onClick={() => open(i)}>
          {posters[i] ? (
            <img
              src={posterUrl(posters[i], 'w185')}
              alt={`${cat.title[i]} poster`}
              loading="lazy"
              onError={() => setPosters((p) => ({ ...p, [i]: '' }))}
            />
          ) : (
            <div className="poster-ph taste-ph" aria-hidden="true">
              {cat.title[i].slice(0, 1)}
            </div>
          )}
          <span className="taste-card-title">{cat.title[i]}</span>
          <span className="muted">
            {cat.year[i]} · ★ {(cat.rating[i] / 10).toFixed(1)}
          </span>
        </button>
      )}
    </div>
  );

  return (
    <div className="filters taste" role="dialog" aria-label="Taste picks">
      <div className="filters-head">
        <span className="filters-count">
          <b>Taste picks</b> · {picks.length}/{MAX_PICKS}
        </span>
        <button type="button" className="icon-btn" aria-label="Close taste picks" onClick={onClose}>
          ×
        </button>
      </div>
      {picks.length === 0 ? (
        <p className="con-hint">
          Add films you love from any film panel (♡ Add to picks). Your picks are blended — earlier ones count more — and
          every film is ranked against that blend.
        </p>
      ) : (
        <>
          <ol className="pick-list">
            {picks.map((i, k) => (
              <li key={i}>
                <button type="button" className="pick-title" onClick={() => open(i)}>
                  {cat.title[i]} <span className="muted">{cat.year[i]}</span>
                </button>
                <button
                  type="button"
                  className="icon-btn sm"
                  aria-label={`Move ${cat.title[i]} up`}
                  disabled={k === 0}
                  onClick={() => usePicks.getState().move(cat.id[i], -1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="icon-btn sm"
                  aria-label={`Remove ${cat.title[i]}`}
                  onClick={() => usePicks.getState().remove(cat.id[i])}
                >
                  ×
                </button>
              </li>
            ))}
          </ol>
          {error ? (
            <p className="con-hint">Could not load taste data.</p>
          ) : !vecs ? (
            <p className="con-hint">Reading the stars…</p>
          ) : (
            <>
              <div className="taste-cards">
                {card('Confident match', 'Nothing left to suggest.', pair.confident)}
                {card('Wildcard', 'No wildcard for these picks yet.', pair.wildcard)}
              </div>
              <button type="button" className="next-pair" onClick={next} disabled={pair.confident === null}>
                Next pair →
              </button>
            </>
          )}
        </>
      )}
    </div>
  );
}
