import Fuse from 'fuse.js';
import type { Catalog, People } from '../data/types';

export type Result =
  | { kind: 'film'; index: number }
  | { kind: 'director' | 'actor'; personId: number; name: string; count: number };

interface Item {
  /** Films: "Title Year", so "heat 1995" finds the right Heat. */
  label?: string;
  name?: string;
  result: Result;
  weight: number; // tie-breaker: votes for films, film count × 1000 for people
}

export interface SearchIndex {
  search(q: string, limit?: number): Result[];
}

export function buildSearchIndex(cat: Catalog, people?: People | null): SearchIndex {
  const items: Item[] = [];
  for (let i = 0; i < cat.count; i++) {
    items.push({ label: `${cat.title[i]} ${cat.year[i]}`, result: { kind: 'film', index: i }, weight: cat.votes[i] });
  }
  if (people) {
    for (const [kind, list] of [['director', people.directors], ['actor', people.actors]] as const) {
      for (const p of list) {
        items.push({
          name: p.name,
          result: { kind, personId: p.id, name: p.name, count: p.films.length },
          weight: p.films.length * 1000,
        });
      }
    }
  }
  const fuse = new Fuse(items, { keys: ['label', 'name'], threshold: 0.3, ignoreLocation: true, includeScore: true });

  return {
    search(q, limit = 8) {
      const query = q.trim();
      if (!query) return [];
      return fuse
        .search(query, { limit: Math.max(limit * 4, 24) })
        .sort((a, b) => {
          const sa = Math.round((a.score ?? 1) * 50);
          const sb = Math.round((b.score ?? 1) * 50);
          return sa - sb || b.item.weight - a.item.weight;
        })
        .slice(0, limit)
        .map((r) => r.item.result);
    },
  };
}
