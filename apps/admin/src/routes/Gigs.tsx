/**
 * Gigs: paid work a provider or partner offers and pays for.
 *
 * Not managed Work: Nelavista never handles the money, so nothing here touches
 * projects, payouts or the ledger. Ops adds manual and partner gigs (Nelavista,
 * Naijalancers), edits synced ones, verifies that a listing is still open and
 * decides what students see. Every action is audited by the API; publishing is
 * refused there when a gig has no official link or no recorded source.
 */
import type {
  GigProviderListOut,
  OpsGigActionOut,
  OpsGigListOut,
  OpsGigOut,
} from '@nelavista/api-client';
import { Badge, Banner, ConfirmDialog, EmptyState, ErrorNote, ErrorState, PageHeader, Panel, Skeleton } from '@nelavista/ui';
import * as React from 'react';

import { when } from '../lib/format';
import { ApiError, http } from '../lib/http';
import { useResource } from '../lib/resource';

const STATES = ['all', 'published', 'draft', 'archived', 'duplicates'] as const;
const CATEGORIES = [
  'software', 'web_development', 'design', 'data', 'content', 'marketing', 'social_media',
  'customer_support', 'bpo', 'virtual_assistant', 'research', 'other',
];
const PAY_TYPES = ['not_stated', 'fixed', 'hourly', 'daily', 'weekly', 'monthly', 'yearly', 'per_task'];
const WORK_TYPES = ['', 'project', 'freelance', 'contract', 'part_time', 'full_time', 'internship'];
const LOCATION_TYPES = ['remote', 'hybrid', 'onsite'];

interface FormState {
  provider_id: string;
  title: string;
  organization: string;
  category: string;
  skills: string;
  pay_min: string;
  pay_max: string;
  currency: string;
  pay_type: string;
  pay_text: string;
  work_type: string;
  location_type: string;
  location: string;
  deadline: string;
  application_url: string;
  source_url: string;
  external_reference: string;
  summary: string;
  description: string;
  requirements: string;
  eligibility: string;
  featured: boolean;
}

const EMPTY: FormState = {
  provider_id: '',
  title: '',
  organization: '',
  category: 'other',
  skills: '',
  pay_min: '',
  pay_max: '',
  currency: 'NGN',
  pay_type: 'not_stated',
  pay_text: '',
  work_type: '',
  location_type: 'remote',
  location: '',
  deadline: '',
  application_url: '',
  source_url: '',
  external_reference: '',
  summary: '',
  description: '',
  requirements: '',
  eligibility: '',
  featured: false,
};

function fromGig(gig: OpsGigOut): FormState {
  return {
    provider_id: String(gig.provider_id),
    title: gig.title,
    organization: gig.organization,
    category: gig.category,
    skills: gig.skills.join(', '),
    pay_min: gig.pay_min == null ? '' : String(gig.pay_min),
    pay_max: gig.pay_max == null ? '' : String(gig.pay_max),
    currency: gig.currency ?? '',
    pay_type: gig.pay_type,
    pay_text: gig.pay_text ?? '',
    work_type: gig.work_type ?? '',
    location_type: gig.location_type,
    location: gig.location ?? '',
    deadline: gig.deadline ?? '',
    application_url: gig.application_url ?? '',
    source_url: gig.source_url ?? '',
    external_reference: gig.external_reference ?? '',
    summary: gig.summary ?? '',
    description: gig.description ?? '',
    requirements: gig.requirements ?? '',
    eligibility: gig.eligibility ?? '',
    featured: gig.featured,
  };
}

function toPayload(form: FormState): Record<string, unknown> {
  const text = (value: string): string | null => value.trim() || null;
  const amount = (value: string): number | null => {
    const n = Number(value.replace(/,/g, ''));
    return value.trim() && Number.isFinite(n) ? Math.round(n) : null;
  };
  return {
    title: form.title.trim(),
    organization: form.organization.trim(),
    category: form.category,
    skills: form.skills
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    pay_min: amount(form.pay_min),
    pay_max: amount(form.pay_max),
    currency: text(form.currency),
    pay_type: form.pay_type,
    pay_text: text(form.pay_text),
    work_type: text(form.work_type),
    location_type: form.location_type,
    location: text(form.location),
    deadline: text(form.deadline),
    application_url: text(form.application_url),
    source_url: text(form.source_url),
    external_reference: text(form.external_reference),
    summary: text(form.summary),
    description: text(form.description),
    requirements: text(form.requirements),
    eligibility: text(form.eligibility),
    featured: form.featured,
  };
}

const AVAILABILITY_TONE: Record<string, 'success' | 'warning' | 'neutral' | 'danger'> = {
  open: 'success',
  closing_soon: 'warning',
  unknown: 'neutral',
  closed: 'danger',
  expired: 'danger',
};

function Input({
  id,
  label,
  value,
  onChange,
  type = 'text',
  hint,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  hint?: string;
}): JSX.Element {
  return (
    <div>
      <label className="nv-label" htmlFor={id}>
        {label}
      </label>
      <input className="nv-input" id={id} type={type} value={value} onChange={(e) => onChange(e.target.value)} />
      {hint ? <p className="nv-meta">{hint}</p> : null}
    </div>
  );
}

function Choice({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}): JSX.Element {
  return (
    <div>
      <label className="nv-label" htmlFor={id}>
        {label}
      </label>
      <select className="nv-select" id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

const plain = (values: string[]): Array<{ value: string; label: string }> =>
  values.map((v) => ({ value: v, label: v ? v.replace(/_/g, ' ') : '—' }));

export function Gigs(): JSX.Element {
  const [state, setState] = React.useState<(typeof STATES)[number]>('all');
  const [query, setQuery] = React.useState('');
  const [search, setSearch] = React.useState('');
  const qs = new URLSearchParams({ state });
  if (search) qs.set('q', search);
  const list = useResource<OpsGigListOut>(`/ops/gigs?${qs.toString()}`);
  const providers = useResource<GigProviderListOut>('/ops/gig-providers');

  const [form, setForm] = React.useState<FormState>(EMPTY);
  const [editing, setEditing] = React.useState<OpsGigOut | null>(null);
  const [formOpen, setFormOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [note, setNote] = React.useState<string | null>(null);
  const [pendingArchive, setPendingArchive] = React.useState<OpsGigOut | null>(null);

  const manualProviders =
    providers.resource.status === 'ready'
      ? providers.resource.data.providers.filter((p) => p.adapter === 'manual')
      : [];

  function set<K extends keyof FormState>(key: K, value: FormState[K]): void {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function startNew(): void {
    setEditing(null);
    setForm(EMPTY);
    setFormOpen(true);
  }

  function startEdit(gig: OpsGigOut): void {
    setEditing(gig);
    setForm(fromGig(gig));
    setFormOpen(true);
    window.scrollTo(0, 0);
  }

  async function save(): Promise<void> {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      if (editing) {
        await http.patch<OpsGigOut>(`/ops/gigs/${editing.id}`, toPayload(form));
        setNote(
          editing.origin === 'external'
            ? 'Saved. Fields you changed are locked, so the next sync will not undo them.'
            : 'Saved.',
        );
      } else {
        const created = await http.post<OpsGigOut>('/ops/gigs', {
          ...toPayload(form),
          provider_id: form.provider_id ? Number(form.provider_id) : null,
        });
        setNote(`Draft gig #${created.id} saved. Verify it, then publish it.`);
      }
      setFormOpen(false);
      setEditing(null);
      list.reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save that gig.');
    } finally {
      setBusy(false);
    }
  }

  async function act(gig: OpsGigOut, action: string, body?: unknown): Promise<void> {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const result = await http.post<OpsGigActionOut>(`/ops/gigs/${gig.id}/${action}`, body);
      setNote(`#${gig.id}: ${result.message}`);
      list.reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'That action failed.');
    } finally {
      setBusy(false);
      setPendingArchive(null);
    }
  }

  return (
    <div className="nv-stack nv-stack--loose">
      <PageHeader
        eyebrow="Opportunities"
        title="Gigs"
        description="Paid gigs a provider or partner offers and pays for. Students apply on the provider's page; Nelavista never handles the money. Manual and partner gigs need re-verifying every 14 days or they show as availability unknown."
        actions={
          <button className="nv-button nv-button--sm" type="button" onClick={startNew}>
            Add a gig
          </button>
        }
      />

      <ErrorNote message={error} />
      {note ? <Banner tone="success">{note}</Banner> : null}

      {formOpen ? (
        <Panel title={editing ? `Edit #${editing.id}` : 'Add a gig'}>
          {editing?.origin === 'external' ? (
            <p className="nv-muted">
              Synced from {editing.provider_name}. Changing a field locks it against the next sync
              {editing.locked_fields.length > 0 ? ` (locked now: ${editing.locked_fields.join(', ')})` : ''}.
            </p>
          ) : null}
          <div className="nv-grid">
            {!editing ? (
              <Choice
                id="gig-provider"
                label="Provider"
                value={form.provider_id}
                onChange={(v) => set('provider_id', v)}
                options={[
                  { value: '', label: 'Nelavista (added by ops)' },
                  ...manualProviders
                    .filter((p) => p.slug !== 'nelavista')
                    .map((p) => ({ value: String(p.id), label: `${p.name} (${p.kind})` })),
                ]}
              />
            ) : null}
            <Input id="gig-title" label="Title" value={form.title} onChange={(v) => set('title', v)} />
            <Input
              id="gig-org"
              label="Organisation that pays"
              value={form.organization}
              onChange={(v) => set('organization', v)}
            />
            <Choice
              id="gig-category"
              label="Category"
              value={form.category}
              options={plain(CATEGORIES)}
              onChange={(v) => set('category', v)}
            />
            <Input
              id="gig-skills"
              label="Skills"
              hint="Comma-separated"
              value={form.skills}
              onChange={(v) => set('skills', v)}
            />
            <Input
              id="gig-pay-min"
              label="Pay from"
              hint="Whole units, e.g. 50000 for ₦50,000"
              value={form.pay_min}
              onChange={(v) => set('pay_min', v)}
            />
            <Input id="gig-pay-max" label="Pay to" value={form.pay_max} onChange={(v) => set('pay_max', v)} />
            <Input id="gig-currency" label="Currency" value={form.currency} onChange={(v) => set('currency', v)} />
            <Choice
              id="gig-pay-type"
              label="Pay basis"
              value={form.pay_type}
              options={plain(PAY_TYPES)}
              onChange={(v) => set('pay_type', v)}
            />
            <Input
              id="gig-pay-text"
              label="Pay wording (optional)"
              value={form.pay_text}
              onChange={(v) => set('pay_text', v)}
            />
            <Choice
              id="gig-work-type"
              label="Work type"
              value={form.work_type}
              options={plain(WORK_TYPES)}
              onChange={(v) => set('work_type', v)}
            />
            <Choice
              id="gig-location-type"
              label="Where"
              value={form.location_type}
              options={plain(LOCATION_TYPES)}
              onChange={(v) => set('location_type', v)}
            />
            <Input id="gig-location" label="Location" value={form.location} onChange={(v) => set('location', v)} />
            <Input
              id="gig-deadline"
              label="Deadline"
              type="date"
              value={form.deadline}
              onChange={(v) => set('deadline', v)}
            />
            <Input
              id="gig-apply-url"
              label="Official application URL"
              type="url"
              value={form.application_url}
              onChange={(v) => set('application_url', v)}
            />
            <Input
              id="gig-source-url"
              label="Source listing URL"
              type="url"
              value={form.source_url}
              onChange={(v) => set('source_url', v)}
            />
            <Input
              id="gig-reference"
              label="Source reference"
              hint="Contact or agreement, when there is no public listing"
              value={form.external_reference}
              onChange={(v) => set('external_reference', v)}
            />
          </div>
          <Input id="gig-summary" label="Summary" value={form.summary} onChange={(v) => set('summary', v)} />
          {(['description', 'requirements', 'eligibility'] as const).map((field) => (
            <div key={field}>
              <label className="nv-label" htmlFor={`gig-${field}`}>
                {field.charAt(0).toUpperCase() + field.slice(1)}
              </label>
              <textarea
                className="nv-textarea"
                id={`gig-${field}`}
                rows={field === 'description' ? 6 : 3}
                value={form[field]}
                onChange={(e) => set(field, e.target.value)}
              />
            </div>
          ))}
          <label className="nv-row">
            <input checked={form.featured} type="checkbox" onChange={(e) => set('featured', e.target.checked)} />
            <span>Featured (shown first)</span>
          </label>
          <div className="nv-row">
            <button
              className="nv-button"
              disabled={busy || form.title.trim().length < 2 || !form.organization.trim()}
              type="button"
              onClick={() => void save()}
            >
              {editing ? 'Save changes' : 'Save draft'}
            </button>
            <button className="nv-button nv-button--ghost" type="button" onClick={() => setFormOpen(false)}>
              Cancel
            </button>
          </div>
        </Panel>
      ) : null}

      <Panel
        title="All gigs"
        actions={list.resource.status === 'ready' ? <span className="nv-meta">{list.resource.data.total}</span> : null}
      >
        <form
          className="nv-row"
          style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}
          onSubmit={(event) => {
            event.preventDefault();
            setSearch(query.trim());
          }}
        >
          <Choice
            id="gig-state"
            label="Show"
            value={state}
            options={plain([...STATES])}
            onChange={(v) => setState(v as (typeof STATES)[number])}
          />
          <Input id="gig-search" label="Search title or organisation" value={query} onChange={setQuery} />
          <button className="nv-button nv-button--secondary nv-button--sm" type="submit">
            Search
          </button>
        </form>

        {list.resource.status === 'loading' ? <Skeleton lines={5} /> : null}
        {list.resource.status === 'error' ? (
          <ErrorState title="Gigs did not load" body={list.resource.message} />
        ) : null}
        {list.resource.status === 'ready' && list.resource.data.gigs.length === 0 ? (
          <EmptyState title="No gigs here" body="Add one by hand, or enable and sync a provider." />
        ) : null}
        {list.resource.status === 'ready' && list.resource.data.gigs.length > 0 ? (
          <ul className="nv-list nv-list--ruled">
            {list.resource.data.gigs.map((gig) => (
              <li key={gig.id}>
                <div className="nv-row nv-row--between" style={{ alignItems: 'flex-start' }}>
                  <div style={{ minWidth: 0 }}>
                    <p className="nv-h4">
                      #{gig.id} · {gig.title}
                    </p>
                    <p className="nv-meta">
                      {gig.organization} · via {gig.provider_name} ({gig.origin}) · {gig.pay_label}
                      {gig.last_verified_at ? ` · checked ${when(gig.last_verified_at)}` : ' · never verified'}
                    </p>
                    <p className="nv-meta">
                      {gig.stats.views} views · {gig.stats.apply_clicks} apply-outs · {gig.stats.saved} saved ·{' '}
                      {gig.stats.applied} applied
                    </p>
                    {!gig.is_published && gig.publish_problems.length > 0 ? (
                      <p className="nv-muted">Before publishing: {gig.publish_problems.join(' ')}</p>
                    ) : null}
                  </div>
                  <div className="nv-row" style={{ flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    {gig.featured ? <Badge tone="info">featured</Badge> : null}
                    {gig.duplicate_of_id ? <Badge tone="warning">duplicate of #{gig.duplicate_of_id}</Badge> : null}
                    <Badge tone={gig.is_archived ? 'neutral' : gig.is_published ? 'success' : 'warning'}>
                      {gig.is_archived ? 'archived' : gig.is_published ? 'published' : 'draft'}
                    </Badge>
                    <Badge tone={AVAILABILITY_TONE[gig.availability] ?? 'neutral'}>{gig.availability_label}</Badge>
                  </div>
                </div>
                <div className="nv-row" style={{ marginTop: 'var(--nv-space-sm)', flexWrap: 'wrap' }}>
                  <button
                    className="nv-button nv-button--ghost nv-button--sm"
                    disabled={busy}
                    type="button"
                    onClick={() => startEdit(gig)}
                  >
                    Edit
                  </button>
                  {!gig.is_archived ? (
                    <button
                      className="nv-button nv-button--ghost nv-button--sm"
                      disabled={busy}
                      type="button"
                      onClick={() => void act(gig, 'verify')}
                    >
                      Verify open
                    </button>
                  ) : null}
                  {!gig.is_archived && !gig.is_published ? (
                    <button
                      className="nv-button nv-button--sm"
                      disabled={busy}
                      type="button"
                      onClick={() => void act(gig, 'publish')}
                    >
                      Publish
                    </button>
                  ) : null}
                  {gig.is_published ? (
                    <button
                      className="nv-button nv-button--ghost nv-button--sm"
                      disabled={busy}
                      type="button"
                      onClick={() => void act(gig, 'unpublish')}
                    >
                      Unpublish
                    </button>
                  ) : null}
                  {!gig.is_archived && gig.availability !== 'closed' ? (
                    <button
                      className="nv-button nv-button--ghost nv-button--sm"
                      disabled={busy}
                      type="button"
                      onClick={() => void act(gig, 'status', { status: 'CLOSED' })}
                    >
                      Mark closed
                    </button>
                  ) : null}
                  {gig.status_override ? (
                    <button
                      className="nv-button nv-button--ghost nv-button--sm"
                      disabled={busy}
                      type="button"
                      onClick={() => void act(gig, 'status', { status: null })}
                    >
                      Clear status override
                    </button>
                  ) : null}
                  {gig.duplicate_of_id ? (
                    <button
                      className="nv-button nv-button--ghost nv-button--sm"
                      disabled={busy}
                      type="button"
                      onClick={() => void act(gig, 'not-duplicate')}
                    >
                      Not a duplicate
                    </button>
                  ) : null}
                  {gig.is_archived ? (
                    <button
                      className="nv-button nv-button--ghost nv-button--sm"
                      disabled={busy}
                      type="button"
                      onClick={() => void act(gig, 'unarchive')}
                    >
                      Restore
                    </button>
                  ) : (
                    <button
                      className="nv-button nv-button--ghost nv-button--sm"
                      disabled={busy}
                      type="button"
                      onClick={() => setPendingArchive(gig)}
                    >
                      Archive
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </Panel>

      <ConfirmDialog
        body={<p>Students stop seeing it at once. The row, its saves and its audit trail remain.</p>}
        busy={busy}
        confirmLabel="Archive"
        onCancel={() => setPendingArchive(null)}
        onConfirm={() => {
          if (pendingArchive) void act(pendingArchive, 'archive', { reason: null });
        }}
        open={pendingArchive !== null}
        title={`Archive "${pendingArchive?.title ?? ''}"?`}
      />
    </div>
  );
}
