/**
 * Campus maps: per-university map settings, places and information.
 *
 * Choose a university, then set its map view (centre, zoom, optional bounds) and
 * publish, edit, hide or delete its places and information items. Every write is
 * permission-gated and audited by the API. The record is the API's live set,
 * including hidden rows, so a reload never hides what was published.
 */
import type {
  CampusAdminItemOut,
  CampusAdminListOut,
  CampusCategoryListOut,
  CampusCreatedOut,
  CampusMapConfigListOut,
  CampusMapConfigOut,
  UniversityOut,
} from '@nelavista/api-client';
import {
  Badge,
  Banner,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Field,
  PageHeader,
  Panel,
  Select,
  Skeleton,
  Textarea,
} from '@nelavista/ui';
import { Building2, Map as MapIcon, MapPin, Plus } from 'lucide-react';
import * as React from 'react';

import { ApiError, http } from '../lib/http';
import { when } from '../lib/format';
import { useResource } from '../lib/resource';

const KINDS = [
  { value: 'map', label: 'Map point' },
  { value: 'info', label: 'Information' },
  { value: 'building', label: 'Building' },
  { value: 'library', label: 'Library' },
  { value: 'hall', label: 'Hall' },
  { value: 'department', label: 'Department' },
  { value: 'hostel', label: 'Hostel' },
  { value: 'food', label: 'Food' },
];

const MAP_KINDS = new Set(['building', 'library', 'hall', 'department', 'hostel', 'food', 'map']);

function coordinate(raw: string, limit: number): number | null | 'invalid' {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || Math.abs(value) > limit) return 'invalid';
  return value;
}

function coordinateLabel(latitude: number | null | undefined, longitude: number | null | undefined): string {
  if (latitude === null || latitude === undefined || longitude === null || longitude === undefined) {
    return 'No map point';
  }
  return `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
}

function text(value: number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value);
}

type MapForm = {
  centerLat: string;
  centerLng: string;
  zoom: string;
  south: string;
  west: string;
  north: string;
  east: string;
};

const EMPTY_MAP_FORM: MapForm = { centerLat: '', centerLng: '', zoom: '16', south: '', west: '', north: '', east: '' };

function mapForm(config: CampusMapConfigOut | null): MapForm {
  if (!config) return EMPTY_MAP_FORM;
  return {
    centerLat: text(config.center_lat),
    centerLng: text(config.center_lng),
    zoom: String(config.zoom),
    south: text(config.bounds?.south),
    west: text(config.bounds?.west),
    north: text(config.bounds?.north),
    east: text(config.bounds?.east),
  };
}

function MapSettings({
  universityId,
  universityName,
  config,
  onSaved,
}: {
  universityId: number;
  universityName: string;
  config: CampusMapConfigOut | null;
  onSaved: () => void;
}): JSX.Element {
  const [form, setForm] = React.useState<MapForm>(() => mapForm(config));
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [note, setNote] = React.useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = React.useState(false);

  React.useEffect(() => {
    setForm(mapForm(config));
    setError(null);
    setNote(null);
  }, [config, universityId]);

  function set<K extends keyof MapForm>(key: K): (event: React.ChangeEvent<HTMLInputElement>) => void {
    return (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  }

  async function save(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setNote(null);
    const lat = coordinate(form.centerLat, 90);
    const lng = coordinate(form.centerLng, 180);
    if (lat === null || lat === 'invalid' || lng === null || lng === 'invalid') {
      setError('Give the map centre as latitude -90 to 90 and longitude -180 to 180.');
      return;
    }
    const zoom = Number(form.zoom);
    if (!Number.isInteger(zoom) || zoom < 1 || zoom > 19) {
      setError('Zoom must be a whole number from 1 to 19.');
      return;
    }
    const edges = [
      coordinate(form.south, 90),
      coordinate(form.west, 180),
      coordinate(form.north, 90),
      coordinate(form.east, 180),
    ];
    const given = edges.filter((edge) => edge !== null);
    if (edges.includes('invalid')) {
      setError('Bounds must be decimal degrees.');
      return;
    }
    if (given.length !== 0 && given.length !== 4) {
      setError('Give all four bounds, or none to fit the map to its places.');
      return;
    }
    let bounds: { south: number; west: number; north: number; east: number } | null = null;
    if (given.length === 4) {
      const [south, west, north, east] = edges as [number, number, number, number];
      if (south >= north || west >= east) {
        setError('Bounds need south below north and west below east.');
        return;
      }
      bounds = { south, west, north, east };
    }
    setBusy(true);
    try {
      await http.put<CampusMapConfigOut>(`/ops/campus/maps/${universityId}`, {
        center_lat: lat,
        center_lng: lng,
        zoom,
        bounds,
      });
      setNote(`Saved the map settings for ${universityName}.`);
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'The map settings could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await http.del(`/ops/campus/maps/${universityId}`);
      setConfirmRemove(false);
      setNote(`Removed the map settings. ${universityName}'s map now fits its places.`);
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'The map settings could not be removed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel
      title="Map settings"
      actions={<Badge tone={config ? 'success' : 'neutral'}>{config ? 'Configured' : 'Fits its places'}</Badge>}
    >
      <form className="nv-stack" onSubmit={(event) => void save(event)}>
        <p className="nv-meta">
          Where the map opens. Without settings, a university with located places still gets a map fitted to
          them. Students see OpenStreetMap tiles.
        </p>
        <div className="nv-grid--2">
          <Field
            inputMode="decimal"
            label="Centre latitude"
            placeholder="8.978506"
            value={form.centerLat}
            onChange={set('centerLat')}
          />
          <Field
            inputMode="decimal"
            label="Centre longitude"
            placeholder="7.179237"
            value={form.centerLng}
            onChange={set('centerLng')}
          />
        </div>
        <Field hint="1 (world) to 19 (building). Campuses open well at 16." inputMode="numeric" label="Zoom" value={form.zoom} onChange={set('zoom')} />
        <div className="nv-grid--2">
          <Field hint="Optional bounds: all four or none." inputMode="decimal" label="South" value={form.south} onChange={set('south')} />
          <Field inputMode="decimal" label="North" value={form.north} onChange={set('north')} />
          <Field inputMode="decimal" label="West" value={form.west} onChange={set('west')} />
          <Field inputMode="decimal" label="East" value={form.east} onChange={set('east')} />
        </div>
        {error ? (
          <Banner tone="danger">
            <p>{error}</p>
          </Banner>
        ) : null}
        {note ? (
          <Banner tone="success">
            <p>{note}</p>
          </Banner>
        ) : null}
        <div className="nv-row nv-row--between">
          {config ? (
            <Button disabled={busy} type="button" variant="ghost" onClick={() => setConfirmRemove(true)}>
              Remove settings
            </Button>
          ) : (
            <span />
          )}
          <Button disabled={busy} type="submit">
            <MapIcon aria-hidden="true" size={15} />
            {busy ? 'Saving...' : 'Save map settings'}
          </Button>
        </div>
      </form>
      <ConfirmDialog
        body={`${universityName}'s places stay published; the map will fit them instead.`}
        busy={busy}
        confirmLabel="Remove settings"
        open={confirmRemove}
        title="Remove the map settings?"
        tone="danger"
        onCancel={() => setConfirmRemove(false)}
        onConfirm={() => void remove()}
      />
    </Panel>
  );
}

export function Campus(): JSX.Element {
  const universities = useResource<UniversityOut[]>('/onboarding/universities');
  const maps = useResource<CampusMapConfigListOut>('/ops/campus/maps');
  const taxonomy = useResource<CampusCategoryListOut>('/campus/categories');

  const [universityId, setUniversityId] = React.useState('');
  const campus = useResource<CampusAdminListOut>(
    universityId ? `/ops/campus?university_id=${universityId}&limit=500` : null,
  );

  const [editing, setEditing] = React.useState<CampusAdminItemOut | null>(null);
  const [kind, setKind] = React.useState('map');
  const [category, setCategory] = React.useState('');
  const [title, setTitle] = React.useState('');
  const [body, setBody] = React.useState('');
  const [latitude, setLatitude] = React.useState('');
  const [longitude, setLongitude] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [note, setNote] = React.useState<string | null>(null);
  const [deleting, setDeleting] = React.useState<CampusAdminItemOut | null>(null);

  const sorted = React.useMemo(
    () =>
      universities.resource.status === 'ready'
        ? [...universities.resource.data].sort((a, b) => a.name.localeCompare(b.name))
        : [],
    [universities.resource],
  );
  const options = [
    { value: '', label: 'Choose a university' },
    ...sorted.map((row) => ({ value: String(row.id), label: row.name })),
  ];
  const categoryOptions = [
    { value: '', label: 'From the title (automatic)' },
    ...(taxonomy.resource.status === 'ready'
      ? taxonomy.resource.data.categories.map((row) => ({ value: row.key, label: row.label }))
      : []),
  ];
  const categoryLabel = (key: string | null | undefined): string => {
    if (!key) return '';
    if (taxonomy.resource.status !== 'ready') return key;
    return taxonomy.resource.data.categories.find((row) => row.key === key)?.label ?? key;
  };

  const selected = sorted.find((row) => String(row.id) === universityId) ?? null;
  const config =
    maps.resource.status === 'ready'
      ? (maps.resource.data.maps.find((row) => String(row.university_id) === universityId) ?? null)
      : null;
  const items = campus.resource.status === 'ready' ? campus.resource.data.items : [];

  function resetForm(): void {
    setEditing(null);
    setKind('map');
    setCategory('');
    setTitle('');
    setBody('');
    setLatitude('');
    setLongitude('');
  }

  function startEdit(row: CampusAdminItemOut): void {
    setEditing(row);
    setKind(row.kind);
    setCategory(row.category ?? '');
    setTitle(row.title);
    setBody(row.body);
    setLatitude(text(row.latitude));
    setLongitude(text(row.longitude));
    setError(null);
    setNote(null);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setNote(null);
    if (!universityId) {
      setError('Choose the university this item belongs to.');
      return;
    }
    if (title.trim().length < 2) {
      setError('Give the item a title.');
      return;
    }
    const lat = coordinate(latitude, 90);
    const lng = coordinate(longitude, 180);
    if (lat === 'invalid') {
      setError('Latitude must be a number between -90 and 90.');
      return;
    }
    if (lng === 'invalid') {
      setError('Longitude must be a number between -180 and 180.');
      return;
    }
    if ((lat === null) !== (lng === null)) {
      setError('Give both coordinates, or neither.');
      return;
    }
    const isMap = MAP_KINDS.has(kind);
    const payload = {
      kind,
      title: title.trim(),
      body: body.trim(),
      category: isMap && category ? category : null,
      latitude_micro: lat === null ? null : Math.round(lat * 1_000_000),
      longitude_micro: lng === null ? null : Math.round(lng * 1_000_000),
    };
    setBusy(true);
    try {
      if (editing) {
        const saved = await http.patch<CampusAdminItemOut>(`/ops/campus/${editing.id}`, payload);
        setNote(`Saved ${saved.title}.`);
      } else {
        const created = await http.post<CampusCreatedOut>('/ops/campus', {
          ...payload,
          university_id: Number(universityId),
        });
        setNote(`Published ${created.title} for ${selected?.name ?? 'the university'}. Campus item #${created.id}.`);
      }
      resetForm();
      campus.reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'That item could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  async function togglePublished(row: CampusAdminItemOut): Promise<void> {
    setError(null);
    try {
      await http.patch<CampusAdminItemOut>(`/ops/campus/${row.id}`, { is_published: !row.is_published });
      campus.reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'That item could not be changed.');
    }
  }

  async function confirmDelete(): Promise<void> {
    if (!deleting) return;
    setBusy(true);
    try {
      await http.del(`/ops/campus/${deleting.id}`);
      if (editing?.id === deleting.id) resetForm();
      setNote(`Deleted ${deleting.title}.`);
      setDeleting(null);
      campus.reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'That item could not be deleted.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="nv-stack">
      <PageHeader
        eyebrow="Configure"
        title="Campus"
        description="Choose a university, set where its campus map opens, then publish its places and information."
      />

      <Panel title="University">
        {universities.resource.status === 'loading' ? <Skeleton lines={1} /> : null}
        {universities.resource.status === 'error' ? (
          <ErrorState
            body={universities.resource.message}
            action={
              <Button size="sm" type="button" variant="secondary" onClick={universities.reload}>
                Try again
              </Button>
            }
          />
        ) : null}
        {universities.resource.status === 'ready' && sorted.length === 0 ? (
          <EmptyState
            body="No university is loaded, so there is nothing to attach a campus map to. Import or seed the university directory first."
            icon={Building2}
            title="No universities available"
          />
        ) : null}
        {sorted.length > 0 ? (
          <div style={{ maxWidth: '28rem' }}>
            <Select
              label="University"
              options={options}
              value={universityId}
              onChange={(event) => {
                setUniversityId(event.target.value);
                resetForm();
                setError(null);
                setNote(null);
              }}
            />
          </div>
        ) : null}
      </Panel>

      {selected ? (
        <>
          {maps.resource.status === 'loading' ? <Skeleton lines={4} /> : null}
          {maps.resource.status === 'error' ? (
            <ErrorState
              body={maps.resource.message}
              action={
                <Button size="sm" type="button" variant="secondary" onClick={maps.reload}>
                  Try again
                </Button>
              }
            />
          ) : null}
          {maps.resource.status === 'ready' ? (
            <MapSettings
              config={config}
              universityId={selected.id}
              universityName={selected.name}
              onSaved={maps.reload}
            />
          ) : null}

          <Panel
            title={editing ? `Edit ${editing.title}` : 'Publish a place or information'}
            actions={<Plus aria-hidden="true" size={16} />}
          >
            <form className="nv-stack" onSubmit={(event) => void submit(event)}>
              <div className="nv-grid--2">
                <Select
                  hint={MAP_KINDS.has(kind) ? 'Plotted on the campus map.' : 'Shown in the campus information list.'}
                  label="Kind"
                  options={KINDS}
                  value={kind}
                  onChange={(event) => setKind(event.target.value)}
                />
                {MAP_KINDS.has(kind) ? (
                  <Select
                    hint="The filter students use. Automatic reads it from the title."
                    label="Category"
                    options={categoryOptions}
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                  />
                ) : null}
              </div>
              <Field
                label="Title"
                placeholder="Faculty of Science"
                required
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
              <Textarea
                hint="What a student needs to know. Plain text; no markup is rendered."
                label="Body"
                rows={3}
                value={body}
                onChange={(event) => setBody(event.target.value)}
              />
              <div className="nv-grid--2">
                <Field
                  hint="Decimal degrees, optional."
                  inputMode="decimal"
                  label="Latitude"
                  placeholder="8.981599"
                  value={latitude}
                  onChange={(event) => setLatitude(event.target.value)}
                />
                <Field
                  hint="Give both coordinates or neither."
                  inputMode="decimal"
                  label="Longitude"
                  placeholder="7.178231"
                  value={longitude}
                  onChange={(event) => setLongitude(event.target.value)}
                />
              </div>
              {error ? (
                <Banner tone="danger">
                  <p>{error}</p>
                </Banner>
              ) : null}
              {note ? (
                <Banner tone="success">
                  <p>{note}</p>
                </Banner>
              ) : null}
              <div className="nv-row nv-row--between">
                {editing ? (
                  <Button type="button" variant="ghost" onClick={resetForm}>
                    Cancel edit
                  </Button>
                ) : (
                  <p className="nv-meta">Publishing to {selected.name}</p>
                )}
                <Button disabled={busy} type="submit">
                  <MapPin aria-hidden="true" size={15} />
                  {busy ? 'Saving...' : editing ? 'Save changes' : 'Publish item'}
                </Button>
              </div>
            </form>
          </Panel>

          <Panel title="Campus record" actions={<Badge tone="neutral">{items.length}</Badge>}>
            {campus.resource.status === 'loading' ? <Skeleton lines={5} /> : null}
            {campus.resource.status === 'error' ? (
              <ErrorState
                body={campus.resource.message}
                action={
                  <Button size="sm" type="button" variant="secondary" onClick={campus.reload}>
                    Try again
                  </Button>
                }
              />
            ) : null}
            {campus.resource.status === 'ready' && items.length === 0 ? (
              <EmptyState
                body="Publish the first place above. It will appear here with its publication state."
                icon={MapPin}
                title="Nothing published for this university"
              />
            ) : null}
            {items.length > 0 ? (
              <div className="nv-table-wrap">
                <table className="nv-table">
                  <caption>The live campus set for {selected.name}. Hidden rows are visible to ops only.</caption>
                  <thead>
                    <tr>
                      <th>Created</th>
                      <th>Title</th>
                      <th>Kind</th>
                      <th>Category</th>
                      <th>Map point</th>
                      <th>State</th>
                      <th>
                        <span className="nv-sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((row) => (
                      <tr key={row.id}>
                        <td>
                          <span>{when(row.created_at)}</span>
                          <p className="nv-meta nv-mono">#{row.id}</p>
                        </td>
                        <td>
                          <strong>{row.title}</strong>
                          {row.body ? <p className="nv-meta">{row.body}</p> : null}
                        </td>
                        <td className="nv-mono">{row.kind}</td>
                        <td>{categoryLabel(row.category)}</td>
                        <td className="nv-mono">{coordinateLabel(row.latitude, row.longitude)}</td>
                        <td>
                          <Badge tone={row.is_published ? 'success' : 'warning'}>
                            {row.is_published ? 'Published' : 'Hidden'}
                          </Badge>
                        </td>
                        <td>
                          <div className="nv-row">
                            <Button size="sm" type="button" variant="ghost" onClick={() => startEdit(row)}>
                              Edit<span className="nv-sr-only"> {row.title}</span>
                            </Button>
                            <Button size="sm" type="button" variant="ghost" onClick={() => void togglePublished(row)}>
                              {row.is_published ? 'Hide' : 'Publish'}
                              <span className="nv-sr-only"> {row.title}</span>
                            </Button>
                            <Button size="sm" type="button" variant="ghost" onClick={() => setDeleting(row)}>
                              Delete<span className="nv-sr-only"> {row.title}</span>
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </Panel>
        </>
      ) : null}

      <ConfirmDialog
        body={deleting ? `${deleting.title} is removed for good. Hide it instead to keep it on record.` : ''}
        busy={busy}
        confirmLabel="Delete"
        open={deleting !== null}
        title="Delete this campus item?"
        tone="danger"
        onCancel={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
