/**
 * Campus: the student's own university info (web `routes/Campus.tsx`) and the
 * multi-university campus maps ported from V1.
 *
 * No native map view in 1.0, on purpose: an embedded map needs a native module
 * (react-native-maps or MapLibre) and therefore a new store build, plus tile
 * licensing. The location list below is the accessible baseline the web also
 * provides; every point with coordinates hands off to the platform Maps app
 * (Apple Maps / the Android geo: handler), falling back to OpenStreetMap.
 *
 * The `/campus/universities` endpoints are being ported into the V2 API in
 * parallel; until they ship a 404 renders as a calm error.
 */
import type { CampusItemOut, CampusOut } from '@nelavista/api-client';
import * as React from 'react';
import { Linking, Platform } from 'react-native';

import type { CampusMapOut, CampusUniversityListOut } from '../lib/contracts';
import { useApi } from '../lib/useApi';
import {
  Badge,
  Body,
  Button,
  Card,
  Chips,
  Empty,
  ErrorText,
  H2,
  ListRow,
  Loading,
  Muted,
  Row,
  Screen,
  Section,
  useNav,
} from '../ui';

function humanize(value: string): string {
  const text = value.replace(/[_-]+/g, ' ').trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function osmUrl(lat: number, lng: number): string {
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`;
}

/** Opens the point in the platform Maps app, or OpenStreetMap in the browser. */
async function openInMaps(lat: number, lng: number, title: string): Promise<void> {
  const label = encodeURIComponent(title);
  const native =
    Platform.OS === 'ios'
      ? `http://maps.apple.com/?ll=${lat},${lng}&q=${label}`
      : Platform.OS === 'android'
        ? `geo:${lat},${lng}?q=${lat},${lng}(${label})`
        : null;
  try {
    if (native && (await Linking.canOpenURL(native))) {
      await Linking.openURL(native);
      return;
    }
  } catch {
    // Fall through to the web map.
  }
  await Linking.openURL(osmUrl(lat, lng));
}

type Point = { id: number; title: string; label: string; body?: string | null; latitude?: number | null; longitude?: number | null };

function PointCard({ point, onError }: { point: Point; onError: (message: string) => void }): JSX.Element {
  const { latitude: lat, longitude: lng } = point;
  const hasCoords = typeof lat === 'number' && typeof lng === 'number';
  return (
    <Card>
      <H2>{point.title}</H2>
      <Row>
        <Badge label={point.label} />
      </Row>
      {point.body ? <Body>{point.body}</Body> : null}
      {hasCoords ? (
        <Button
          label="Open in Maps"
          tone="ghost"
          accessibilityHint={`Shows ${point.title} in your maps app`}
          onPress={() =>
            void openInMaps(lat, lng, point.title).catch(() => onError('Could not open a maps app on this device.'))
          }
        />
      ) : null}
    </Card>
  );
}

function fromCampusItem(item: CampusItemOut): Point {
  return {
    id: item.id,
    title: item.title,
    label: humanize(item.kind),
    body: item.body,
    latitude: item.latitude,
    longitude: item.longitude,
  };
}

// ---------------------------------------------------------------------------
// Campus (own university)
// ---------------------------------------------------------------------------

export function CampusScreen(): JSX.Element {
  const nav = useNav();
  const { remote, reload } = useApi<CampusOut>('/me/campus');
  const [error, setError] = React.useState<string | null>(null);

  return (
    <Screen title="Campus" onBack={nav.back} onRefresh={reload}>
      {remote.status === 'loading' ? <Loading /> : null}
      {remote.status === 'error' ? (
        <Empty
          title="Campus info did not load"
          body={remote.message}
          action={<Button label="Try again" tone="ghost" onPress={reload} />}
        />
      ) : null}
      {remote.status === 'ready' ? (
        !remote.data.university ? (
          <>
            <Empty
              title="Add your university"
              body="We do not know your university yet, so there is nothing to show here. Add it in onboarding and this page fills in."
              action={<Button label="Add your university" onPress={() => nav.navigate({ name: 'onboarding' })} />}
            />
            <ListRow
              title="Campus maps"
              subtitle="Browse maps for any university we cover."
              onPress={() => nav.navigate({ name: 'campus-map' })}
            />
          </>
        ) : (
          <>
            <Muted>Information and map points for {remote.data.university.name}.</Muted>
            <Button
              label="Campus maps"
              onPress={() => nav.navigate({ name: 'campus-map', universityId: remote.data.university?.id })}
            />
            <ErrorText message={error} />

            <Section title="Need to know">
              {remote.data.info.length === 0 ? (
                <Muted>Nothing published for your university yet. It can be added without an app update.</Muted>
              ) : (
                remote.data.info.map((item) => (
                  <PointCard key={item.id} point={fromCampusItem(item)} onError={setError} />
                ))
              )}
            </Section>

            <Section title="Find your way">
              {remote.data.map.length === 0 ? (
                <Muted>No map points for your university yet. Campus maps may cover more.</Muted>
              ) : (
                remote.data.map.map((item) => <PointCard key={item.id} point={fromCampusItem(item)} onError={setError} />)
              )}
            </Section>
          </>
        )
      ) : null}
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// Campus maps (any university)
// ---------------------------------------------------------------------------

export function CampusMapScreen({ universityId }: { universityId?: number }): JSX.Element {
  const nav = useNav();
  const universities = useApi<CampusUniversityListOut>('/campus/universities');
  const [picked, setPicked] = React.useState<number | null>(null);
  const [category, setCategory] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const list = universities.remote.status === 'ready' ? universities.remote.data.universities : [];
  const fallback =
    universities.remote.status === 'ready'
      ? (list.find((u) => u.id === universityId)?.id ??
        universities.remote.data.default_university_id ??
        list.find((u) => u.has_map)?.id ??
        list[0]?.id ??
        null)
      : null;
  const selectedId = picked ?? fallback;
  const selected = list.find((u) => u.id === selectedId) ?? null;

  const mapPath =
    selectedId != null
      ? `/campus/universities/${selectedId}/map${category ? `?category=${encodeURIComponent(category)}` : ''}`
      : null;
  const map = useApi<CampusMapOut>(mapPath);

  // Categories stay stable while a filtered request loads.
  const [categories, setCategories] = React.useState<string[]>([]);
  // Display names for category keys, shared with web and admin. A failed read
  // falls back to the humanized key.
  const taxonomy = useApi<{ categories: { key: string; label: string }[] }>('/campus/categories');
  const labelFor = (key: string): string =>
    (taxonomy.remote.status === 'ready' ? taxonomy.remote.data.categories.find((c) => c.key === key)?.label : null) ??
    humanize(key);
  React.useEffect(() => {
    if (map.remote.status === 'ready' && category === null) setCategories(map.remote.data.categories);
  }, [map.remote, category]);

  function pick(value: string | null): void {
    if (value === null) return;
    setPicked(Number(value));
    setCategory(null);
    setCategories([]);
    setError(null);
  }

  function reload(): void {
    universities.reload();
    if (mapPath) map.reload();
  }

  return (
    <Screen title="Campus maps" onBack={nav.back} onRefresh={reload}>
      {universities.remote.status === 'loading' ? <Loading /> : null}
      {universities.remote.status === 'error' ? (
        <Empty
          title="Campus maps did not load"
          body={universities.remote.message}
          action={<Button label="Try again" tone="ghost" onPress={universities.reload} />}
        />
      ) : null}
      {universities.remote.status === 'ready' && list.length === 0 ? (
        <Empty
          title="No campus maps yet"
          body="Maps are added university by university. Your campus page still lists the points we have."
          action={<Button label="Open your campus page" onPress={() => nav.navigate({ name: 'campus' })} />}
        />
      ) : null}

      {list.length > 0 ? (
        <>
          <Muted>Choose a university</Muted>
          <Chips
            options={list.map((u) => ({
              value: String(u.id),
              label: `${u.short_name ?? u.name}${u.has_map ? '' : ' (no map yet)'}`,
            }))}
            value={selectedId != null ? String(selectedId) : null}
            onChange={pick}
            allLabel={null}
          />
          {selected ? (
            <Muted>
              {selected.name} · {selected.location_count} {selected.location_count === 1 ? 'place' : 'places'}
            </Muted>
          ) : null}
        </>
      ) : null}

      {mapPath && map.remote.status === 'loading' ? <Loading /> : null}
      {map.remote.status === 'error' && mapPath ? (
        <Empty
          title="This map did not load"
          body={map.remote.message}
          action={<Button label="Try again" tone="ghost" onPress={map.reload} />}
        />
      ) : null}
      {map.remote.status === 'ready' && mapPath ? (
        <>
          {categories.length > 0 ? (
            <Chips
              options={categories.map((value) => ({ value, label: labelFor(value) }))}
              value={category}
              onChange={setCategory}
              allLabel="All places"
            />
          ) : null}
          <ErrorText message={error} />
          {map.remote.data.locations.length === 0 ? (
            <Empty
              title={category ? 'Nothing in this category' : 'No places on this map yet'}
              body={category ? 'Try another category.' : 'Places are added as data, without an app update.'}
              action={
                category ? <Button label="Show all places" tone="ghost" onPress={() => setCategory(null)} /> : undefined
              }
            />
          ) : (
            map.remote.data.locations.map((location) => (
              <PointCard
                key={location.id}
                point={{ ...location, label: labelFor(location.category) }}
                onError={setError}
              />
            ))
          )}
          <Muted>{map.remote.data.map?.tile_attribution || 'Map data © OpenStreetMap contributors'}</Muted>
        </>
      ) : null}
    </Screen>
  );
}
