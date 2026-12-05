import { describe, expect, it } from 'vitest';
import { parseCatalog } from '../data/catalog';
import type { MapJson, People } from '../data/types';
import { formatRoute, parseHash, resolveRoute, routeFor, slugify } from './hashRoute';

const cat = parseCatalog({
  v: 1, media: 'movie', built: 'b', count: 2, genres: ['Action', 'Science Fiction'], clusters: [],
  gems: { minRating: 8, maxVotes: 100 },
  films: {
    id: [603, 550], title: ['The Matrix', 'Fight Club'], year: [1999, 1999], x: [0, 1], y: [0, 1],
    cluster: [0, 0], size: [1, 1], genres: [3, 1], rating: [80, 80], votes: [1, 1], director: ['', ''],
  },
} as MapJson);
const people: People = {
  directors: [{ id: 7467, name: 'David Fincher', films: [1, 0] }],
  actors: [{ id: 6384, name: 'Keanu Reeves', films: [0, 1] }],
};

describe('hash routes', () => {
  it.each(['#/film/603', '#/director/138', '#/actor/6193', '#/genre/science-fiction', '#/journey/603/550'])('round-trips %s', (h) => {
    expect(formatRoute(parseHash(h))).toBe(h);
  });

  it.each(['', '#', '#/', '#/nope/1', '#/film/abc', '#/film/', 'garbage'])('garbage %j parses to home', (h) => {
    expect(parseHash(h)).toEqual({ kind: 'home' });
  });

  it('home formats to empty string', () => {
    expect(formatRoute({ kind: 'home' })).toBe('');
  });

  it('slugify', () => {
    expect(slugify('Science Fiction')).toBe('science-fiction');
    expect(slugify('TV Movie')).toBe('tv-movie');
  });
});

describe('resolveRoute', () => {
  it('resolves known film, person and genre', () => {
    expect(resolveRoute({ kind: 'film', tmdbId: 550 }, cat)).toEqual({ select: 1 });
    expect(resolveRoute({ kind: 'director', personId: 7467 }, cat, people)).toEqual({ mode: 'director', selection: '7467' });
    expect(resolveRoute({ kind: 'actor', personId: 6384 }, cat, people)).toEqual({ mode: 'actor', selection: '6384' });
    expect(resolveRoute({ kind: 'genre', slug: 'science-fiction' }, cat)).toEqual({ mode: 'genre', selection: 'Science Fiction' });
    expect(resolveRoute({ kind: 'home' }, cat)).toEqual({});
  });

  it('resolveRoute returns null for unknown ids', () => {
    expect(resolveRoute({ kind: 'film', tmdbId: 999999999 }, cat)).toBeNull();
    expect(resolveRoute({ kind: 'director', personId: 1 }, cat, people)).toBeNull();
    expect(resolveRoute({ kind: 'actor', personId: 7467 }, cat, people)).toBeNull(); // a director, not an actor
    expect(resolveRoute({ kind: 'genre', slug: 'western' }, cat)).toBeNull();
    expect(resolveRoute({ kind: 'director', personId: 7467 }, cat)).toBeNull(); // people not loaded yet
  });
});

describe('journey routes', () => {
  it('parses both TMDB ids', () => {
    expect(parseHash('#/journey/603/550')).toEqual({ kind: 'journey', from: 603, to: 550 });
    expect(parseHash('#/journey/603')).toEqual({ kind: 'home' });
    expect(parseHash('#/journey/603/x')).toEqual({ kind: 'home' });
  });

  it('resolves to catalog indices; unknown ids are ignored', () => {
    expect(resolveRoute({ kind: 'journey', from: 603, to: 550 }, cat)).toEqual({ journey: { from: 0, to: 1 } });
    expect(resolveRoute({ kind: 'journey', from: 603, to: 999 }, cat)).toBeNull();
    expect(resolveRoute({ kind: 'journey', from: 999, to: 550 }, cat)).toBeNull();
    expect(resolveRoute({ kind: 'journey', from: 603, to: 603 }, cat)).toBeNull(); // nowhere to travel
  });

  it('an active journey owns the URL, even with a stop open in the film panel', () => {
    expect(routeFor(cat, 1, 'off', null, { from: 0, to: 1 })).toEqual({ kind: 'journey', from: 603, to: 550 });
    expect(routeFor(cat, 1, 'off', null, null)).toEqual({ kind: 'film', tmdbId: 550 });
  });
});
