import type { Catalog, People } from '../data/types';
import type { Mode } from '../store';

export type Route =
  | { kind: 'home' }
  | { kind: 'film'; tmdbId: number }
  | { kind: 'director' | 'actor'; personId: number }
  | { kind: 'genre'; slug: string }
  | { kind: 'journey'; from: number; to: number };

export interface Resolved {
  select?: number;
  mode?: Exclude<Mode, 'off'>;
  selection?: string;
  /** Catalog indices. */
  journey?: { from: number; to: number };
}

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const HOME: Route = { kind: 'home' };

export function parseHash(h: string): Route {
  const jm = /^#\/journey\/(\d+)\/(\d+)$/.exec(h);
  if (jm) return { kind: 'journey', from: Number(jm[1]), to: Number(jm[2]) };
  const m = /^#\/(film|director|actor|genre)\/([^/?#]+)$/.exec(h);
  if (!m) return HOME;
  const [, kind, arg] = m;
  if (kind === 'genre') return /^[a-z0-9-]+$/.test(arg) ? { kind, slug: arg } : HOME;
  if (!/^\d+$/.test(arg)) return HOME;
  const n = Number(arg);
  return kind === 'film' ? { kind, tmdbId: n } : { kind: kind as 'director' | 'actor', personId: n };
}

export function formatRoute(r: Route): string {
  switch (r.kind) {
    case 'home':
      return '';
    case 'film':
      return `#/film/${r.tmdbId}`;
    case 'genre':
      return `#/genre/${r.slug}`;
    case 'journey':
      return `#/journey/${r.from}/${r.to}`;
    default:
      return `#/${r.kind}/${r.personId}`;
  }
}

export function resolveRoute(r: Route, cat: Catalog, people?: People | null): Resolved | null {
  switch (r.kind) {
    case 'home':
      return {};
    case 'film': {
      const i = cat.byTmdbId.get(r.tmdbId);
      return i === undefined ? null : { select: i };
    }
    case 'journey': {
      const from = cat.byTmdbId.get(r.from);
      const to = cat.byTmdbId.get(r.to);
      return from === undefined || to === undefined || from === to ? null : { journey: { from, to } };
    }
    case 'genre': {
      const g = cat.genres.find((name) => slugify(name) === r.slug);
      return g ? { mode: 'genre', selection: g } : null;
    }
    default: {
      if (!people) return null;
      const list = r.kind === 'director' ? people.directors : people.actors;
      return list.some((p) => p.id === r.personId) ? { mode: r.kind, selection: String(r.personId) } : null;
    }
  }
}

/** The route that best describes the current view: a journey, then a selected film, then a constellation. */
export function routeFor(
  cat: Catalog,
  selected: number,
  mode: Mode,
  selection: string | null,
  journey?: { from: number; to: number } | null,
): Route {
  if (journey) return { kind: 'journey', from: cat.id[journey.from], to: cat.id[journey.to] };
  if (selected >= 0) return { kind: 'film', tmdbId: cat.id[selected] };
  if (mode === 'genre' && selection) return { kind: 'genre', slug: slugify(selection) };
  if ((mode === 'director' || mode === 'actor') && selection) return { kind: mode, personId: Number(selection) };
  return HOME;
}
