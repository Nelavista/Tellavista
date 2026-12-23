/**
 * One Discover listing: what it is, who can apply, what to prepare, and the
 * official link out. The student applies on the organiser's own site; "I applied"
 * is their own note, and a report sends a listing back to our team to re-check.
 */
import type {
  DiscoverAppliedOut,
  DiscoverDetailOut,
  DiscoverReportOut,
  DiscoverSavedOut,
} from '@nelavista/api-client';
import { Badge, Banner, Button, ErrorNote, ErrorState, PageHeader, Panel, Select, Skeleton, Textarea } from '@nelavista/ui';
import { BadgeCheck, ExternalLink } from 'lucide-react';
import * as React from 'react';
import { Link, useParams } from 'react-router-dom';

import {
  daysLeftLabel,
  formatDeadline,
  formatDiscoverDate,
  fundingHeadline,
  labelFor,
  safeExternalUrl,
} from '../lib/discover';
import { ApiError, http } from '../lib/http';
import { useApiResource } from '../lib/resource';

const REPORT_REASONS = [
  { value: 'expired', label: 'It has closed or expired' },
  { value: 'broken_link', label: 'The application link is broken' },
  { value: 'wrong_info', label: 'Details are wrong (deadline, eligibility…)' },
  { value: 'scam', label: 'It looks like a scam or asks for payment' },
  { value: 'other', label: 'Something else' },
];

function TextBlock({ title, body }: { title: string; body: string | null | undefined }): JSX.Element | null {
  if (!body) return null;
  return (
    <Panel title={title}>
      {body.split(/\n{2,}/).map((para, i) => (
        <p key={i} style={{ whiteSpace: 'pre-line' }}>
          {para}
        </p>
      ))}
    </Panel>
  );
}

function errorMessage(err: unknown): string {
  return err instanceof ApiError ? err.message : 'That did not go through. Try again.';
}

export function DiscoverDetail(): JSX.Element {
  const { slug = '' } = useParams<{ slug: string }>();
  const { resource, reload } = useApiResource<DiscoverDetailOut>(`/discover/${encodeURIComponent(slug)}`);
  const [saved, setSaved] = React.useState<boolean | null>(null);
  const [applied, setApplied] = React.useState<boolean | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [reason, setReason] = React.useState('expired');
  const [details, setDetails] = React.useState('');
  const [reported, setReported] = React.useState(false);

  if (resource.status === 'loading') {
    return (
      <div className="nv-stack" aria-busy="true" aria-label="Loading this opportunity">
        <Skeleton height="2rem" width="55%" />
        <Skeleton lines={4} />
      </div>
    );
  }
  if (resource.status === 'off') {
    return (
      <div className="nv-stack">
        <PageHeader title="Opportunity" />
        <Banner tone="info">
          <p>Discover is not switched on for this environment yet.</p>
        </Banner>
      </div>
    );
  }
  if (resource.status !== 'ready') {
    return (
      <div className="nv-stack">
        <PageHeader title="Opportunity" />
        <ErrorState
          body={resource.message}
          action={
            resource.status === 'missing' ? (
              <Link className="nv-button nv-button--secondary nv-button--sm" to="/opportunities/discover">
                Back to Discover
              </Link>
            ) : (
              <Button size="sm" type="button" variant="secondary" onClick={reload}>
                Try again
              </Button>
            )
          }
        />
      </div>
    );
  }

  const opp = resource.data;
  const isSaved = saved ?? opp.saved;
  const isApplied = applied ?? opp.applied;
  const applyUrl = safeExternalUrl(opp.application_url);
  const website = safeExternalUrl(opp.official_website);
  const source = safeExternalUrl(opp.source_url);
  const base = `/discover/${encodeURIComponent(opp.slug)}`;
  const steps = (opp.application_steps ?? '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  async function toggleSave(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const res = isSaved
        ? await http.del<DiscoverSavedOut>(`${base}/save`)
        : await http.post<DiscoverSavedOut>(`${base}/save`);
      setSaved(res.saved);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function markApplied(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const res = await http.post<DiscoverAppliedOut>(`${base}/applied`);
      setApplied(res.applied);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function sendReport(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await http.post<DiscoverReportOut>(`${base}/report`, {
        reason,
        details: details.trim() || undefined,
      });
      setReported(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="nv-stack">
      <p className="nv-meta">
        <Link to="/opportunities/discover">Discover</Link> / {labelFor(opp.category)}
      </p>
      <PageHeader
        title={opp.title}
        description={opp.summary ?? undefined}
        actions={
          <>
            {opp.status === 'closed' ? (
              <Badge tone="neutral">Closed</Badge>
            ) : opp.status === 'closing_soon' ? (
              <Badge tone="warning">{daysLeftLabel(opp.days_left) ?? 'Closing soon'}</Badge>
            ) : (
              <Badge tone="success">Open</Badge>
            )}
            {opp.is_partner ? <Badge tone="info">Nelavista partner</Badge> : null}
          </>
        }
      />

      <Panel>
        <ul className="nv-list">
          <li>
            <strong>Organiser:</strong> {opp.organization}
          </li>
          <li>
            <strong>Deadline:</strong>{' '}
            {opp.deadline
              ? formatDeadline(opp.deadline, opp.deadline_time)
              : opp.is_rolling
                ? 'No closing date published'
                : 'Not stated by the organiser'}
            {opp.deadline_note ? ` — ${opp.deadline_note}` : ''}
          </li>
          {opp.funding ? (
            <li>
              <strong>Funding:</strong> {fundingHeadline(opp.funding)}. {opp.funding.class_label}.
              {opp.funding.note ? ` ${opp.funding.note}` : ''}
            </li>
          ) : null}
          {opp.eligible_summary ? (
            <li>
              <strong>Eligible:</strong> {opp.eligible_summary}
            </li>
          ) : null}
          {opp.location ? (
            <li>
              <strong>Where:</strong> {opp.location}
            </li>
          ) : null}
          {opp.verification_status === 'verified' ? (
            <li>
              <BadgeCheck aria-hidden="true" size={14} /> Verified by Nelavista against the official source
              {opp.last_checked_at ? `, last checked ${formatDiscoverDate(opp.last_checked_at)}` : ''}.
            </li>
          ) : null}
        </ul>
        <div className="nv-row" style={{ marginTop: 'var(--nv-space-sm)' }}>
          {applyUrl && opp.status !== 'closed' ? (
            <a className="nv-button nv-button--primary nv-button--sm" href={applyUrl} rel="noopener noreferrer" target="_blank">
              Apply on the official site
              <ExternalLink aria-hidden="true" size={14} />
            </a>
          ) : null}
          <Button disabled={busy} size="sm" type="button" variant="secondary" onClick={() => void toggleSave()}>
            {isSaved ? 'Remove from saved' : 'Save'}
          </Button>
          {isApplied ? (
            <Badge tone="success">You noted that you applied</Badge>
          ) : (
            <Button disabled={busy} size="sm" type="button" variant="ghost" onClick={() => void markApplied()}>
              I applied
            </Button>
          )}
        </div>
        <p className="nv-meta">
          You apply on the organiser's own site. Nelavista is not part of the selection
          {opp.is_partner ? '' : ' and is not a partner of this organiser'}, and never charges a fee to apply.
        </p>
        <ErrorNote message={error} />
      </Panel>

      <TextBlock title="About" body={opp.description} />
      <TextBlock title="Who can apply" body={opp.eligibility} />
      <TextBlock title="What you get" body={opp.benefits} />
      <TextBlock title="What you need" body={opp.requirements} />
      {steps.length > 0 ? (
        <Panel title="How to apply">
          <ol className="nv-list">
            {steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </Panel>
      ) : null}
      {opp.is_partner && opp.partner_note ? <TextBlock title="Partnership" body={opp.partner_note} /> : null}

      {website || source ? (
        <p className="nv-row nv-meta">
          {website ? (
            <a href={website} rel="noopener noreferrer" target="_blank">
              Official website
            </a>
          ) : null}
          {source ? (
            <a href={source} rel="noopener noreferrer" target="_blank">
              Where we verified it
            </a>
          ) : null}
        </p>
      ) : null}

      <Panel title="Something wrong with this listing?">
        {reported ? (
          <Banner tone="success">
            <p>Thanks. Our team will re-check this listing against the official source.</p>
          </Banner>
        ) : (
          <form className="nv-stack" onSubmit={(event) => void sendReport(event)}>
            <Select
              label="What is wrong?"
              options={REPORT_REASONS}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
            <Textarea
              label="Details (optional)"
              maxLength={1000}
              rows={3}
              value={details}
              onChange={(event) => setDetails(event.target.value)}
            />
            <div>
              <Button disabled={busy} size="sm" type="submit" variant="secondary">
                Report this listing
              </Button>
            </div>
          </form>
        )}
      </Panel>
    </div>
  );
}
