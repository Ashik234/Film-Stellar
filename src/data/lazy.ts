import { MEDIA } from '../config/media';
import { decodeGraph, type Graph } from '../journey/graph';
import { decodeVectors } from './catalog';
import type { Collection } from '../franchise/collections';
import type { FilmDetails, Loc, People, Vectors } from './types';

let version = '';
export function setDataVersion(built: string): void {
  version = encodeURIComponent(built);
}

const url = (path: string) => `${MEDIA.dataPath}/${path}?v=${version}`;

async function getJSON<T>(path: string): Promise<T> {
  const res = await fetch(url(path));
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

const CHUNKS = 100;
const chunkCache = new Map<number, Promise<Record<string, FilmDetails>>>();

export function getDetails(i: number): Promise<FilmDetails> {
  const c = i % CHUNKS;
  let p = chunkCache.get(c);
  if (!p) {
    p = getJSON<Record<string, FilmDetails>>(`details/${String(c).padStart(2, '0')}.json`);
    p.catch(() => chunkCache.delete(c));
    chunkCache.set(c, p);
  }
  return p.then((chunk) => {
    const d = chunk[String(i)];
    if (!d) throw new Error(`details missing for ${i}`);
    return d;
  });
}

function once<T>(load: () => Promise<T>): () => Promise<T> {
  let p: Promise<T> | null = null;
  return () => {
    if (!p) {
      p = load();
      p.catch(() => (p = null));
    }
    return p;
  };
}

export const loadPeople = once(() => getJSON<People>('people.json'));
export const loadLocations = once(() => getJSON<Record<string, Loc[]>>('locations.json'));
/** Data built before Update 2 has no collections.json: treat as none. */
export const loadCollections = once<Collection[]>(() => getJSON<Collection[]>('collections.json').catch(() => []));
export const loadGraph = once<Graph>(async () => {
  const res = await fetch(url('graph.bin'));
  if (!res.ok) throw new Error(`graph.bin: HTTP ${res.status}`);
  return decodeGraph(await res.arrayBuffer());
});
export const loadVectors = once<Vectors>(async () => {
  const res = await fetch(url('vectors.bin'));
  if (!res.ok) throw new Error(`vectors.bin: HTTP ${res.status}`);
  return decodeVectors(await res.arrayBuffer());
});
