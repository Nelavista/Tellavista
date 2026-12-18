/**
 * Gig providers: where gigs come from, the terms that allow showing them, and
 * the health of each sync.
 *
 * A synced provider cannot be enabled until someone records what its terms say,
 * links them and confirms; the API refuses otherwise. Credentials are never
 * typed here: a provider names the environment variable that holds its key.
 * "Sync now" runs one provider immediately and records the run like any other.
 */
import type {
  GigProviderListOut,
  GigProviderOut,
  GigSyncRunListOut,
  GigSyncRunOut,
} from '@nelavista/api-client';
import { Badge, Banner, EmptyState, ErrorNote, ErrorState, PageHeader, Panel, Skeleton } from '@nelavista/ui';
import * as React from 'react';

import { when } from '../lib/format';
import { ApiError, http } from '../lib/http';
import { useResource } from '../lib/resource';

interface ProviderForm {
  slug: string;
  name: string;
  kind: string;
  adapter: string;
  api_base_url: string;
  auth_method: string;
  auth_param: string;
  credentials_env: string;
  config: string;
  website_url: string;
  terms_url: string;
  redistribution_basis: string;
  redistribution_confirmed: boolean;
  attribution_text: string;
  enabled: boolean;
  auto_publish: boolean;
  sync_frequency_minutes: string;
  stale_after_hours: string;
}

const EMPTY: ProviderForm = {
  slug: '',
  name: '',
  kind: 'api',
  adapter: 'json_feed',
  api_base_url: '',
  auth_method: 'none',
  auth_param: '',
  credentials_env: '',
  config: '',
  website_url: '',
  terms_url: '',
  redistribution_basis: '',
  redistribution_confirmed: false,
  attribution_text: '',
  enabled: false,
  auto_publish: false,
  sync_frequency_minutes: '360',
  stale_after_hours: '72',
};

function fromProvider(p: GigProviderOut): ProviderForm {
  return {
    slug: p.slug,
    name: p.name,
    kind: p.kind,
    adapter: p.adapter,
    api_base_url: p.api_base_url ?? '',
    auth_method: p.auth_method,
    auth_param: p.auth_param ?? '',
    credentials_env: p.credentials_env ?? '',
    config: p.config ? JSON.stringify(p.config, null, 2) : '',
    website_url: p.website_url ?? '',
    terms_url: p.terms_url ?? '',
    redistribution_basis: p.redistribution_basis ?? '',
    redistribution_confirmed: p.redistribution_confirmed,
    attribution_text: p.attribution_text ?? '',
    enabled: p.enabled,
    auto_publish: p.auto_publish,
    sync_frequency_minutes: String(p.sync_frequency_minutes),
    stale_after_hours: String(p.stale_after_hours),
  };
}

const runTone: Record<string, 'success' | 'warning' | 'danger' | 'neutral'> = {
  success: 'success',
  partial: 'warning',
  failed: 'danger',
  running: 'neutral',
};

function TextInput({
  id,
  label,
  value,
  onChange,
  hint,
  disabled,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  disabled?: boolean;
}): JSX.Element {
  return (
    <div>
      <label className="nv-label" htmlFor={id}>
        {label}
      </label>
      <input
        className="nv-input"
        disabled={disabled}
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint ? <p className="nv-meta">{hint}</p> : null}
    </div>
  );
}

export function GigProviders(): JSX.Element {
  const list = useResource<GigProviderListOut>('/ops/gig-providers');
  const runs = useResource<GigSyncRunListOut>('/ops/gig-sync-runs?limit=30');
  const [form, setForm] = React.useState<ProviderForm>(EMPTY);
  const [editing, setEditing] = React.useState<GigProviderOut | null>(null);
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [note, setNote] = React.useState<string | null>(null);

  const adapters = list.resource.status === 'ready' ? list.resource.data.adapters : [];
  const providerName = (id: number): string =>
    list.resource.status === 'ready'
      ? (list.resource.data.providers.find((p) => p.id === id)?.name ?? `#${id}`)
      : `#${id}`;

  function set<K extends keyof ProviderForm>(key: K, value: ProviderForm[K]): void {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function save(): Promise<void> {
    setBusy(true);
    setError(null);
    setNote(null);
    let config: unknown = null;
    if (form.config.trim()) {
      try {
        config = JSON.parse(form.config);
      } catch {
        setError('Config must be valid JSON.');
        setBusy(false);
        return;
      }
    }
    const body = {
      name: form.name.trim(),
      kind: form.kind,
      adapter: form.adapter,
      api_base_url: form.api_base_url.trim() || null,
      auth_method: form.auth_method,
      auth_param: form.auth_param.trim() || null,
      credentials_env: form.credentials_env.trim() || null,
      config,
      website_url: form.website_url.trim() || null,
      terms_url: form.terms_url.trim() || null,
      redistribution_basis: form.redistribution_basis.trim() || null,
      redistribution_confirmed: form.redistribution_confirmed,
      attribution_text: form.attribution_text.trim() || null,
      enabled: form.enabled,
      auto_publish: form.auto_publish,
      sync_frequency_minutes: Number(form.sync_frequency_minutes) || 0,
      stale_after_hours: Number(form.stale_after_hours) || 72,
    };
    try {
      if (editing) {
        await http.patch<GigProviderOut>(`/ops/gig-providers/${editing.id}`, body);
        setNote(`${body.name} saved.`);
      } else {
        await http.post<GigProviderOut>('/ops/gig-providers', { ...body, slug: form.slug.trim() });
        setNote(`${body.name} added.`);
      }
      setOpen(false);
      setEditing(null);
      list.reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save that provider.');
    } finally {
      setBusy(false);
    }
  }

  async function syncNow(provider: GigProviderOut): Promise<void> {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const run = await http.post<GigSyncRunOut>(`/ops/gig-providers/${provider.id}/sync`);
      setNote(
        run.status === 'failed'
          ? `${provider.name}: sync failed — ${run.error ?? 'see the run below'}. Existing gigs were kept unchanged.`
          : `${provider.name}: ${run.status}. Fetched ${run.fetched}, new ${run.created}, updated ${run.updated}, closed ${run.closed}, skipped ${run.skipped}.`,
      );
      list.reload();
      runs.reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not start that sync.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="nv-stack nv-stack--loose">
      <PageHeader
        title="Gig providers"
        description="Only providers whose terms allow showing their listings are synced, and only once the terms basis is recorded and confirmed. Manual and partner providers (Nelavista, Naijalancers) have no sync: ops adds their gigs."
        actions={
          <button
            className="nv-button nv-button--sm"
            type="button"
            onClick={() => {
              setEditing(null);
              setForm(EMPTY);
              setOpen(true);
            }}
          >
            Add a provider
          </button>
        }
      />

      <ErrorNote message={error} />
      {note ? <Banner tone="success">{note}</Banner> : null}

      {open ? (
        <Panel title={editing ? `Edit ${editing.name}` : 'Add a provider'}>
          <div className="nv-grid">
            <TextInput
              disabled={Boolean(editing)}
              id="provider-slug"
              label="Slug"
              value={form.slug}
              onChange={(v) => set('slug', v)}
            />
            <TextInput id="provider-name" label="Name" value={form.name} onChange={(v) => set('name', v)} />
            <div>
              <label className="nv-label" htmlFor="provider-kind">
                Kind
              </label>
              <select
                className="nv-select"
                id="provider-kind"
                value={form.kind}
                onChange={(e) => set('kind', e.target.value)}
              >
                {['api', 'manual', 'partner'].map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="nv-label" htmlFor="provider-adapter">
                Adapter
              </label>
              <select
                className="nv-select"
                id="provider-adapter"
                value={form.adapter}
                onChange={(e) => set('adapter', e.target.value)}
              >
                {adapters.map((a) => (
                  <option key={a.key} value={a.key}>
                    {a.label}
                  </option>
                ))}
              </select>
            </div>
            <TextInput
              id="provider-api"
              label="API / feed URL"
              value={form.api_base_url}
              onChange={(v) => set('api_base_url', v)}
            />
            <div>
              <label className="nv-label" htmlFor="provider-auth">
                Auth
              </label>
              <select
                className="nv-select"
                id="provider-auth"
                value={form.auth_method}
                onChange={(e) => set('auth_method', e.target.value)}
              >
                {['none', 'bearer', 'api_key_header', 'query_param'].map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>
            <TextInput
              id="provider-auth-param"
              label="Header / parameter name"
              value={form.auth_param}
              onChange={(v) => set('auth_param', v)}
            />
            <TextInput
              id="provider-env"
              label="Credentials env var"
              hint="The NAME of the environment variable, e.g. ACME_GIGS_KEY. Never the key."
              value={form.credentials_env}
              onChange={(v) => set('credentials_env', v)}
            />
            <TextInput
              id="provider-website"
              label="Website"
              value={form.website_url}
              onChange={(v) => set('website_url', v)}
            />
            <TextInput
              id="provider-terms"
              label="Terms / API docs URL"
              value={form.terms_url}
              onChange={(v) => set('terms_url', v)}
            />
            <TextInput
              id="provider-attribution"
              label="Attribution students see"
              value={form.attribution_text}
              onChange={(v) => set('attribution_text', v)}
            />
            <TextInput
              id="provider-frequency"
              label="Sync every (minutes)"
              hint="Raised to the adapter's terms floor"
              value={form.sync_frequency_minutes}
              onChange={(v) => set('sync_frequency_minutes', v)}
            />
            <TextInput
              id="provider-stale"
              label="Treat as unknown after (hours)"
              value={form.stale_after_hours}
              onChange={(v) => set('stale_after_hours', v)}
            />
          </div>
          <div>
            <label className="nv-label" htmlFor="provider-basis">
              Terms basis (what the terms say, and where)
            </label>
            <textarea
              className="nv-textarea"
              id="provider-basis"
              rows={3}
              value={form.redistribution_basis}
              onChange={(e) => set('redistribution_basis', e.target.value)}
            />
          </div>
          <div>
            <label className="nv-label" htmlFor="provider-config">
              Config (JSON)
            </label>
            <textarea
              className="nv-textarea nv-mono"
              id="provider-config"
              rows={5}
              value={form.config}
              onChange={(e) => set('config', e.target.value)}
            />
          </div>
          <label className="nv-row">
            <input
              checked={form.redistribution_confirmed}
              type="checkbox"
              onChange={(e) => set('redistribution_confirmed', e.target.checked)}
            />
            <span>I checked the terms: they permit showing these listings in Nelavista</span>
          </label>
          <label className="nv-row">
            <input checked={form.enabled} type="checkbox" onChange={(e) => set('enabled', e.target.checked)} />
            <span>Enabled</span>
          </label>
          <label className="nv-row">
            <input
              checked={form.auto_publish}
              type="checkbox"
              onChange={(e) => set('auto_publish', e.target.checked)}
            />
            <span>Publish new synced gigs without review</span>
          </label>
          <div className="nv-row">
            <button
              className="nv-button"
              disabled={busy || form.name.trim().length < 2 || (!editing && form.slug.trim().length < 3)}
              type="button"
              onClick={() => void save()}
            >
              Save
            </button>
            <button className="nv-button nv-button--ghost" type="button" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </Panel>
      ) : null}

      <Panel title="Providers">
        {list.resource.status === 'loading' ? <Skeleton lines={4} /> : null}
        {list.resource.status === 'error' ? (
          <ErrorState title="Providers did not load" body={list.resource.message} />
        ) : null}
        {list.resource.status === 'ready' && list.resource.data.providers.length === 0 ? (
          <EmptyState title="No providers yet" body="The built-in providers are created by the migration." />
        ) : null}
        {list.resource.status === 'ready' && list.resource.data.providers.length > 0 ? (
          <ul className="nv-list nv-list--ruled">
            {list.resource.data.providers.map((p) => (
              <li key={p.id}>
                <div className="nv-row nv-row--between" style={{ alignItems: 'flex-start' }}>
                  <div style={{ minWidth: 0 }}>
                    <p className="nv-h4">
                      {p.name} <span className="nv-meta">({p.slug})</span>
                    </p>
                    <p className="nv-meta">
                      {[
                        p.kind,
                        p.adapter,
                        `${p.gig_count} gig(s)`,
                        p.syncable ? `syncs every ${p.sync_frequency_minutes} min` : 'manual, no sync',
                        p.last_sync_at ? `last sync ${when(p.last_sync_at)}` : '',
                        p.credentials_env ? `key ${p.credentials_present ? 'present' : 'MISSING'}` : '',
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                    {p.last_error ? <p className="nv-muted">Last error: {p.last_error}</p> : null}
                    {p.problems.length > 0 ? (
                      <p className="nv-muted">Before enabling: {p.problems.join(' ')}</p>
                    ) : null}
                  </div>
                  <div className="nv-row">
                    {p.consecutive_failures > 0 ? (
                      <Badge tone="danger">{p.consecutive_failures} failure(s)</Badge>
                    ) : null}
                    <Badge tone={p.enabled ? 'success' : 'neutral'}>{p.enabled ? 'enabled' : 'disabled'}</Badge>
                  </div>
                </div>
                <div className="nv-row" style={{ marginTop: 'var(--nv-space-sm)' }}>
                  <button
                    className="nv-button nv-button--ghost nv-button--sm"
                    disabled={busy}
                    type="button"
                    onClick={() => {
                      setEditing(p);
                      setForm(fromProvider(p));
                      setOpen(true);
                      window.scrollTo(0, 0);
                    }}
                  >
                    Edit
                  </button>
                  {p.syncable ? (
                    <button
                      className="nv-button nv-button--secondary nv-button--sm"
                      disabled={busy || !p.enabled}
                      type="button"
                      onClick={() => void syncNow(p)}
                    >
                      Sync now
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </Panel>

      <Panel title="Recent sync runs">
        {runs.resource.status === 'loading' ? <Skeleton lines={3} /> : null}
        {runs.resource.status === 'error' ? (
          <ErrorState title="Sync runs did not load" body={runs.resource.message} />
        ) : null}
        {runs.resource.status === 'ready' && runs.resource.data.runs.length === 0 ? (
          <EmptyState
            title="No syncs yet"
            body="Runs appear here after Sync now, or when the worker syncs (GIG_SYNC_ENABLED)."
          />
        ) : null}
        {runs.resource.status === 'ready' && runs.resource.data.runs.length > 0 ? (
          <div className="nv-table-wrap">
            <table className="nv-table">
              <thead>
                <tr>
                  <th scope="col">Provider</th>
                  <th scope="col">Started</th>
                  <th scope="col">By</th>
                  <th scope="col">Result</th>
                  <th scope="col">Counts</th>
                </tr>
              </thead>
              <tbody>
                {runs.resource.data.runs.map((run) => (
                  <tr key={run.id}>
                    <td>{providerName(run.provider_id)}</td>
                    <td>{when(run.started_at)}</td>
                    <td>{run.triggered_by ?? '—'}</td>
                    <td>
                      <Badge tone={runTone[run.status] ?? 'neutral'}>{run.status}</Badge>
                      {run.error ? <p className="nv-meta">{run.error}</p> : null}
                      {run.notes ? <p className="nv-meta">{run.notes}</p> : null}
                    </td>
                    <td className="nv-meta">
                      fetched {run.fetched}, new {run.created}, updated {run.updated}, closed {run.closed},
                      skipped {run.skipped}, dup {run.duplicates}, errors {run.errors}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Panel>
    </div>
  );
}
