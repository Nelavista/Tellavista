/**
 * The live campus map: Leaflet over OpenStreetMap tiles.
 *
 * Loaded on demand by `Campus.tsx` (React.lazy), so Leaflet and its stylesheet are
 * never part of the first load. Points are circle markers coloured by category:
 * no marker images, so nothing depends on how the bundler resolves Leaflet's
 * default icon files. The list below the map is the accessible surface and holds
 * every place; the map is a visual aid on top of it.
 */
import 'leaflet/dist/leaflet.css';

import type { CampusMapLocationOut, CampusMapViewOut } from '@nelavista/api-client';
import L from 'leaflet';
import * as React from 'react';

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_CREDIT = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const FALLBACK_COLOR = '#4a5160';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export type CampusLeafletMapProps = {
  view: CampusMapViewOut;
  locations: CampusMapLocationOut[];
  colors: Record<string, string>;
  labels: Record<string, string>;
  focusedId: number | null;
  universityName: string;
};

export default function CampusLeafletMap({
  view,
  locations,
  colors,
  labels,
  focusedId,
  universityName,
}: CampusLeafletMapProps): JSX.Element {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const mapRef = React.useRef<L.Map | null>(null);
  const layerRef = React.useRef<L.LayerGroup | null>(null);
  const markersRef = React.useRef(new Map<number, L.CircleMarker>());

  // One map per view. A new university gives a new view object and a fresh map.
  React.useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    const map = L.map(container, { scrollWheelZoom: false });
    L.tileLayer(TILE_URL, {
      maxZoom: 19,
      attribution: OSM_CREDIT,
    }).addTo(map);
    if (view.bounds) {
      const { south, west, north, east } = view.bounds;
      map.fitBounds(
        [
          [south, west],
          [north, east],
        ],
        { padding: [24, 24], maxZoom: view.zoom },
      );
    } else {
      map.setView([view.center_lat, view.center_lng], view.zoom);
    }
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
      markersRef.current.clear();
    };
  }, [view]);

  React.useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    layer.clearLayers();
    markersRef.current.clear();
    for (const location of locations) {
      if (location.latitude === null || location.latitude === undefined) continue;
      if (location.longitude === null || location.longitude === undefined) continue;
      const color = colors[location.category] ?? FALLBACK_COLOR;
      const marker = L.circleMarker([location.latitude, location.longitude], {
        radius: 8,
        color: '#ffffff',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.95,
      });
      const label = labels[location.category] ?? location.category;
      const body = location.body ? `<p>${escapeHtml(location.body)}</p>` : '';
      marker.bindPopup(
        `<strong>${escapeHtml(location.title)}</strong><br><span>${escapeHtml(label)}</span>${body}`,
      );
      marker.bindTooltip(escapeHtml(location.title));
      marker.addTo(layer);
      markersRef.current.set(location.id, marker);
    }
  }, [locations, colors, labels, view]);

  React.useEffect(() => {
    if (focusedId === null) return;
    const marker = markersRef.current.get(focusedId);
    const map = mapRef.current;
    if (!marker || !map) return;
    map.setView(marker.getLatLng(), Math.max(map.getZoom(), 17));
    marker.openPopup();
  }, [focusedId]);

  return (
    <div
      ref={containerRef}
      aria-label={`Map of ${universityName}. Every place on it is also in the list below.`}
      className="nv-campus-map"
      role="region"
      style={{ height: 'min(60vh, 28rem)', width: '100%', borderRadius: 'var(--nv-radius-md, 12px)' }}
    />
  );
}
