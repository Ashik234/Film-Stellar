/**
 * One-click links straight to a streaming service, searching for the film there.
 *
 * TMDB's API gives no per-service deep links (its website's are JustWatch click-tracking URLs), so these
 * are the services' own public search pages. Only services whose search URL is known to be stable are
 * listed; everything else falls back to the TMDB watch page for that country.
 */
type Template = (q: string, film: { title: string; year: number }) => string;

const enc = encodeURIComponent;
const NETFLIX: Template = (q) => `https://www.netflix.com/search?q=${q}`;
const PRIME: Template = (q) => `https://www.primevideo.com/search?phrase=${q}`;
const APPLE: Template = (q) => `https://tv.apple.com/search?term=${q}`;

const BY_ID: Record<number, Template> = {
  8: NETFLIX, // Netflix
  1796: NETFLIX, // Netflix Standard with Ads
  175: NETFLIX, // Netflix Kids
  9: PRIME, // Amazon Prime Video
  10: PRIME, // Amazon Video (rent / buy)
  119: PRIME, // Amazon Prime Video
  2100: PRIME, // Amazon Prime Video with Ads
  2: APPLE, // Apple TV Store
  350: APPLE, // Apple TV+
  3: (q) => `https://play.google.com/store/search?q=${q}&c=movies`, // Google Play Movies
  192: (_q, f) => `https://www.youtube.com/results?search_query=${enc(`${f.title} ${f.year} movie`)}`, // YouTube
  15: (q) => `https://www.hulu.com/search?q=${q}`, // Hulu
  11: (q) => `https://mubi.com/en/search/films?query=${q}`, // MUBI
  2336: (q) => `https://www.hotstar.com/in/explore?search_query=${q}`, // JioHotstar (India)
};

export function providerLink(
  id: number,
  name: string,
  film: { title: string; year: number },
  fallback: string,
): { href: string; direct: boolean } {
  // Amazon Channels (HBO Max, Paramount+, MUBI… sold through Prime Video) live inside Prime Video.
  const t = BY_ID[id] ?? (/amazon channel$/i.test(name) ? PRIME : undefined);
  return t ? { href: t(enc(film.title), film), direct: true } : { href: fallback, direct: false };
}
