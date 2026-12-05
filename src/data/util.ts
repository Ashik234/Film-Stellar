import type { Catalog } from './types';

export function genresOf(cat: Catalog, i: number): string[] {
  const m = cat.genreMask[i];
  const out: string[] = [];
  for (let b = 0; b < cat.genres.length; b++) if (m & (1 << b)) out.push(cat.genres[b]);
  return out;
}

export const shortYear = (y: number) => `'${String(y).slice(-2)}`;
export const starLabel = (cat: Catalog, i: number) => `${cat.title[i]} ${shortYear(cat.year[i])}`;
export const fmtRating = (r: number) => (r / 10).toFixed(1);

export function fmtRuntime(min: number): string {
  if (!min) return '';
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}

export const posterUrl = (path: string, size: 'w92' | 'w185' | 'w342' = 'w342') =>
  path ? `https://image.tmdb.org/t/p/${size}${path}` : '';
