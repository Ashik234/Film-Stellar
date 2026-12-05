import { useEffect, useRef } from 'react';
import type { Loc } from '../data/types';

export const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/** Mini map of filming locations. Renders nothing at all when there are none. */
export function LocationsSection({ locs }: { locs: Loc[] }) {
  if (locs.length === 0) return null;
  return (
    <section className="locations">
      <h3 className="section-title">Filming locations</h3>
      <LocationsMap locs={locs} />
      <p className="loc-names">{locs.map((l) => l.name).join(' · ')}</p>
      <p className="loc-credit muted">From Wikidata</p>
    </section>
  );
}

function LocationsMap({ locs }: { locs: Loc[] }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let map: { remove(): void } | null = null;
    let cancelled = false;
    // Leaflet (~40 KB gz) is fetched only when a film with locations is opened.
    Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')]).then(([mod]) => {
      if (cancelled || !ref.current) return;
      const L = mod.default;
      const m = L.map(ref.current, { scrollWheelZoom: false, attributionControl: true, zoomControl: true });
      L.tileLayer(OSM_TILES, { attribution: OSM_ATTRIBUTION, maxZoom: 18 }).addTo(m);
      for (const l of locs) {
        L.circleMarker([l.lat, l.lon], { radius: 6, color: '#d9b56a', weight: 2, fillColor: '#ffe2a0', fillOpacity: 0.85 })
          .addTo(m)
          .bindPopup(l.name);
      }
      if (locs.length === 1) m.setView([locs[0].lat, locs[0].lon], 8);
      else m.fitBounds(L.latLngBounds(locs.map((l) => [l.lat, l.lon] as [number, number])), { padding: [24, 24], maxZoom: 10 });
      map = m;
    });
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [locs]);

  return <div ref={ref} className="loc-map" role="region" aria-label="Map of filming locations" />;
}
