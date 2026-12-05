import { parseHash } from '../routing/hashRoute';
import { readJSON, STORAGE_PREFIX, writeJSON } from '../storage/safeStorage';

export const TOUR_KEY = `${STORAGE_PREFIX}tour`;
/** Bump when the tour gains steps worth showing again; v1 (3 steps) was stored as `true`. */
export const TOUR_VERSION = 2;

export interface TourStep {
  text: string;
  /** CSS selector of the real control this step points at. */
  target: string;
  /** Large targets (the map) get a centred card instead of a spotlight. */
  wide?: boolean;
}

export const STEPS: TourStep[] = [
  {
    text: 'Every star is a film — similar films sit close together. Drag to pan, scroll or pinch to zoom.',
    target: '.sky-canvas',
    wide: true,
  },
  { text: 'Search any film, director or actor.', target: '[aria-label="Search films and people"]' },
  { text: 'Click a director or actor to draw their constellation.', target: '[aria-label="Constellations"]' },
  { text: 'Surprise me flies you to a hidden gem — tuned to your taste once you have picks.', target: '[aria-label="Surprise me"]' },
  { text: 'Filters narrow the sky by genre, decade and rating — or explore world cinema by country and language.', target: '[aria-label="Filters"]' },
  { text: 'Add films you love to Taste picks for suggestions.', target: '[aria-label="Taste picks"]' },
  { text: 'Your Watchlist lights up on the map as rings: Watching, Plan and Watched.', target: '[aria-label="Watchlist"]' },
  {
    text: 'Open any film for where to watch, its trailer and franchise — or start a journey to any other film.',
    target: '.sky-canvas',
    wide: true,
  },
];

/**
 * Plain first visits only: anyone arriving on a deep link came for that content. Blocked storage reads as
 * "not seen yet", so the tour may show again — never a crash.
 */
export function shouldShowTour(hash: string): boolean {
  if (parseHash(hash).kind !== 'home') return false;
  return readJSON<unknown>(TOUR_KEY, 0) !== TOUR_VERSION;
}

export function dismissTour(): void {
  writeJSON(TOUR_KEY, TOUR_VERSION);
}
