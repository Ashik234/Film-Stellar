import type { Catalog, FilmDetails, People, PersonEntry } from '../data/types';
import { primMST } from './mst';

export type ModeKey = 'director' | 'actor' | 'genre';

export interface ModeCtx {
  cat: Catalog;
  people: People | null;
}

export interface ListItem {
  key: string;
  label: string;
  count: number;
}

/** Global film indices throughout. `ordered` is the filmography by year. */
export interface Constellation {
  members: number[];
  edges: [number, number][];
  labels: number[];
  ordered: number[];
}

export interface ModeDef {
  key: ModeKey;
  label: string;
  hint: string;
  list(ctx: ModeCtx): ListItem[];
  build(ctx: ModeCtx, key: string): Constellation;
  /** The constellation a clicked film should switch to in this mode, or null. */
  fromFilm(ctx: ModeCtx, i: number, details: FilmDetails): string | null;
}

export const GENRE_CAP = 150;
/** Actor constellations count only top-billed roles (pipeline people index uses the same cut). */
export const TOP_BILLED = 5;
const GENRE_LABELS = 12;
const EMPTY: Constellation = { members: [], edges: [], labels: [], ordered: [] };

const byYearThenTitle = (cat: Catalog) => (a: number, b: number) =>
  cat.year[a] - cat.year[b] || cat.title[a].localeCompare(cat.title[b]);

function personMode(key: 'director' | 'actor', label: string, pick: (p: People) => PersonEntry[]): ModeDef {
  const memo = new WeakMap<People, Map<string, PersonEntry>>();
  const lookup = (people: People) => {
    let m = memo.get(people);
    if (!m) {
      m = new Map(pick(people).map((p) => [String(p.id), p]));
      memo.set(people, m);
    }
    return m;
  };
  return {
    key,
    label,
    hint: 'Lines join their films in release order, so you trace a whole career across genres.',
    list: ({ people }) => (people ? pick(people).map((p) => ({ key: String(p.id), label: p.name, count: p.films.length })) : []),
    build: ({ cat, people }, k) => {
      const p = people && lookup(people).get(k);
      if (!p) return EMPTY;
      const ordered = [...p.films].sort(byYearThenTitle(cat));
      const edges: [number, number][] = [];
      for (let j = 1; j < ordered.length; j++) edges.push([ordered[j - 1], ordered[j]]);
      return { members: ordered, edges, labels: ordered, ordered };
    },
    fromFilm: ({ people }, _i, d) => {
      if (!people) return null;
      const known = lookup(people);
      const credits =
        key === 'director' ? d.directors : d.cast.filter((c) => c.order < TOP_BILLED).sort((a, b) => a.order - b.order);
      const hit = credits.find((c) => known.has(String(c.id)));
      return hit ? String(hit.id) : null;
    },
  };
}

const genreMode: ModeDef = {
  key: 'genre',
  label: 'Genre',
  hint: 'The 150 most-voted films, linked by their shortest web — crossover films pull lines between regions.',
  list: ({ cat }) =>
    cat.genres
      .map((g, b) => {
        let count = 0;
        for (let i = 0; i < cat.count; i++) if (cat.genreMask[i] & (1 << b)) count++;
        return { key: g, label: g, count };
      })
      .filter((g) => g.count > 0)
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
  build: ({ cat }, g) => {
    const b = cat.genres.indexOf(g);
    if (b < 0) return EMPTY;
    const all: number[] = [];
    for (let i = 0; i < cat.count; i++) if (cat.genreMask[i] & (1 << b)) all.push(i);
    const members = all.sort((x, y) => cat.votes[y] - cat.votes[x] || x - y).slice(0, GENRE_CAP);
    const local = primMST(
      members.map((i) => cat.x[i]),
      members.map((i) => cat.y[i]),
    );
    return {
      members,
      edges: local.map(([a, c]) => [members[a], members[c]]),
      labels: members.slice(0, GENRE_LABELS),
      ordered: [...members].sort(byYearThenTitle(cat)),
    };
  },
  fromFilm: ({ cat }, _i, d) => (d.genres[0] && cat.genres.includes(d.genres[0]) ? d.genres[0] : null),
};

export const MODES: Record<ModeKey, ModeDef> = {
  director: personMode('director', 'Director', (p) => p.directors),
  actor: personMode('actor', 'Actor', (p) => p.actors),
  genre: genreMode,
};
