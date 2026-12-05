/** A TMDB collection with 2+ catalog films, in release order (from collections.json). */
export interface Collection {
  id: number;
  name: string;
  films: number[];
}

/** Film index → its collection. */
export function indexCollections(list: Collection[]): Map<number, Collection> {
  const by = new Map<number, Collection>();
  for (const c of list) for (const i of c.films) by.set(i, c);
  return by;
}
