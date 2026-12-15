/**
 * One gig: what it is, who pays, and the official link to apply.
 *
 * The application happens on the provider's page, so this screen offers three
 * honest actions only: open the official listing, save it, and record "I
 * applied" for your own tracking. Links are opened only when they are http(s);
 * the API already refuses anything else, and this is the second lock.
 */
import type { GigAppliedOut, GigDetailOut, GigSavedOut } from '@nelavista/api-client';
import { Badge, Banner, Button, ErrorState, PageHeader, Panel, Skeleton } from '@nelavista/ui';
import { Bookmark, BookmarkCheck, ExternalLink } from 'lucide-react';
import * as React from 'react';
import { Link, useParams } from 'react-router-dom';

import { AVAILABILITY_TONE, gigMeta, safeHref } from '../lib/gigs';
import { ApiError, http } from '../lib/http';
import { useApiResource } from '../lib/resource';

function TextBlock({ title, body }: { title: string; body: string | null | undefined }): JSX.Element | null {
  if (!body) return null;
  return (
    <Panel title={title}>
      {/* Plain text from the API, shown as text: line breaks kept, never parsed as markup. */}
      <p style={{ whiteSpace: 'pre-line' }}>{body}</p>
    </Panel>
  );
}

export function GigDetail(): JSX.Element {
  const { slug = '' } = useParams<{ slug: string }>();
  const { resource, reload } = useApiResource<GigDetailOut>(`/gigs/${encodeURIComponent(slug)}`);
  const [saved, setSaved] = React.useState<boolean | null>(null);
  const [applied, setApplied] = React.useState<boolean | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  if (resource.status === 'loading') {
    return (
      <div className="nv-stack" aria-busy="true" aria-label="Loading this gig">
        <Skeleton height="2rem" width="55%" />
        <Skeleton lines={4} />
      </div>
    );
  }

  if (resource.status !== 'ready') {
    return (
      <div className="nv-stack">
        <PageHeader eyebrow="Gig" title="Gig" />
        {resource.status === 'off' ? (
          <Banner tone="info">
            <p>Gigs are not switched on for this environment yet.</p>
          </Banner>
        ) : (
          <ErrorState
            body={resource.message}
            action={
              resource.status === 'error' ? (
                <Button size="sm" type="button" variant="secondary" onClick={reload}>
                  Try again
                </Button>
              ) : undefined
            }
          />
        )}
        <p className="nv-muted">
          <Link to="/opportunities/gigs">All gigs</Link>
        </p>
      </div>
    );
  }

  const gig = resource.data;
  const isSaved = saved ?? gig.saved;
  const isApplied = applied ?? gig.applied;
  const applyHref = safeHref(gig.application_url);
  const sourceHref = safeHref(gig.source_url);
  const via = gig.provider.attribution_text ?? gig.provider.name;

  async function toggleSave(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const path = `/gigs/${encodeURIComponent(gig.slug)}/save`;
      const result = isSaved ? await http.del<GigSavedOut>(path) : await http.post<GigSavedOut>(path);
      setSaved(result.saved);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update your saved gigs.');
    } finally {
      setBusy(false);
    }
  }

  async function markApplied(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const result = await http.post<GigAppliedOut>(`/gigs/${encodeURIComponent(gig.slug)}/applied`);
      setApplied(result.applied);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not record that.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="nv-stack">
      <PageHeader
        eyebrow={`Gig · via ${via}`}
        title={gig.title}
        description={gigMeta(gig)}
        actions={<Badge tone={AVAILABILITY_TONE[gig.availability] ?? 'neutral'}>{gig.availability_label}</Badge>}
      />

      <Banner tone="info">
        <p>
          This is not a Nelavista job. {gig.organization} (listed via {via}) handles the application and pays you
          directly; Nelavista does not take a cut or hold the money.
        </p>
      </Banner>

      {gig.availability === 'unknown' ? (
        <Banner tone="warning">
          <p>Nobody has confirmed this listing is still open recently. Check the official page before you apply.</p>
        </Banner>
      ) : null}

      {gig.summary ? <p className="nv-lede">{gig.summary}</p> : null}

      <Panel title="At a glance">
        <ul className="nv-list">
          <li>Pay: {gig.pay_label}</li>
          {gig.work_type ? <li>Type: {gig.work_type.replace(/_/g, ' ')}</li> : null}
          {gig.deadline ? <li>Apply by: {gig.deadline}</li> : null}
          {gig.skills.length > 0 ? <li>Skills: {gig.skills.join(', ')}</li> : null}
          {gig.last_verified_at ? (
            <li>Last checked open: {new Date(gig.last_verified_at).toLocaleDateString()}</li>
          ) : null}
        </ul>
      </Panel>

      <TextBlock body={gig.description} title="About the gig" />
      <TextBlock body={gig.requirements} title="Requirements" />
      <TextBlock body={gig.eligibility} title="Who can apply" />

      {error ? (
        <Banner tone="danger">
          <p>{error}</p>
        </Banner>
      ) : null}

      <Panel title="Apply">
        <div className="nv-row" style={{ flexWrap: 'wrap' }}>
          {applyHref && gig.status === 'open' ? (
            <a className="nv-button" href={applyHref} rel="noopener noreferrer nofollow" target="_blank">
              Apply on {via}
              <ExternalLink aria-hidden="true" size={15} />
              <span className="nv-sr-only"> (opens in a new tab)</span>
            </a>
          ) : (
            <p className="nv-muted">This gig is closed to new applications.</p>
          )}
          <Button disabled={busy} type="button" variant="secondary" onClick={() => void toggleSave()}>
            {isSaved ? <BookmarkCheck aria-hidden="true" size={15} /> : <Bookmark aria-hidden="true" size={15} />}
            {isSaved ? 'Saved' : 'Save'}
          </Button>
          <Button disabled={busy || isApplied} type="button" variant="ghost" onClick={() => void markApplied()}>
            {isApplied ? 'You applied' : 'I applied'}
          </Button>
        </div>
        <p className="nv-meta">
          &ldquo;I applied&rdquo; is your own record for tracking; {via} never tells us the outcome.
          {sourceHref ? (
            <>
              {' '}
              <a href={sourceHref} rel="noopener noreferrer nofollow" target="_blank">
                Original listing
              </a>
            </>
          ) : null}
        </p>
      </Panel>

      <p className="nv-muted">
        <Link to="/opportunities/gigs">All gigs</Link> · <Link to="/opportunities">Managed work</Link>
      </p>
    </div>
  );
}
