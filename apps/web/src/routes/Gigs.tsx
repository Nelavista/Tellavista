/**
 * Gigs: paid work that a provider or partner offers and pays for.
 *
 * This is deliberately not managed Work. The student applies on the provider's
 * own page, the provider pays, and "I applied" is the student's own record.
 * Everything shown comes from the API (provider text is plain text by then);
 * availability is the API's verdict, never recomputed here.
 */
import type { GigCardOut, GigListOut, GigMineOut } from '@nelavista/api-client';
import { Badge, Banner, Button, Checkbox, EmptyState, ErrorState, Field, PageHeader, Panel, Select, Skeleton } from '@nelavista/ui';
import { ArrowRight, Briefcase } from 'lucide-react';
import * as React from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { AVAILABILITY_TONE, gigMeta } from '../lib/gigs';
import { useApiResource } from '../lib/resource';

const LOCATION_OPTIONS = [
  { value: '', label: 'Anywhere' },
  { value: 'remote', label: 'Remote' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'onsite', label: 'On-site' },
];

function GigRow({ gig }: { gig: GigCardOut }): JSX.Element {
  return (
    <li>
      <div className="nv-row nv-row--between" style={{ alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0 }}>
          <Link className="nv-h3" to={`/opportunities/gigs/${gig.slug}`}>
            {gig.title}
          </Link>
          <p className="nv-meta">{gigMeta(gig)}</p>
        </div>
        <div className="nv-row" style={{ gap: 'var(--nv-space-xs)', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {gig.featured ? <Badge tone="info">Featured</Badge> : null}
          <Badge tone={AVAILABILITY_TONE[gig.availability] ?? 'neutral'}>{gig.availability_label}</Badge>
        </div>
      </div>
      {gig.summary ? <p className="nv-muted">{gig.summary}</p> : null}
      <p className="nv-meta">
        via {gig.provider.attribution_text ?? gig.provider.name}
        {gig.deadline ? ` · apply by ${gig.deadline}` : ''}
        {gig.saved ? ' · saved' : ''}
        {gig.applied ? ' · you applied' : ''}
      </p>
    </li>
  );
}

export function Gigs(): JSX.Element {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const category = params.get('category') ?? '';
  const locationType = params.get('location_type') ?? '';
  const paid = params.get('paid') === 'true';
  const saved = params.get('saved') === 'true';
  const [search, setSearch] = React.useState(q);

  const query = new URLSearchParams();
  if (q) query.set('q', q);
  if (category) query.set('category', category);
  if (locationType) query.set('location_type', locationType);
  if (paid) query.set('paid', 'true');
  if (saved) query.set('saved', 'true');
  const qs = query.toString();
  const { resource, reload } = useApiResource<GigListOut>(`/gigs${qs ? `?${qs}` : ''}`);
  const mine = useApiResource<GigMineOut>('/gigs/mine');

  function update(key: string, value: string | null): void {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  const header = (
    <PageHeader
      eyebrow="Opportunities"
      title="Gigs"
      description="Paid gigs from providers and partners we have checked. You apply on their site and they pay you directly. Nelavista does not handle the money."
      actions={
        <Link className="nv-button nv-button--ghost nv-button--sm" to="/opportunities">
          Managed work
        </Link>
      }
    />
  );

  if (resource.status === 'off') {
    return (
      <div className="nv-stack">
        {header}
        <Banner tone="info">
          <p>Gigs are not switched on for this environment yet.</p>
        </Banner>
      </div>
    );
  }

  const categories = resource.status === 'ready' ? resource.data.categories : [];
  const labels: Record<string, string> =
    resource.status === 'ready' ? (resource.data.category_labels ?? {}) : {};

  return (
    <div className="nv-stack">
      {header}

      <Panel title="Find a gig">
        <form
          className="nv-stack"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            update('q', search.trim() || null);
          }}
        >
          <div className="nv-grid">
            <Field
              label="Search"
              name="q"
              placeholder="Skill, title or organisation"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <Select
              label="Category"
              options={[
                { value: '', label: 'All categories' },
                ...categories.map((key) => ({ value: key, label: labels[key] ?? key })),
              ]}
              value={category}
              onChange={(event) => update('category', event.target.value || null)}
            />
            <Select
              label="Where"
              options={LOCATION_OPTIONS}
              value={locationType}
              onChange={(event) => update('location_type', event.target.value || null)}
            />
          </div>
          <div className="nv-row" style={{ flexWrap: 'wrap' }}>
            <Checkbox
              checked={paid}
              label="Pay is stated"
              onChange={(event) => update('paid', event.target.checked ? 'true' : null)}
            />
            <Checkbox
              checked={saved}
              label="Saved only"
              onChange={(event) => update('saved', event.target.checked ? 'true' : null)}
            />
            <Button size="sm" type="submit" variant="secondary">
              Search
            </Button>
          </div>
        </form>
      </Panel>

      <Panel
        title="Open gigs"
        actions={resource.status === 'ready' ? <Badge tone="info">{resource.data.gigs.length}</Badge> : null}
      >
        {resource.status === 'loading' ? (
          <div aria-busy="true" aria-label="Loading gigs">
            <Skeleton lines={3} />
            <Skeleton lines={3} />
          </div>
        ) : null}
        {resource.status === 'error' || resource.status === 'missing' ? (
          <ErrorState
            body={resource.message}
            action={
              <Button size="sm" type="button" variant="secondary" onClick={reload}>
                Try again
              </Button>
            }
          />
        ) : null}
        {resource.status === 'ready' && resource.data.gigs.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title={qs ? 'No gig matches these filters' : 'No gigs listed right now'}
            body={
              qs
                ? 'Clear a filter to see more.'
                : 'New gigs appear here when ops has checked them with the provider.'
            }
          />
        ) : null}
        {resource.status === 'ready' && resource.data.gigs.length > 0 ? (
          <ul className="nv-list nv-list--ruled">
            {resource.data.gigs.map((gig) => (
              <GigRow gig={gig} key={gig.id} />
            ))}
          </ul>
        ) : null}
      </Panel>

      {mine.resource.status === 'ready' && mine.resource.data.applied.length > 0 ? (
        <Panel title="Gigs you applied for">
          <ul className="nv-list nv-list--ruled">
            {mine.resource.data.applied.map((gig) => (
              <li key={gig.id}>
                <Link to={`/opportunities/gigs/${gig.slug}`}>{gig.title}</Link>
                <span className="nv-meta">
                  {' '}
                  · {gig.organization} · {gig.availability_label}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      <p className="nv-muted">
        Looking for work Nelavista manages and pays through Earnings?{' '}
        <Link to="/opportunities">
          See managed opportunities <ArrowRight aria-hidden="true" size={13} />
        </Link>
      </p>
    </div>
  );
}
