// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('leaflet', () => {
  const chain = () => ({ addTo: () => chain(), bindPopup: () => chain() });
  return {
    default: {
      map: () => ({ fitBounds: vi.fn(), remove: vi.fn(), setView: vi.fn() }),
      tileLayer: chain,
      circleMarker: chain,
      latLngBounds: () => ({}),
    },
  };
});
vi.mock('leaflet/dist/leaflet.css', () => ({}));

const { LocationsSection } = await import('./LocationsMap');

afterEach(cleanup);

describe('LocationsSection', () => {
  it('FilmPanel omits locations section when no entries', () => {
    const { container } = render(<LocationsSection locs={[]} />);
    expect(container.firstChild).toBeNull();
    expect(screen.queryByText(/Filming locations/i)).toBeNull();
  });

  it('renders the section and place names when there are pins', () => {
    render(
      <LocationsSection
        locs={[
          { name: 'Sydney', lat: -33.87, lon: 151.21 },
          { name: 'San Francisco', lat: 37.77, lon: -122.42 },
        ]}
      />,
    );
    expect(screen.getByRole('heading', { name: /Filming locations/i })).toBeTruthy();
    expect(screen.getByText(/Sydney/)).toBeTruthy();
    expect(screen.getByText(/San Francisco/)).toBeTruthy();
  });
});
