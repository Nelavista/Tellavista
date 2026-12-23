/**
 * Discover: verified third-party student opportunities.
 *
 * The trust rules live in the API and this screen only offers what they allow:
 * a new listing is an unverified draft; "Verify" needs the source and application
 * links; "Publish" needs verification, a deadline (or "no closing date published")
 * and a listing that has not closed. A refused action shows the API's reasons.
 * Every write is audited server-side.
 */
import type {
  OpsDiscoverActionOut,
  OpsDiscoverListOut,
  OpsDiscoverOut,
  OpsDiscoverReportListOut,
  OpsDiscoverReportOut,
  OpsDiscoverTaxonomyOut,
} from '@nelavista/api-client';
import { Badge, Banner, EmptyState, ErrorNote, ErrorState, PageHeader, Panel, Skeleton } from '@nelavista/ui';
import * as React from 'react';

import { shortDate, when } from '../lib/format';
import { ApiError, http } from '../lib/http';
import { useResource } from '../lib/resource';

type Form = Record<string, string | boolean>;

const TEXT_FIELDS: Array<[string, string, 'input' | 'textarea' | 'url' | 'date']> = [
  ['title', 'Title', 'input'],
  ['organization', 'Organisation', 'input'],
  ['summary', 'Card summary (one line)', 'input'],
  ['eligible_summary', 'Eligible (short line)', 'input'],
  ['location', 'Location', 'input'],
  ['deadline', 'Deadline', 'date'],
  ['deadline_time', 'Closing time (HH:MM, WAT; empty = end of day)', 'input'],
  ['opens_at', 'Opens on', 'date'],
  ['deadline_note', 'Deadline note', 'input'],
  ['funding_amount_min', 'Funding: minimum per applicant (whole number)', 'input'],
  ['funding_amount_max', 'Funding: maximum per applicant (whole number)', 'input'],
  ['funding_note', 'Funding note (e.g. pool shared by 5 ventures)', 'input'],
  ['application_url', 'Official application URL', 'url'],
  ['official_website', 'Official website', 'url'],
  ['source_url', 'Source URL (where you verified it)', 'url'],
  ['description', 'About', 'textarea'],
  ['eligibility', 'Who can apply', 'textarea'],
  ['benefits', 'What students get', 'textarea'],
  ['requirements', 'What they need', 'textarea'],
  ['application_steps', 'How to apply (one step per line)', 'textarea'],
  ['tags', 'Tags (comma separated)', 'input'],
  ['partner_note', 'Partner agreement note', 'input'],
  ['verification_notes', 'Verification notes (ops only)', 'textarea'],
];

const EMPTY_FORM: Form = {
  category: 'other',
  location_scope: 'nigeria',
  delivery_format: '',
  disciplines: 'all',
  levels: '',
  categories: '',
  is_rolling: false,
  is_partner: false,
  featured: false,
  keep_when_closed: false,
  funding_type: '',
  funding_currency: '',
};

function toForm(row: OpsDiscoverOut): Form {
  const form: Form = { ...EMPTY_FORM };
  for (const [key] of TEXT_FIELDS) {
    const value = (row as unknown as Record<string, unknown>)[key];
    form[key] = Array.isArray(value) ? value.join(', ') : value == null ? '' : String(value);
  }
  form.category = row.category;
  form.location_scope = row.location_scope;
  form.delivery_format = row.delivery_format ?? '';
  form.disciplines = row.disciplines.join(', ');
  form.levels = row.levels.join(', ');
  form.categories = row.categories.join(', ');
  form.is_rolling = row.is_rolling;
  form.is_partner = row.is_partner;
  form.featured = row.featured;
  form.keep_when_closed = row.keep_when_closed ?? false;
  form.funding_type = row.funding_type ?? '';
  form.funding_currency = row.funding_currency ?? '';
  return form;
}

function list(value: string | boolean | undefined): string[] {
  return String(value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function toPayload(form: Form): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const [key] of TEXT_FIELDS) {
    if (key === 'tags') continue;
    const value = String(form[key] ?? '').trim();
    payload[key] = value === '' ? null : value;
  }
  payload.tags = list(form.tags);
  payload.disciplines = list(form.disciplines);
  payload.levels = list(form.levels);
  payload.categories = list(form.categories);
  payload.category = form.category;
  payload.location_scope = form.location_scope;
  payload.delivery_format = form.delivery_format || null;
  payload.is_rolling = Boolean(form.is_rolling);
  payload.is_partner = Boolean(form.is_partner);
  payload.featured = Boolean(form.featured);
  payload.keep_when_closed = Boolean(form.keep_when_closed);
  payload.funding_type = form.funding_type || null;
  payload.funding_currency = form.funding_currency || null;
  return payload;
}

/** A funding type reads with its class, so ops see what students will be told. */
function optionLabel(key: string, option: string, tax: OpsDiscoverTaxonomyOut | null): string {
  if (key === 'funding_type' && tax) {
    const type = tax.funding_types.find((t) => t.key === option);
    if (type) return `${type.label} (${tax.funding_classes[type.funding_class] ?? type.funding_class})`;
  }
  return option.replace(/_/g, ' ');
}

function errorText(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

const STATES = ['', 'draft', 'published', 'needs_recheck', 'reported', 'archived'];

export function Discover(): JSX.Element {
  const [state, setState] = React.useState('');
  const rows = useResource<OpsDiscoverListOut>(`/ops/discover${state ? `?state=${state}` : ''}`);
  const reports = useResource<OpsDiscoverReportListOut>('/ops/discover/reports');
  const taxonomy = useResource<OpsDiscoverTaxonomyOut>('/ops/discover/taxonomy');
  const [editing, setEditing] = React.useState<OpsDiscoverOut | 'new' | null>(null);
  const [form, setForm] = React.useState<Form>(EMPTY_FORM);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [note, setNote] = React.useState<string | null>(null);

  function open(row: OpsDiscoverOut | 'new'): void {
    setEditing(row);
    setForm(row === 'new' ? { ...EMPTY_FORM } : toForm(row));
    setError(null);
    setNote(null);
  }

  async function save(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const payload = toPayload(form);
      const row =
        editing === 'new'
          ? await http.post<OpsDiscoverOut>('/ops/discover', payload)
          : await http.patch<OpsDiscoverOut>(`/ops/discover/${(editing as OpsDiscoverOut).id}`, payload);
      setEditing(row);
      setForm(toForm(row));
      rows.reload();
      setNote(editing === 'new' ? `Draft #${row.id} saved. Verify it before publishing.` : 'Saved.');
    } catch (err) {
      setError(errorText(err, 'Could not save that listing.'));
    } finally {
      setBusy(false);
    }
  }

  async function act(row: OpsDiscoverOut, action: string): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const res = await http.post<OpsDiscoverActionOut>(`/ops/discover/${row.id}/action`, { action });
      if (editing !== null && editing !== 'new' && editing.id === row.id) setEditing(res.opportunity);
      rows.reload();
      setNote(`#${row.id}: ${res.message}`);
    } catch (err) {
      setError(errorText(err, 'That action did not go through.'));
    } finally {
      setBusy(false);
    }
  }

  async function resolve(report: OpsDiscoverReportOut): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await http.post<OpsDiscoverReportOut>(`/ops/discover/reports/${report.id}/resolve`, {});
      reports.reload();
      rows.reload();
    } catch (err) {
      setError(errorText(err, 'Could not resolve that report.'));
    } finally {
      setBusy(false);
    }
  }

  const tax = taxonomy.resource.status === 'ready' ? taxonomy.resource.data : null;

  function actionsFor(row: OpsDiscoverOut): string[] {
    const out: string[] = [];
    if (row.is_archived) return ['unarchive'];
    out.push(row.verification_status === 'verified' ? 'mark_checked' : 'verify');
    if (row.verification_status === 'verified') out.push('unverify');
    if (row.verification_status !== 'rejected') out.push('reject');
    out.push(row.is_published ? 'unpublish' : 'publish');
    out.push(row.manually_closed ? 'reopen' : 'close');
    out.push(row.featured ? 'unfeature' : 'feature');
    out.push('archive');
    return out;
  }

  return (
    <div className="nv-stack nv-stack--loose">
      <PageHeader
        title="Discover"
        description="Verified scholarships, fellowships and programmes students apply to on the organiser's site. Nothing reaches students until it is verified against its source and published."
        actions={
          <button className="nv-button nv-button--sm" type="button" onClick={() => open('new')}>
            New listing
          </button>
        }
      />

      <ErrorNote message={error} />
      {note ? <Banner tone="success">{note}</Banner> : null}

      <Panel
        title="Student reports"
        actions={
          reports.resource.status === 'ready' ? (
            <Badge tone={reports.resource.data.reports.length ? 'warning' : 'neutral'}>
              {reports.resource.data.reports.length} open
            </Badge>
          ) : null
        }
      >
        {reports.resource.status === 'loading' ? <Skeleton lines={2} /> : null}
        {reports.resource.status === 'error' ? (
          <ErrorState title="Reports did not load" body={reports.resource.message} />
        ) : null}
        {reports.resource.status === 'ready' && reports.resource.data.reports.length === 0 ? (
          <p className="nv-muted">No open reports.</p>
        ) : null}
        {reports.resource.status === 'ready' && reports.resource.data.reports.length > 0 ? (
          <ul className="nv-list nv-list--ruled">
            {reports.resource.data.reports.map((report) => (
              <li key={report.id} className="nv-row nv-row--between">
                <div>
                  <p className="nv-h4">
                    {report.opportunity_title}
                  </p>
                  <p className="nv-meta">Reason: {report.reason.replace(/_/g, ' ')}</p>
                  {report.details ? <p className="nv-muted">{report.details}</p> : null}
                  <p className="nv-meta">{when(report.created_at)}</p>
                </div>
                <button
                  className="nv-button nv-button--ghost nv-button--sm"
                  disabled={busy}
                  type="button"
                  onClick={() => void resolve(report)}
                >
                  Mark resolved
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </Panel>

      {editing !== null ? (
        <Panel title={editing === 'new' ? 'New listing' : `Edit #${editing.id}`}>
          {editing !== 'new' && editing.possible_duplicate ? (
            <Banner tone="warning">
              <p>
                Possible duplicate of #{editing.possible_duplicate.id} “{editing.possible_duplicate.title}” (
                {editing.possible_duplicate.organization}
                {editing.possible_duplicate.is_archived ? ', archived' : ''}). If it is the same programme, delete
                this draft and update that listing instead.
              </p>
            </Banner>
          ) : null}
          {editing !== 'new' && editing.publish_problems.length > 0 ? (
            <Banner tone="info">
              <p>Before it can be published: {editing.publish_problems.join(' ')}</p>
            </Banner>
          ) : null}
          <div className="nv-grid">
            {TEXT_FIELDS.map(([key, label, kind]) => (
              <div key={key} style={kind === 'textarea' ? { gridColumn: '1 / -1' } : undefined}>
                <label className="nv-label" htmlFor={`discover-${key}`}>
                  {label}
                </label>
                {kind === 'textarea' ? (
                  <textarea
                    className="nv-textarea"
                    id={`discover-${key}`}
                    rows={3}
                    value={String(form[key] ?? '')}
                    onChange={(event) => setForm({ ...form, [key]: event.target.value })}
                  />
                ) : (
                  <input
                    className="nv-input"
                    id={`discover-${key}`}
                    type={kind === 'date' ? 'date' : kind === 'url' ? 'url' : 'text'}
                    value={String(form[key] ?? '')}
                    onChange={(event) => setForm({ ...form, [key]: event.target.value })}
                  />
                )}
              </div>
            ))}
            {(
              [
                ['category', 'Category', tax?.categories ?? [String(form.category)]],
                ['location_scope', 'Location scope', tax?.location_scopes ?? [String(form.location_scope)]],
                ['delivery_format', 'Format', ['', ...(tax?.delivery_formats ?? [])]],
                ['funding_type', 'Funding type', ['', ...(tax?.funding_types.map((t) => t.key) ?? [])]],
                ['funding_currency', 'Funding currency', ['', ...(tax?.currencies ?? [])]],
              ] as Array<[string, string, string[]]>
            ).map(([key, label, options]) => (
              <div key={key}>
                <label className="nv-label" htmlFor={`discover-${key}`}>
                  {label}
                </label>
                <select
                  className="nv-select"
                  id={`discover-${key}`}
                  value={String(form[key] ?? '')}
                  onChange={(event) => setForm({ ...form, [key]: event.target.value })}
                >
                  {options.map((option) => (
                    <option key={option} value={option}>
                      {option ? optionLabel(key, option, tax) : key === 'funding_type' ? 'No funding' : 'Not stated'}
                    </option>
                  ))}
                </select>
              </div>
            ))}
            {(
              [
                ['categories', 'Extra categories', tax?.categories],
                ['disciplines', 'Disciplines', tax?.disciplines],
                ['levels', 'Levels', tax?.levels],
              ] as Array<[string, string, string[] | undefined]>
            ).map(([key, label, allowed]) => (
              <div key={key}>
                <label className="nv-label" htmlFor={`discover-${key}`}>
                  {label}
                </label>
                <input
                  className="nv-input"
                  id={`discover-${key}`}
                  value={String(form[key] ?? '')}
                  onChange={(event) => setForm({ ...form, [key]: event.target.value })}
                />
                {allowed ? <span className="nv-field__hint">{allowed.join(', ')}</span> : null}
              </div>
            ))}
          </div>
          <div className="nv-row">
            {(
              [
                ['is_rolling', 'No closing date published'],
                ['is_partner', 'Signed Nelavista partner'],
                ['featured', 'Featured'],
                ['keep_when_closed', 'Keep as a closed record (publish after it closes, for reference)'],
              ] as Array<[string, string]>
            ).map(([key, label]) => (
              <label className="nv-check" key={key}>
                <input
                  checked={Boolean(form[key])}
                  type="checkbox"
                  onChange={(event) => setForm({ ...form, [key]: event.target.checked })}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
          <div className="nv-row">
            <button
              className="nv-button"
              disabled={busy || String(form.title ?? '').trim().length < 2}
              type="button"
              onClick={() => void save()}
            >
              {editing === 'new' ? 'Save draft' : 'Save changes'}
            </button>
            <button className="nv-button nv-button--ghost" type="button" onClick={() => setEditing(null)}>
              Close
            </button>
          </div>
        </Panel>
      ) : null}

      <Panel
        title="Listings"
        actions={
          <select
            aria-label="Filter listings"
            className="nv-select"
            value={state}
            onChange={(event) => setState(event.target.value)}
          >
            {STATES.map((option) => (
              <option key={option} value={option}>
                {option ? option.replace(/_/g, ' ') : 'All listings'}
              </option>
            ))}
          </select>
        }
      >
        {rows.resource.status === 'loading' ? <Skeleton lines={4} /> : null}
        {rows.resource.status === 'error' ? (
          <ErrorState title="Listings did not load" body={rows.resource.message} />
        ) : null}
        {rows.resource.status === 'ready' && rows.resource.data.opportunities.length === 0 ? (
          <EmptyState title="No listings here" body="Use New listing to add one from its official page." />
        ) : null}
        {rows.resource.status === 'ready' && rows.resource.data.opportunities.length > 0 ? (
          <ul className="nv-list nv-list--ruled">
            {rows.resource.data.opportunities.map((row) => (
              <li key={row.id}>
                <div className="nv-row nv-row--between" style={{ alignItems: 'flex-start' }}>
                  <div style={{ minWidth: 0 }}>
                    <p className="nv-h4">
                      #{row.id} {row.title}
                    </p>
                    <p className="nv-meta">
                      {[
                        row.organization,
                        row.category.replace(/_/g, ' '),
                        row.status.replace(/_/g, ' '),
                        row.deadline ? `closes ${shortDate(row.deadline)}` : row.is_rolling ? 'rolling' : '',
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                    <p className="nv-meta">
                      {[
                        `${row.save_count} saved`,
                        `${row.applied_count} applied`,
                        row.open_report_count ? `${row.open_report_count} open report(s)` : '',
                        row.is_published && row.needs_recheck ? 'due a re-check' : '',
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                  </div>
                  <div className="nv-row" style={{ gap: 'var(--nv-space-xs)' }}>
                    <Badge tone={row.verification_status === 'verified' ? 'success' : 'warning'}>
                      {row.verification_status}
                    </Badge>
                    <Badge tone={row.is_published ? 'success' : 'neutral'}>
                      {row.is_archived ? 'archived' : row.is_published ? 'published' : 'draft'}
                    </Badge>
                  </div>
                </div>
                <div className="nv-row" style={{ marginTop: 'var(--nv-space-sm)' }}>
                  <button
                    className="nv-button nv-button--secondary nv-button--sm"
                    type="button"
                    onClick={() => open(row)}
                  >
                    Edit
                  </button>
                  {actionsFor(row).map((action) => (
                    <button
                      className="nv-button nv-button--ghost nv-button--sm"
                      disabled={busy}
                      key={action}
                      type="button"
                      onClick={() => void act(row, action)}
                    >
                      {action.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </Panel>
    </div>
  );
}
