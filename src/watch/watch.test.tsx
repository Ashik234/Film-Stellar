// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { countryFromLocale, FALLBACK_COUNTRY } from './country';
import { Trailer } from './Trailer';
import { WatchSection } from './WatchSection';

afterEach(cleanup);

describe('locale → country', () => {
  it('uses the region of the first supported locale', () => {
    expect(countryFromLocale(['en-US'])).toBe('US');
    expect(countryFromLocale(['hi-IN'])).toBe('IN');
    expect(countryFromLocale(['fr-CH', 'de-DE'])).toBe('DE'); // Switzerland isn't a market; Germany is
    expect(countryFromLocale(['pt-br'])).toBe('BR');
    expect(countryFromLocale(['zh-Hant-JP'])).toBe('JP'); // script subtag before the region
    expect(countryFromLocale(['es-419', 'es-MX'])).toBe('MX');
  });

  it('falls back to India when no locale names a supported region', () => {
    expect(FALLBACK_COUNTRY).toBe('IN');
    expect(countryFromLocale(['en'])).toBe('IN');
    expect(countryFromLocale(['pt-PT'])).toBe('IN');
    expect(countryFromLocale([])).toBe('IN');
    expect(countryFromLocale(undefined)).toBe('IN');
  });
});

const providers = {
  '8': { name: 'Netflix', logo: '/n.png' },
  '2': { name: 'Apple TV', logo: '/a.png' },
  '119': { name: 'Prime Video', logo: '/p.png' },
  '35': { name: 'Rakuten TV', logo: '/r.png' },
};
const entry = { t: 'abc123', w: { US: { s: [8], r: [2, 35], b: [2] }, GB: { s: [119] } } };
const film = { title: 'Inception', year: 2010 };

describe('WatchSection', () => {
  it('is absent when the site has no where-to-watch data at all', () => {
    const { container } = render(
      <WatchSection film={film} tmdbId={27205} entry={entry} providers={null} country="US" onCountry={() => {}} />,
    );
    expect(container.textContent).toBe('');
  });

  it('groups provider logos by Stream / Rent / Buy; each goes straight to the service when it can', () => {
    render(<WatchSection film={film} tmdbId={27205} entry={entry} providers={providers} country="US" onCountry={() => {}} />);
    expect(screen.getByText('Stream')).toBeTruthy();
    expect(screen.getByText('Rent')).toBeTruthy();
    const netflix = screen.getByRole('link', { name: /Netflix/ });
    expect(netflix.getAttribute('href')).toBe('https://www.netflix.com/search?q=Inception');
    expect(netflix.getAttribute('aria-label')).toBe('Find Inception on Netflix (opens in a new tab)');
    const rakuten = screen.getByRole('link', { name: /Rakuten TV/ });
    expect(rakuten.getAttribute('href')).toBe('https://www.themoviedb.org/movie/27205/watch?locale=US');
    expect(screen.getByText(/JustWatch/)).toBeTruthy();
  });

  it('says so plainly when the film is not offered in that country, and the switcher changes it', () => {
    const onCountry = vi.fn();
    render(<WatchSection film={film} tmdbId={27205} entry={entry} providers={providers} country="IN" onCountry={onCountry} />);
    expect(screen.getByText('Not streaming in India right now.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Netflix/ })).toBeNull();
    fireEvent.change(screen.getByRole('combobox', { name: 'Country' }), { target: { value: 'GB' } });
    expect(onCountry).toHaveBeenCalledWith('GB');
  });

  it('a film with no data anywhere still gets the plain message, never an empty box', () => {
    render(<WatchSection film={film} tmdbId={1} entry={null} providers={providers} country="US" onCountry={() => {}} />);
    expect(screen.getByText('Not streaming in the United States right now.')).toBeTruthy();
  });
});

describe('Trailer', () => {
  it('loads nothing from YouTube until clicked; close and Escape stop playback', () => {
    const { container } = render(<Trailer videoKey="abc123" title="Inception" />);
    expect(container.querySelector('iframe')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Trailer/ }));
    const frame = container.querySelector('iframe')!;
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close trailer' })); // focus doesn't drop to <body>
    expect(frame.getAttribute('src')).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/abc123\?/);
    fireEvent.click(screen.getByRole('button', { name: 'Close trailer' }));
    expect(container.querySelector('iframe')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Trailer/ }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(container.querySelector('iframe')).toBeNull();
  });
});
