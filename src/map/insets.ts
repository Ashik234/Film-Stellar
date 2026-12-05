import type { Insets } from './camera';

export const TOPBAR_DESKTOP = 60;
export const TOPBAR_PHONE = 108;
const SIDE_LEFT = 324; // constellation panel 300 + gutters
const SIDE_RIGHT = 404; // film panel 380 + gutters
const FOOTER = 24;
const SHEET_FRACTION = 0.4; // bottom sheet's first snap point

/**
 * Screen area covered by panels for a given UI state. Computed when a camera move is requested, from
 * the state at that moment, so selecting a film and flying to it in one tick frames it correctly.
 */
export function insetsFor(s: { wide: boolean; conOpen: boolean; filmOpen: boolean; vh: number }): Insets {
  if (s.wide) {
    return { top: TOPBAR_DESKTOP, left: s.conOpen ? SIDE_LEFT : 0, right: s.filmOpen ? SIDE_RIGHT : 0, bottom: FOOTER };
  }
  const sheetUp = s.conOpen || s.filmOpen;
  return { top: TOPBAR_PHONE, left: 0, right: 0, bottom: sheetUp ? Math.round(s.vh * SHEET_FRACTION) : FOOTER };
}
