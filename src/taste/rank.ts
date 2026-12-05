import type { Catalog } from '../data/types';

export const PICK_DECAY = 0.85;
export const MAX_PICKS = 10;
const BAND_START = 40;
const BAND_END = 400;
const WILDCARD_MIN_RATING = 73; // ×10

/** normalise(Σ 0.85^i · v_pick_i) — earlier picks weigh more. */
export function tasteVector(vecs: Float32Array, dim: number, picks: number[]): Float32Array {
  const q = new Float32Array(dim);
  picks.forEach((p, k) => {
    const w = Math.pow(PICK_DECAY, k);
    for (let d = 0; d < dim; d++) q[d] += w * vecs[p * dim + d];
  });
  const n = Math.hypot(...q) || 1;
  for (let d = 0; d < dim; d++) q[d] /= n;
  return q;
}

/** Cosine similarity of every film to q. */
export function scoreAll(vecs: Float32Array, dim: number, q: Float32Array): Float32Array {
  const n = vecs.length / dim;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let dotp = 0;
    let norm = 0;
    for (let d = 0, o = i * dim; d < dim; d++) {
      const v = vecs[o + d];
      dotp += v * q[d];
      norm += v * v;
    }
    out[i] = norm > 0 ? dotp / Math.sqrt(norm) : -1;
  }
  return out;
}

/** Every film index except `exclude`, by cosine similarity to q, descending. */
export function rankAll(vecs: Float32Array, dim: number, q: Float32Array, exclude: Set<number>): Int32Array {
  const s = scoreAll(vecs, dim, q);
  const idx: number[] = [];
  for (let i = 0; i < s.length; i++) if (!exclude.has(i)) idx.push(i);
  idx.sort((a, b) => s[b] - s[a] || a - b);
  return Int32Array.from(idx);
}

export interface Pair {
  confident: number | null;
  wildcard: number | null;
}

export function pickPair(cat: Catalog, ranked: Int32Array, scores: Float32Array, picks: number[], shown: Set<number>): Pair {
  let confident: number | null = null;
  for (const i of ranked) {
    if (!shown.has(i)) {
      confident = i;
      break;
    }
  }

  const band: number[] = [];
  for (let k = BAND_START; k < Math.min(BAND_END, ranked.length); k++) {
    const i = ranked[k];
    if (!shown.has(i) && i !== confident) band.push(i);
  }
  if (band.length === 0) return { confident, wildcard: null };

  let cx = 0;
  let cy = 0;
  for (const p of picks) {
    cx += cat.x[p];
    cy += cat.y[p];
  }
  cx /= picks.length || 1;
  cy /= picks.length || 1;
  const dist = (i: number) => Math.hypot(cat.x[i] - cx, cat.y[i] - cy);
  const sorted = band.map(dist).sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];

  const best = (pool: number[]) => {
    let b: number | null = null;
    let bv = -Infinity;
    for (const i of pool) {
      const v = cat.rating[i] * scores[i];
      if (v > bv) {
        bv = v;
        b = i;
      }
    }
    return b;
  };
  const rated = band.filter((i) => cat.rating[i] >= WILDCARD_MIN_RATING);
  const wildcard =
    best(rated.filter((i) => dist(i) > median)) ?? // far and highly rated
    best(rated) ?? // relax distance
    best(band); // relax rating
  return { confident, wildcard };
}
