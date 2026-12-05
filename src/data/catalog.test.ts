import { describe, expect, it } from 'vitest';
import { decodeVectors, parseCatalog } from './catalog';
import type { MapJson } from './types';

const json: MapJson = {
  v: 1,
  media: 'movie',
  built: '2026-12-05T00:00:00Z',
  count: 2,
  genres: ['Action', 'Drama'],
  clusters: [{ name: 'C0', x: 1, y: 2 }],
  gems: { minRating: 8.1, maxVotes: 900 },
  films: {
    id: [603, 550],
    title: ['The Matrix', 'Fight Club'],
    year: [1999, 1999],
    x: [10.5, 20.25],
    y: [30, 40],
    cluster: [0, 0],
    size: [0.9, 0.8],
    genres: [1, 3],
    rating: [82, 84],
    votes: [25000, 30000],
    director: ['Lana Wachowski', 'David Fincher'],
  },
};

describe('parseCatalog', () => {
  it('parseCatalog builds typed arrays and byTmdbId', () => {
    const c = parseCatalog(json);
    expect(c.count).toBe(2);
    expect(c.x).toBeInstanceOf(Float32Array);
    expect(c.x[1]).toBeCloseTo(20.25);
    expect(c.rating[1]).toBe(84);
    expect(c.genreMask[1]).toBe(3);
    expect(c.byTmdbId.get(550)).toBe(1);
    expect(c.byTmdbId.get(999)).toBeUndefined();
    expect(c.gems.maxVotes).toBe(900);
    expect('poster' in c).toBe(false);
    expect(Array.from(c.gem)).toEqual([0, 0]); // absent column → no gems
  });
});

function vecBuf(magic: string, n: number, dim: number, scale: number, vals: number[]): ArrayBuffer {
  const buf = new ArrayBuffer(16 + vals.length);
  const dv = new DataView(buf);
  for (let i = 0; i < 4; i++) dv.setUint8(i, magic.charCodeAt(i));
  dv.setUint32(4, n, true);
  dv.setUint32(8, dim, true);
  dv.setFloat32(12, scale, true);
  vals.forEach((v, i) => dv.setInt8(16 + i, v));
  return buf;
}

describe('decodeVectors', () => {
  it('decodeVectors reads FSV1 header and dequantises', () => {
    const v = decodeVectors(vecBuf('FSV1', 2, 3, 0.5, [2, -4, 0, 1, 1, 1]));
    expect(v.n).toBe(2);
    expect(v.dim).toBe(3);
    expect(Array.from(v.data)).toEqual([1, -2, 0, 0.5, 0.5, 0.5]);
  });

  it('decodeVectors throws on bad magic', () => {
    expect(() => decodeVectors(vecBuf('XXXX', 1, 1, 1, [1]))).toThrow(/magic/i);
  });
});

describe('world columns', () => {
  it('data built before the world lens parses with every country/lang unknown', () => {
    const c = parseCatalog({
      v: 1, media: 'movie', built: 'b', count: 2, genres: [], clusters: [], gems: { minRating: 7, maxVotes: 9 },
      films: {
        id: [1, 2], title: ['A', 'B'], year: [2000, 2001], x: [0, 0], y: [0, 0], cluster: [0, 0], size: [0, 0],
        genres: [0, 0], rating: [70, 70], votes: [5, 5], director: ['', ''],
      },
    } as MapJson);
    expect(Array.from(c.country)).toEqual([-1, -1]);
    expect(Array.from(c.lang)).toEqual([-1, -1]);
    expect(c.countries).toEqual([]);
    expect(c.languages).toEqual([]);
  });
});
