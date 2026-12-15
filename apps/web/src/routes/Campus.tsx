/**
 * Campus (B5): a light utility reachable from both paths (PRD §2).
 *
 * Choose a university, then its map (V1's multi-university campus map). The
 * picker opens on the student's own university; any mapped school can be chosen.
 * The live map is Leaflet over OpenStreetMap, lazy-loaded so it never weighs on
 * the first load. The list of places with its category filter is the primary,
 * accessible surface: it works without the map (no coordinates, map failed to
 * load, screen reader). University information for the student's own school is
 * shown above the map, as before.
 */
import type {
  CampusCategoryListOut,
  CampusItemOut,
  CampusMapLocationOut,
  CampusMapOut,
  CampusOut,
  CampusUniversityListOut,
} from '@nelavista/api-client';
import {
  Badge,
  Banner,
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  Panel,
  Select,
  Skeleton,
} from '@nelavista/ui';
import { MapPin, Navigation } from 'lucide-react';
import * as React from 'react';
import { Link } from 'react-router-dom';

import { EMPTY_IMAGES } from '../lib/empty-images';
import { ApiError, http } from '../lib/http';

const CampusLeafletMap = React.lazy(() => import('./CampusLeafletMap'));

function osmUrl(lat: number, lon: number): string {
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=18/${lat}/${lon}`;
}

function hasPoint(item: { latitude?: number | null; longitude?: number | null }): boolean {
  return (
    item.latitude !== null &&
    item.latitude !== undefined &&
    item.longitude !== null &&
    item.longitude !== undefined
  );
}

function prettyKey(key: string): string {
  const words = key.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Keeps the page usable when the map chunk or its tiles fail: the list still works. */
class MapBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override render(): React.ReactNode {
    if (this.state.failed) {
      return (
        <Banner tone="warning">
          <p>The map could not load. Every place is still in the list below.</p>
        </Banner>
      );
    }
    return this.props.children;
  }
}

function InfoList({ items }: { items: CampusItemOut[] }): JSX.Element {
  return (
    <ul className="nv-list nv-list--ruled">
      {items.map((item) => (
        <li key={item.id}>
          <p className="nv-h4">{item.title}</p>
          {item.body ? <p className="nv-muted">{item.body}</p> : null}
        </li>
      ))}
    </ul>
  );
}

function LocationList({
  locations,
  labels,
  canFocus,
  onFocus,
}: {
  locations: CampusMapLocationOut[];
  labels: Record<string, string>;
  canFocus: boolean;
  onFocus: (id: number) => void;
}): JSX.Element {
  return (
    <ul className="nv-list nv-list--ruled" aria-label="Places">
      {locations.map((location) => {
        const located = hasPoint(location);
        return (
          <li key={location.id}>
            <div className="nv-row nv-row--between" style={{ alignItems: 'flex-start' }}>
              <div style={{ minWidth: 0 }}>
                <p className="nv-h4">{location.title}</p>
                <Badge tone="neutral">{labels[location.category] ?? prettyKey(location.category)}</Badge>
                {location.body ? <p className="nv-muted">{location.body}</p> : null}
              </div>
              {located ? (
                <div className="nv-row" style={{ flexShrink: 0 }}>
                  {canFocus ? (
                    <Button size="sm" type="button" variant="ghost" onClick={() => onFocus(location.id)}>
                      <MapPin aria-hidden="true" size={14} />
                      Show on map
                      <span className="nv-sr-only">: {location.title}</span>
                    </Button>
                  ) : null}
                  <a
                    className="nv-button nv-button--ghost nv-button--sm"
                    href={osmUrl(location.latitude as number, location.longitude as number)}
                    rel="noreferrer noopener"
                    target="_blank"
                  >
                    <Navigation aria-hidden="true" size={14} />
                    OpenStreetMap
                    <span className="nv-sr-only">: {location.title} (opens in a new tab)</span>
                  </a>
                </div>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

type Load<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error'; message: string };

export function Campus(): JSX.Element {
  const [universities, setUniversities] = React.useState<Load<CampusUniversityListOut>>({
    status: 'loading',
  });
  const [own, setOwn] = React.useState<CampusOut | null>(null);
  const [categories, setCategories] = React.useState<CampusCategoryListOut | null>(null);
  const [attempt, setAttempt] = React.useState(0);

  const [universityId, setUniversityId] = React.useState<number | null>(null);
  const [map, setMap] = React.useState<Load<CampusMapOut> | null>(null);
  const [mapAttempt, setMapAttempt] = React.useState(0);
  const [category, setCategory] = React.useState('all');
  const [focusedId, setFocusedId] = React.useState<number | null>(null);
  const mapRegion = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    setUniversities({ status: 'loading' });
    void (async () => {
      try {
        const [list, mine, taxonomy] = await Promise.all([
          http.get<CampusUniversityListOut>('/campus/universities'),
          // The two extras are helpful, not required: a failure leaves the map usable.
          http.get<CampusOut>('/me/campus').catch(() => null),
          http.get<CampusCategoryListOut>('/campus/categories').catch(() => null),
        ]);
        if (cancelled) return;
        setOwn(mine);
        setCategories(taxonomy);
        setUniversities({ status: 'ready', data: list });
        setUniversityId(
          (current) => current ?? list.default_university_id ?? list.universities[0]?.id ?? null,
        );
      } catch (err) {
        if (cancelled) return;
        setUniversities({
          status: 'error',
          message: err instanceof ApiError ? err.message : 'Could not load campus maps.',
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  React.useEffect(() => {
    if (universityId === null) return undefined;
    let cancelled = false;
    setMap({ status: 'loading' });
    setCategory('all');
    setFocusedId(null);
    void (async () => {
      try {
        const data = await http.get<CampusMapOut>(`/campus/universities/${universityId}/map`);
        if (!cancelled) setMap({ status: 'ready', data });
      } catch (err) {
        if (cancelled) return;
        setMap({
          status: 'error',
          message: err instanceof ApiError ? err.message : 'Could not load this campus map.',
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [universityId, mapAttempt]);

  const labels = React.useMemo(() => {
    const out: Record<string, string> = {};
    for (const row of categories?.categories ?? []) out[row.key] = row.label;
    return out;
  }, [categories]);
  const colors = React.useMemo(() => {
    const out: Record<string, string> = {};
    for (const row of categories?.categories ?? []) out[row.key] = row.color;
    return out;
  }, [categories]);

  const mapData = map?.status === 'ready' ? map.data : null;
  const visible = React.useMemo(
    () =>
      mapData ? mapData.locations.filter((row) => category === 'all' || row.category === category) : [],
    [mapData, category],
  );

  function focus(id: number): void {
    setFocusedId(id);
    mapRegion.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  }

  if (universities.status === 'loading') {
    return (
      <div className="nv-stack" aria-busy="true" aria-label="Loading campus maps">
        <Skeleton height="2rem" width="50%" />
        <Skeleton lines={3} />
        <Skeleton lines={3} />
      </div>
    );
  }

  if (universities.status === 'error') {
    return (
      <div className="nv-stack">
        <PageHeader eyebrow="Campus" title="Campus" />
        <ErrorState
          body={universities.message}
          action={
            <Button size="sm" type="button" variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </Button>
          }
        />
      </div>
    );
  }

  const list = universities.data.universities;
  const selected = list.find((row) => row.id === universityId) ?? null;
  const ownName = own?.university?.name ?? null;
  const counts = new Map<string, number>();
  for (const row of mapData?.locations ?? []) counts.set(row.category, (counts.get(row.category) ?? 0) + 1);
  const categoryOptions = [
    { value: 'all', label: `All places (${mapData?.locations.length ?? 0})` },
    ...(mapData?.categories ?? []).map((key) => ({
      value: key,
      label: `${labels[key] ?? prettyKey(key)} (${counts.get(key) ?? 0})`,
    })),
  ];

  return (
    <div className="nv-stack">
      <PageHeader
        eyebrow="Campus"
        title="Campus map"
        description="Choose a university to find faculties, libraries, hostels and more on its campus."
        actions={ownName ? <Badge tone="info">{ownName}</Badge> : null}
      />

      {!own?.university ? (
        <Banner
          tone="info"
          actions={
            <Link className="nv-button nv-button--secondary nv-button--sm" to="/onboarding">
              Add your university
            </Link>
          }
        >
          <p>Add your university and this page opens on your own campus, with its information.</p>
        </Banner>
      ) : null}

      {own?.university && own.info.length > 0 ? (
        <Panel title="Need to know">
          <InfoList items={own.info} />
        </Panel>
      ) : null}

      {list.length === 0 ? (
        <EmptyState
          body="No university has a campus map yet. Maps are data, so they appear here without an app update."
          icon={MapPin}
          image={EMPTY_IMAGES.campus}
          title="No campus maps yet"
        />
      ) : (
        <Panel title="Find your way">
          <div className="nv-grid--2">
            <Select
              label="University"
              options={list.map((row) => ({
                value: String(row.id),
                label: `${row.name}${row.short_name ? ` (${row.short_name})` : ''}${
                  row.id === universities.data.default_university_id ? ' - your university' : ''
                }`,
              }))}
              value={universityId === null ? '' : String(universityId)}
              onChange={(event) => setUniversityId(Number(event.target.value))}
            />
            <Select
              disabled={!mapData || mapData.locations.length === 0}
              label="Show"
              options={categoryOptions}
              value={category}
              onChange={(event) => {
                setCategory(event.target.value);
                setFocusedId(null);
              }}
            />
          </div>

          {map?.status === 'loading' ? <Skeleton height="16rem" /> : null}
          {map?.status === 'error' ? (
            <ErrorState
              body={map.message}
              action={
                <Button size="sm" type="button" variant="secondary" onClick={() => setMapAttempt((n) => n + 1)}>
                  Try again
                </Button>
              }
            />
          ) : null}

          {mapData ? (
            <div className="nv-stack">
              {mapData.map ? (
                <div ref={mapRegion}>
                  <MapBoundary key={mapData.university.id}>
                    <React.Suspense fallback={<Skeleton height="16rem" />}>
                      <CampusLeafletMap
                        colors={colors}
                        focusedId={focusedId}
                        labels={labels}
                        locations={visible}
                        universityName={mapData.university.name}
                        view={mapData.map}
                      />
                    </React.Suspense>
                  </MapBoundary>
                  <p className="nv-meta">
                    Map data{' '}
                    <a href="https://www.openstreetmap.org/copyright" rel="noreferrer noopener" target="_blank">
                      {mapData.map.tile_attribution}
                    </a>
                    .
                  </p>
                </div>
              ) : null}

              {mapData.locations.length === 0 ? (
                <EmptyState
                  body={`${selected?.name ?? 'This university'} isn't mapped yet. Choose another university above.`}
                  icon={MapPin}
                  title="No places yet"
                />
              ) : (
                <>
                  <p aria-live="polite" className="nv-meta">
                    {visible.length === 1 ? '1 place' : `${visible.length} places`}
                    {category === 'all' ? '' : ` in ${labels[category] ?? prettyKey(category)}`}
                  </p>
                  <LocationList
                    canFocus={Boolean(mapData.map)}
                    labels={labels}
                    locations={visible}
                    onFocus={focus}
                  />
                </>
              )}
            </div>
          ) : null}
        </Panel>
      )}
    </div>
  );
}
