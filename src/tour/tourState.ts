import { parseHash } from '../routing/hashRoute';
import { readJSON, STORAGE_PREFIX, writeJSON } from '../storage/safeStorage';

export const TOUR_KEY = `${STORAGE_PREFIX}tour`;

export interface TourStep {
  text: string;
  /** CSS selector of the real control this step points at. */
  target: string;
  /** Large targets (the map) get a centred card instead of a spotlight. */
  wide?: boolean;
}

export const STEPS: TourStep[] = [
  { text: 'Every star is a film — similar films sit close together.', target: '.sky-canvas', wide: true },
  { text: 'Click a director or actor to draw their constellation.', target: '[aria-label="Constellations"]' },
  { text: 'Add films you love to Taste picks for suggestions.', target: '[aria-label="Taste picks"]' },
];

/**
 * Plain first visits only: anyone arriving on a deep link came for that content. Blocked storage reads as
 * "not seen yet", so the tour may show again — never a crash.
 */
export function shouldShowTour(hash: string): boolean {
  if (parseHash(hash).kind !== 'home') return false;
  return readJSON<unknown>(TOUR_KEY, false) !== true;
}

export function dismissTour(): void {
  writeJSON(TOUR_KEY, true);
}
