/**
 * Campus map wiring: the picker opens on the student's own university, the list
 * and its category filter work on their own, and switching university loads that
 * school's map. Leaflet itself is replaced: jsdom has no layout, and the list is
 * the surface under test.
 */
import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Campus } from './Campus';

vi.mock('./CampusLeafletMap', () => ({
  default: ({ locations }: { locations: Array<{ id: number }> }) => (
    <div data-testid="leaflet-map">{`map with ${locations.length} markers`}</div>
  ),
}));

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

async function waitFor(assertion: () => void, timeoutMs = 1500): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try {
      assertion();
      return;
    } catch (err) {
      if (Date.now() > deadline) throw err;
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
      });
    }
  }
}

function render(element: ReactElement): { root: Root; container: HTMLElement } {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(<MemoryRouter>{element}</MemoryRouter>);
  });
  return { root, container };
}

const abujaMap = {
  university: { id: 2, name: 'University of Abuja' },
  map: {
    center_lat: 8.978506,
    center_lng: 7.179237,
    zoom: 16,
    bounds: { south: 8.974, west: 7.174, north: 8.983, east: 7.185 },
    tile_attribution: '© OpenStreetMap contributors',
  },
  categories: ['faculty', 'hostel'],
  locations: [
    { id: 1, title: 'Faculty of Science', category: 'faculty', body: null, latitude: 8.9816, longitude: 7.1782 },
    { id: 2, title: 'Faculty of Law', category: 'faculty', body: null, latitude: 8.9756, longitude: 7.1806 },
    { id: 3, title: 'Female Hostel', category: 'hostel', body: 'South of the core.', latitude: 8.9752, longitude: 7.1767 },
  ],
};

const lasuMap = {
  university: { id: 1, name: 'Lagos State University' },
  map: null,
  categories: ['library'],
  locations: [{ id: 9, title: 'Notice board', category: 'library', body: null, latitude: null, longitude: null }],
};

describe('Campus map', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/campus/universities')) {
        return Promise.resolve(
          jsonResponse(200, {
            universities: [
              { id: 2, name: 'University of Abuja', short_name: 'UniAbuja', has_map: true, location_count: 3 },
              { id: 1, name: 'Lagos State University', short_name: 'LASU', has_map: false, location_count: 1 },
            ],
            default_university_id: 2,
          }),
        );
      }
      if (url.endsWith('/me/campus')) {
        return Promise.resolve(
          jsonResponse(200, {
            university: { id: 2, name: 'University of Abuja', slug: 'university-of-abuja' },
            info: [{ id: 50, kind: 'info', title: 'Library hours', body: 'Open until 10pm.' }],
            map: [],
          }),
        );
      }
      if (url.endsWith('/campus/categories')) {
        return Promise.resolve(
          jsonResponse(200, {
            categories: [
              { key: 'faculty', label: 'Faculties', color: '#2f5bd3' },
              { key: 'hostel', label: 'Hostels', color: '#4b5a8a' },
              { key: 'library', label: 'Libraries', color: '#9a4b12' },
            ],
          }),
        );
      }
      if (url.endsWith('/campus/universities/2/map')) return Promise.resolve(jsonResponse(200, abujaMap));
      if (url.endsWith('/campus/universities/1/map')) return Promise.resolve(jsonResponse(200, lasuMap));
      return Promise.resolve(jsonResponse(404, { error: { code: 'not_found', message: 'No route' } }));
    });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('opens on the own university, lists places and filters them by category', async () => {
    const { root, container } = render(<Campus />);

    await waitFor(() => expect(container.textContent).toContain('Female Hostel'));
    const text = container.textContent ?? '';
    expect(text).toContain('Library hours');
    expect(text).toContain('3 places');
    expect(text).toContain('OpenStreetMap contributors');
    await waitFor(() => expect(container.querySelector('[data-testid="leaflet-map"]')).not.toBeNull());

    const selects = container.querySelectorAll('select');
    const university = selects[0] as HTMLSelectElement;
    const show = selects[1] as HTMLSelectElement;
    expect(university.value).toBe('2');
    expect([...show.options].map((o) => o.textContent)).toEqual([
      'All places (3)',
      'Faculties (2)',
      'Hostels (1)',
    ]);

    act(() => {
      show.value = 'hostel';
      show.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await waitFor(() => expect(container.textContent).toContain('1 place in Hostels'));
    expect(container.textContent).not.toContain('Faculty of Science');
    expect(container.textContent).toContain('map with 1 markers');

    act(() => root.unmount());
  });

  it('switches university and keeps the list when there is no map', async () => {
    const { root, container } = render(<Campus />);
    await waitFor(() => expect(container.textContent).toContain('Female Hostel'));

    const university = container.querySelector('select') as HTMLSelectElement;
    act(() => {
      university.value = '1';
      university.dispatchEvent(new Event('change', { bubbles: true }));
    });

    await waitFor(() => expect(container.textContent).toContain('Notice board'));
    expect(container.querySelector('[data-testid="leaflet-map"]')).toBeNull();
    expect(container.textContent).not.toContain('Show on map');
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/campus/universities/1/map'))).toBe(true);

    act(() => root.unmount());
  });
});
