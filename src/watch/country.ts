import { create } from 'zustand';
import { readJSON, STORAGE_PREFIX, writeJSON } from '../storage/safeStorage';

/** The markets where-to-watch data is exported for (pipeline/extras.py MARKETS), with display names. */
export const COUNTRIES: { code: string; name: string }[] = [
  { code: 'IN', name: 'India' },
  { code: 'US', name: 'the United States' },
  { code: 'GB', name: 'the United Kingdom' },
  { code: 'CA', name: 'Canada' },
  { code: 'AU', name: 'Australia' },
  { code: 'DE', name: 'Germany' },
  { code: 'FR', name: 'France' },
  { code: 'ES', name: 'Spain' },
  { code: 'IT', name: 'Italy' },
  { code: 'BR', name: 'Brazil' },
  { code: 'MX', name: 'Mexico' },
  { code: 'JP', name: 'Japan' },
  { code: 'KR', name: 'South Korea' },
  { code: 'NL', name: 'the Netherlands' },
  { code: 'SE', name: 'Sweden' },
];
export const FALLBACK_COUNTRY = 'IN';
export const WATCH_COUNTRY_KEY = `${STORAGE_PREFIX}watchCountry`;

const SUPPORTED = new Set(COUNTRIES.map((c) => c.code));
export const countryName = (code: string) => COUNTRIES.find((c) => c.code === code)?.name ?? code;
/** "the United States" → "United States" for menus. */
export const menuName = (code: string) => countryName(code).replace(/^the /, '');

/** Region of the first browser locale that names a supported market ("de-DE" → DE), else India. */
export function countryFromLocale(locales: readonly string[] | undefined): string {
  for (const l of locales ?? []) {
    const region = l
      .split(/[-_]/)
      .slice(1)
      .find((t) => /^[a-z]{2}$/i.test(t))
      ?.toUpperCase();
    if (region && SUPPORTED.has(region)) return region;
  }
  return FALLBACK_COUNTRY;
}

function initial(): string {
  const saved = readJSON<unknown>(WATCH_COUNTRY_KEY, null);
  if (typeof saved === 'string' && SUPPORTED.has(saved)) return saved;
  const nav = typeof navigator === 'undefined' ? undefined : navigator.languages?.length ? navigator.languages : [navigator.language];
  return countryFromLocale(nav);
}

interface CountryState {
  country: string;
  setCountry: (code: string) => void;
}

/** The visitor's where-to-watch country: remembered choice, else the browser locale, else India. */
export const useWatchCountry = create<CountryState>((set) => ({
  country: initial(),
  setCountry: (country) => {
    if (!SUPPORTED.has(country)) return;
    set({ country });
    writeJSON(WATCH_COUNTRY_KEY, country);
  },
}));
