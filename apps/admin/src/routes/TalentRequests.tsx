/**
 * Talent requests: employer intake from the public /hire form.
 *
 * Every request is also emailed to the team inbox; this queue is where the work
 * is tracked. A request moves new -> contacted -> qualified -> closed. The API
 * owns the transition table and answers each detail read with the moves allowed
 * next, so the screen offers only those. Every status or notes change is written
 * to the audit trail, shown under the request.
 *
 * Not the talent directory (`#/talent`), which lists students. Nothing here is
 * about a student, and nothing here is visible to an employer.
 */
import type { TalentRequestDetailOut, TalentRequestListOut, TalentRequestOut } from '@nelavista/api-client';
import {
  Badge,
  Banner,
  Button,
  EmptyState,
  ErrorNote,
  ErrorState,
  PageHeader,
  Panel,
  Skeleton,
} from '@nelavista/ui';
import { Inbox } from 'lucide-react';
import * as React from 'react';

import { when } from '../lib/format';
import { ApiError, http } from '../lib/http';
import { useResource } from '../lib/resource';

const STATUSES = ['new', 'contacted', 'qualified', 'closed'] as const;
type Status = (typeof STATUSES)[number];

const STATUS_LABEL: Record<Status, string> = {
  new: 'New',
  contacted: 'Contacted',
  qualified: 'Qualified',
  closed: 'Closed',
};

const STATUS_TONE: Record<Status, 'info' | 'warning' | 'success' | 'neutral'> = {
  new: 'info',
  contacted: 'warning',
  qualified: 'success',
  closed: 'neutral',
};

const HEADCOUNT: Record<string, string> = {
  '1': '1 person',
  '2-5': '2-5 people',
  '6-15': '6-15 people',
  '16+': '16 or more',
};
const TIMELINE: Record<string, string> = {
  asap: 'As soon as possible',
  '2_weeks': 'Within 2 weeks',
  '1_month': 'Within a month',
  '1_3_months': 'In 1-3 months',
  exploring: 'Just exploring',
};
const BUDGET: Record<string, string> = {
  lt_300: 'Under $300',
  '300_600': '$300-$600',
  '600_1200': '$600-$1,200',
  '1200_2500': '$1,200-$2,500',
  gt_2500: 'Over $2,500',
  discuss: 'Prefer to discuss',
};

const ACTION_LABEL: Record<string, string> = {
  'talent_request.received': 'Request received',
  'talent_request.status_changed': 'Status changed',
  'talent_request.notes_updated': 'Notes updated',
};

function statusBadge(status: string): JSX.Element {
  const known = (STATUSES as readonly string[]).includes(status) ? (status as Status) : null;
  return (
    <Badge status={status} tone={known ? STATUS_TONE[known] : 'neutral'}>
      {known ? STATUS_LABEL[known] : status}
    </Badge>
  );
}

function label(map: Record<string, string>, value: string | null | undefined): string {
  if (!value) return 'Not given';
  return map[value] ?? value;
}

/** `#/talent-requests/12` → 12; anything else → null. */
export function selectedId(route: string): number | null {
  const match = /^\/talent-requests\/(\d+)/.exec(route);
  return match ? Number(match[1]) : null;
}

export function TalentRequests({ route }: { route: string }): JSX.Element {
  const [filter, setFilter] = React.useState<Status | 'all'>('all');
  const listPath = filter === 'all' ? '/ops/talent-requests' : `/ops/talent-requests?status=${filter}`;
  const { resource, reload } = useResource<TalentRequestListOut>(listPath);
  const selected = selectedId(route);
  const counts = resource.status === 'ready' ? resource.data.counts : null;
  const total = counts ? STATUSES.reduce((sum, status) => sum + counts[status], 0) : 0;

  return (
    <div className="nv-stack">
      <PageHeader
        eyebrow="Employers"
        title="Talent requests"
        description="Requests from the public hire form. Each one is also emailed to the team inbox; reply there, then record where the request stands here."
        actions={
          counts ? (
            <Badge tone="info">
              {counts.new} new of {total}
            </Badge>
          ) : null
        }
      />

      {selected !== null ? <RequestDetail id={selected} onChanged={reload} /> : null}

      <Panel title="Queue">
        <div className="nv-row" role="group" aria-label="Filter by status">
          {(['all', ...STATUSES] as const).map((value) => (
            <Button
              aria-pressed={filter === value}
              key={value}
              size="sm"
              type="button"
              variant={filter === value ? 'primary' : 'ghost'}
              onClick={() => setFilter(value)}
            >
              {value === 'all' ? `All (${total})` : `${STATUS_LABEL[value]} (${counts ? counts[value] : 0})`}
            </Button>
          ))}
        </div>

        {resource.status === 'loading' ? <Skeleton lines={5} /> : null}
        {resource.status === 'error' ? (
          <ErrorState
            body={resource.message}
            action={
              <Button size="sm" type="button" variant="secondary" onClick={reload}>
                Try again
              </Button>
            }
          />
        ) : null}
        {resource.status === 'ready' ? (
          resource.data.requests.length === 0 ? (
            <EmptyState
              body={
                filter === 'all'
                  ? 'No employer has sent a request yet. They arrive here from the hire form on the public site.'
                  : 'No request has this status.'
              }
              icon={Inbox}
              title="No requests"
            />
          ) : (
            <div className="nv-table-wrap">
              <table className="nv-table">
                <thead>
                  <tr>
                    <th>Received</th>
                    <th>Company</th>
                    <th>Role</th>
                    <th>Contact</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {resource.data.requests.map((row: TalentRequestOut) => (
                    <tr key={row.id} aria-current={row.id === selected ? 'true' : undefined}>
                      <td>{when(row.created_at)}</td>
                      <td>{row.company}</td>
                      <td>{row.role}</td>
                      <td>
                        {row.contact_name}
                        <br />
                        <span className="nv-meta">{row.email}</span>
                      </td>
                      <td>{statusBadge(row.status)}</td>
                      <td>
                        <a
                          className="nv-button nv-button--ghost nv-button--sm"
                          href={`#/talent-requests/${row.id}`}
                        >
                          Open<span className="nv-sr-only"> request from {row.company}</span>
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : null}
      </Panel>
    </div>
  );
}

function RequestDetail({ id, onChanged }: { id: number; onChanged: () => void }): JSX.Element {
  const { resource, reload } = useResource<TalentRequestDetailOut>(`/ops/talent-requests/${id}`);
  const [detail, setDetail] = React.useState<TalentRequestDetailOut | null>(null);
  const [status, setStatus] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (resource.status !== 'ready') return;
    setDetail(resource.data);
    setStatus('');
    setNotes(resource.data.request.notes ?? '');
    setError(null);
    setSaved(null);
  }, [resource]);

  async function save(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!detail) return;
    const body: { status?: string; notes?: string } = {};
    if (status) body.status = status;
    if (notes !== (detail.request.notes ?? '')) body.notes = notes;
    if (Object.keys(body).length === 0) {
      setSaved('Nothing to save.');
      return;
    }
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      const next = await http.patch<TalentRequestDetailOut>(`/ops/talent-requests/${id}`, body);
      setDetail(next);
      setStatus('');
      setNotes(next.request.notes ?? '');
      setSaved('Saved. The change is in the audit trail below.');
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save this request.');
    } finally {
      setBusy(false);
    }
  }

  if (resource.status === 'loading' && !detail) {
    return (
      <Panel title="Request">
        <Skeleton lines={6} />
      </Panel>
    );
  }
  if (resource.status === 'error') {
    return (
      <Panel title="Request">
        <ErrorState
          body={resource.message}
          action={
            <Button size="sm" type="button" variant="secondary" onClick={reload}>
              Try again
            </Button>
          }
        />
      </Panel>
    );
  }
  if (!detail) return <></>;

  const row = detail.request;
  return (
    <Panel
      title={`Request #${row.id} · ${row.company}`}
      actions={
        <a className="nv-button nv-button--ghost nv-button--sm" href="#/talent-requests">
          Close
        </a>
      }
    >
      <div className="nv-grid--2">
        <dl className="nv-facts">
          <div>
            <dt>Status</dt>
            <dd>{statusBadge(row.status)}</dd>
          </div>
          <div>
            <dt>Received</dt>
            <dd>{when(row.created_at)}</dd>
          </div>
          <div>
            <dt>Contact</dt>
            <dd>
              {row.contact_name} · <a href={`mailto:${row.email}`}>{row.email}</a>
              {row.phone ? ` · ${row.phone}` : ''}
            </dd>
          </div>
          <div>
            <dt>Role / talent needed</dt>
            <dd>{row.role}</dd>
          </div>
          <div>
            <dt>Skills</dt>
            <dd>{row.skills ?? 'Not given'}</dd>
          </div>
          <div>
            <dt>Headcount</dt>
            <dd>{label(HEADCOUNT, row.headcount)}</dd>
          </div>
          <div>
            <dt>Start</dt>
            <dd>{label(TIMELINE, row.timeline)}</dd>
          </div>
          <div>
            <dt>Budget / person / month</dt>
            <dd>{label(BUDGET, row.budget)}</dd>
          </div>
          <div>
            <dt>About the work</dt>
            <dd style={{ whiteSpace: 'pre-wrap' }}>{row.details}</dd>
          </div>
        </dl>

        <form className="nv-stack" onSubmit={(event) => void save(event)}>
          <div>
            <label className="nv-label" htmlFor="talent-request-status">
              Move to
            </label>
            <select
              className="nv-select"
              disabled={busy || detail.allowed_statuses.length === 0}
              id="talent-request-status"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="">Keep as {STATUS_LABEL[row.status as Status] ?? row.status}</option>
              {detail.allowed_statuses.map((next) => (
                <option key={next} value={next}>
                  {STATUS_LABEL[next as Status] ?? next}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="nv-label" htmlFor="talent-request-notes">
              Internal notes
            </label>
            <textarea
              className="nv-textarea"
              disabled={busy}
              id="talent-request-notes"
              maxLength={4000}
              rows={6}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
            <span className="nv-field__hint">Only staff see these. The employer never does.</span>
          </div>
          <ErrorNote message={error} />
          {saved ? <Banner tone="success">{saved}</Banner> : null}
          <Button disabled={busy} type="submit">
            {busy ? 'Saving' : 'Save'}
          </Button>
        </form>
      </div>

      <h3 className="nv-h4">Audit trail</h3>
      {detail.history.length === 0 ? (
        <p className="nv-meta">No entries yet.</p>
      ) : (
        <ol className="nv-list">
          {detail.history.map((entry) => {
            const context = (entry.context ?? {}) as { from?: string; to?: string };
            return (
              <li key={entry.id}>
                <strong>{ACTION_LABEL[entry.action] ?? entry.action}</strong>
                {context.from && context.to ? ` · ${context.from} → ${context.to}` : ''}
                <span className="nv-meta">
                  {' '}
                  · {when(entry.created_at)}
                  {entry.actor_user_id ? ` · staff #${entry.actor_user_id}` : ' · public form'}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}
