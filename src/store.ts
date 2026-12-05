import { create } from 'zustand';
import type { Bounds, CameraState } from './map/camera';
import type { Catalog, People } from './data/types';
import { EMPTY_FILTERS, type Filters } from './filters/predicate';

export type Mode = 'off' | 'director' | 'actor' | 'genre';

export interface Highlights {
  cx: number;
  cy: number;
  to: number[];
  from: number[];
}

export interface JourneyState {
  from: number;
  to: number;
  status: 'loading' | 'ready' | 'none' | 'error';
  path: number[];
  sims: number[];
}

export interface Rays {
  from: number;
  to: number[];
}

export type CameraRequest =
  | { kind: 'point'; cx: number; cy: number; zoom: number; seq: number }
  | { kind: 'bounds'; bounds: Bounds; seq: number };

interface State {
  catalog: Catalog | null;
  people: People | null;
  hover: number;
  selected: number;
  mode: Mode;
  selection: string | null;
  filters: Filters;
  setFilters: (f: Filters) => void;
  /** "Show only my films": dim everything not on the watchlist (session only). */
  onlyMine: boolean;
  setOnlyMine: (on: boolean) => void;
  cameraRequest: CameraRequest | null;
  rays: Rays | null;
  /** The open film's collection, release order: drawn as a quiet silver line. */
  franchise: number[] | null;
  setFranchise: (f: number[] | null) => void;
  journey: JourneyState | null;
  setJourney: (j: JourneyState | null) => void;
  highlights: Highlights | null;
  setHighlights: (h: Highlights | null) => void;
  /** Constellation panel open (affects camera framing via insetsFor). */
  conOpen: boolean;
  setConOpen: (open: boolean) => void;
  setRays: (r: Rays | null) => void;
  setCatalog: (c: Catalog) => void;
  setPeople: (p: People) => void;
  setConstellation: (mode: Mode, selection: string | null) => void;
  setHover: (i: number) => void;
  select: (i: number) => void;
  flyTo: (i: number, zoom?: number) => void;
  fitIndices: (idx: number[]) => void;
  setCamera: (s: CameraState) => void;
}

let seq = 0;

export const useStore = create<State>((set, get) => ({
  catalog: null,
  people: null,
  hover: -1,
  selected: -1,
  mode: 'off',
  selection: null,
  filters: EMPTY_FILTERS,
  setFilters: (filters) => set({ filters }),
  onlyMine: false,
  setOnlyMine: (onlyMine) => set({ onlyMine }),
  cameraRequest: null,
  rays: null,
  franchise: null,
  setFranchise: (franchise) => set({ franchise }),
  journey: null,
  setJourney: (journey) => set({ journey }),
  highlights: null,
  setHighlights: (highlights) => set({ highlights }),
  conOpen: typeof window !== 'undefined' && !!window.matchMedia?.('(min-width: 1000px)').matches,
  setConOpen: (conOpen) => set({ conOpen }),
  setRays: (rays) => set({ rays }),
  setCatalog: (catalog) => set({ catalog }),
  setPeople: (people) => set({ people }),
  setConstellation: (mode, selection) => set({ mode, selection: mode === 'off' ? null : selection }),
  setHover: (hover) => set({ hover }),
  select: (selected) => set({ selected }),
  flyTo: (i, zoom = 9) => {
    const c = get().catalog;
    if (!c || i < 0) return;
    set({ cameraRequest: { kind: 'point', cx: c.x[i], cy: c.y[i], zoom, seq: ++seq } });
  },
  fitIndices: (idx) => {
    const c = get().catalog;
    if (!c || idx.length === 0) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const i of idx) {
      minX = Math.min(minX, c.x[i]);
      maxX = Math.max(maxX, c.x[i]);
      minY = Math.min(minY, c.y[i]);
      maxY = Math.max(maxY, c.y[i]);
    }
    set({ cameraRequest: { kind: 'bounds', bounds: { minX, minY, maxX, maxY }, seq: ++seq } });
  },
  setCamera: (s) => set({ cameraRequest: { kind: 'point', ...s, seq: ++seq } }),
}));
