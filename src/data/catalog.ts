import { MEDIA } from '../config/media';
import type { Catalog, MapJson, Vectors } from './types';

export function parseCatalog(j: MapJson): Catalog {
  const f = j.films;
  const byTmdbId = new Map<number, number>();
  f.id.forEach((id, i) => byTmdbId.set(id, i));
  return {
    count: j.count,
    built: j.built,
    genres: j.genres,
    clusters: j.clusters,
    gems: j.gems,
    id: Int32Array.from(f.id),
    title: f.title,
    year: Int16Array.from(f.year),
    x: Float32Array.from(f.x),
    y: Float32Array.from(f.y),
    cluster: Uint8Array.from(f.cluster),
    size: Float32Array.from(f.size),
    genreMask: Uint32Array.from(f.genres),
    rating: Uint8Array.from(f.rating),
    votes: Int32Array.from(f.votes),
    director: f.director,
    gem: f.gem ? Uint8Array.from(f.gem) : new Uint8Array(j.count),
    country: f.country ? Int16Array.from(f.country) : new Int16Array(j.count).fill(-1),
    lang: f.lang ? Int16Array.from(f.lang) : new Int16Array(j.count).fill(-1),
    countries: j.countries ?? [],
    languages: j.languages ?? [],
    englishLang: (j.languages ?? []).findIndex((l) => l.code === 'en'),
    byTmdbId,
  };
}

export async function loadCatalog(): Promise<Catalog> {
  // map.json itself is fetched without a version (it defines the version); no-cache keeps it fresh.
  const res = await fetch(`${MEDIA.dataPath}/map.json`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`map.json: HTTP ${res.status}`);
  return parseCatalog((await res.json()) as MapJson);
}

export function decodeVectors(buf: ArrayBuffer): Vectors {
  const dv = new DataView(buf);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'FSV1') throw new Error(`vectors.bin: bad magic "${magic}"`);
  const n = dv.getUint32(4, true);
  const dim = dv.getUint32(8, true);
  const scale = dv.getFloat32(12, true);
  const q = new Int8Array(buf, 16, n * dim);
  const data = new Float32Array(n * dim);
  for (let i = 0; i < q.length; i++) data[i] = q[i] * scale;
  return { n, dim, data };
}
