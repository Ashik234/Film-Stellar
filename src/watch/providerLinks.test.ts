import { describe, expect, it } from 'vitest';
import { providerLink } from './providerLinks';

const film = { title: 'Amélie & Co', year: 2001 };
const tmdb = 'https://www.themoviedb.org/movie/194/watch?locale=IN';

describe('providerLink', () => {
  it('goes straight to the service, searching for the film', () => {
    expect(providerLink(8, 'Netflix', film, tmdb)).toEqual({
      href: 'https://www.netflix.com/search?q=Am%C3%A9lie%20%26%20Co',
      direct: true,
    });
    expect(providerLink(2, 'Apple TV Store', film, tmdb).href).toBe('https://tv.apple.com/search?term=Am%C3%A9lie%20%26%20Co');
    expect(providerLink(3, 'Google Play Movies', film, tmdb).href).toBe(
      'https://play.google.com/store/search?q=Am%C3%A9lie%20%26%20Co&c=movies',
    );
    expect(providerLink(2336, 'JioHotstar', film, tmdb).href).toBe(
      'https://www.hotstar.com/in/explore?search_query=Am%C3%A9lie%20%26%20Co',
    );
    expect(providerLink(192, 'YouTube', film, tmdb).href).toBe(
      'https://www.youtube.com/results?search_query=Am%C3%A9lie%20%26%20Co%202001%20movie',
    );
  });

  it('every Amazon / Prime Video option, including Amazon Channels, searches Prime Video', () => {
    for (const [id, name] of [
      [10, 'Amazon Video'],
      [119, 'Amazon Prime Video'],
      [2100, 'Amazon Prime Video with Ads'],
      [1825, 'HBO Max Amazon Channel'],
    ] as const) {
      expect(providerLink(id, name, film, tmdb).href).toBe('https://www.primevideo.com/search?phrase=Am%C3%A9lie%20%26%20Co');
    }
  });

  it('services without a known link fall back to the TMDB watch page', () => {
    expect(providerLink(35, 'Rakuten TV', film, tmdb)).toEqual({ href: tmdb, direct: false });
  });
});
