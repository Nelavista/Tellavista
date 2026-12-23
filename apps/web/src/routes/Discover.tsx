/**
 * Discover: verified student opportunities (scholarships, fellowships,
 * competitions...). Three screens share one card:
 *
 * * `Discover`        — the live feed, filtered by `?category=`, `?q=`, `?status=`,
 *                       `?funding=` and `?saved=true` (the URL is the state, so a link such as
 *                       the landing's Entrepreneurship card lands pre-filtered);
 * * `DiscoverMine`    — what the student saved and said they applied to;
 * * `DiscoverArchive` — closed listings, kept so a student can plan for next year.
 *
 * Status (open / closing soon / closed) comes from the API, which computes it from
 * the deadline; this screen never decides it.
 */
import type { DiscoverCardOut, DiscoverListOut, DiscoverMineOut } from '@nelavista/api-client';
import {
  Badge,
  Banner,
  Button,
  Checkbox,
  EmptyState,
  ErrorState,
  Field,
  PageHeader,
  Panel,
  Select,
  Skeleton,
} from '@nelavista/ui';
import { BadgeCheck, Compass } from 'lucide-react';
import * as React from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { FUNDING_FILTERS, daysLeftLabel, formatDeadline, fundingHeadline, labelFor } from '../lib/discover';
import { type Resource, useApiResource } from '../lib/resource';

function DiscoverNav({ current }: { current: 'feed' | 'mine' | 'archive' }): JSX.Element {
  const items: Array<[typeof current, string, string]> = [
    ['feed', '/opportunities/discover', 'Open now'],
    ['mine', '/opportunities/discover/mine', 'Saved & applied'],
    ['archive', '/opportunities/discover/archive', 'Closed'],
  ];
  return (
    <nav aria-label="Discover" className="nv-row">
      {items.map(([key, to, label]) => (
        <Link
          key={key}
          aria-current={current === key ? 'page' : undefined}
          className={`nv-button nv-button--sm ${current === key ? 'nv-button--secondary' : 'nv-button--ghost'}`}
          to={to}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

function statusBadge(card: DiscoverCardOut): JSX.Element {
  if (card.status === 'closed') return <Badge tone="neutral">Closed</Badge>;
  if (card.status === 'closing_soon') {
    return <Badge tone="warning">{daysLeftLabel(card.days_left) ?? 'Closing soon'}</Badge>;
  }
  return <Badge tone="success">Open</Badge>;
}

function deadlineLine(card: DiscoverCardOut): string {
  if (card.deadline) return `Deadline: ${formatDeadline(card.deadline, card.deadline_time)}`;
  if (card.is_rolling) return 'No closing date published';
  return 'Deadline not stated by the organiser';
}

export function DiscoverCard({ card }: { card: DiscoverCardOut }): JSX.Element {
  return (
    <li>
      <div className="nv-row nv-row--between" style={{ alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0 }}>
          <Link className="nv-h3" to={`/opportunities/discover/${card.slug}`}>
            {card.title}
          </Link>
          <p className="nv-meta">
            {card.organization}, {labelFor(card.category)}
            {card.location ? `, ${card.location}` : ''}
          </p>
        </div>
        <div className="nv-row" style={{ gap: 'var(--nv-space-xs)' }}>
          {card.featured ? <Badge tone="info">Featured</Badge> : null}
          {statusBadge(card)}
        </div>
      </div>
      {card.summary ? <p className="nv-muted">{card.summary}</p> : null}
      {card.funding ? (
        <p className="nv-meta">
          <strong>{fundingHeadline(card.funding)}</strong>. {card.funding.class_label}.
        </p>
      ) : null}
      <p className="nv-meta">
        {card.verification_status === 'verified' ? (
          <>
            <BadgeCheck aria-hidden="true" size={14} /> Verified by Nelavista.{' '}
          </>
        ) : null}
        {deadlineLine(card)}
        {card.saved ? '. Saved' : ''}
        {card.applied ? '. You applied' : ''}
      </p>
    </li>
  );
}

function CardList({ cards }: { cards: DiscoverCardOut[] }): JSX.Element {
  return (
    <ul className="nv-list nv-list--ruled">
      {cards.map((card) => (
        <DiscoverCard card={card} key={card.id} />
      ))}
    </ul>
  );
}

function Gate<T>({
  resource,
  reload,
  title,
  children,
}: {
  resource: Resource<T>;
  reload: () => void;
  title: string;
  children: (data: T) => JSX.Element;
}): JSX.Element {
  if (resource.status === 'loading') {
    return (
      <div className="nv-stack" aria-busy="true" aria-label={`Loading ${title.toLowerCase()}`}>
        <Skeleton height="2rem" width="45%" />
        <Skeleton lines={3} />
        <Skeleton lines={3} />
      </div>
    );
  }
  if (resource.status === 'off') {
    return (
      <div className="nv-stack">
        <PageHeader title={title} />
        <Banner tone="info">
          <p>Discover is not switched on for this environment yet.</p>
        </Banner>
      </div>
    );
  }
  if (resource.status !== 'ready') {
    return (
      <div className="nv-stack">
        <PageHeader title={title} />
        <ErrorState
          body={resource.message}
          action={
            <Button size="sm" type="button" variant="secondary" onClick={reload}>
              Try again
            </Button>
          }
        />
      </div>
    );
  }
  return children(resource.data);
}

export function Discover(): JSX.Element {
  const [params, setParams] = useSearchParams();
  const category = params.get('category') ?? '';
  const q = params.get('q') ?? '';
  const status = params.get('status') ?? '';
  const funding = params.get('funding') ?? '';
  const saved = params.get('saved') === 'true';
  const [draft, setDraft] = React.useState(q);

  const query = new URLSearchParams();
  if (category) query.set('category', category);
  if (q) query.set('q', q);
  if (status === 'open' || status === 'closing_soon') query.set('status', status);
  if (FUNDING_FILTERS.some((option) => option.value === funding)) query.set('funding', funding);
  if (saved) query.set('saved', 'true');
  const qs = query.toString();
  const { resource, reload } = useApiResource<DiscoverListOut>(`/discover${qs ? `?${qs}` : ''}`);

  function update(key: string, value: string): void {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  return (
    <Gate reload={reload} resource={resource} title="Discover">
      {(data) => {
        const categories = Array.from(new Set([...data.categories, ...(category ? [category] : [])]));
        return (
          <div className="nv-stack">
            <PageHeader
              title="Discover"
              description="Scholarships, fellowships, competitions and programmes our team has checked against the official source. You apply on the organiser's own site."
              actions={<DiscoverNav current="feed" />}
            />
            <form
              className="nv-row"
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                update('q', draft.trim());
              }}
            >
              <Field
                label="Search"
                name="q"
                placeholder="e.g. finance, hackathon, LASU"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
              />
              <Select
                label="Category"
                value={category}
                onChange={(event) => update('category', event.target.value)}
                options={[
                  { value: '', label: 'All categories' },
                  ...categories.map((key) => ({ value: key, label: labelFor(key) })),
                ]}
              />
              <Select
                label="Deadline"
                value={status}
                onChange={(event) => update('status', event.target.value)}
                options={[
                  { value: '', label: 'Any open' },
                  { value: 'closing_soon', label: 'Closing within 14 days' },
                  { value: 'open', label: 'More than 14 days left' },
                ]}
              />
              <Select
                label="Funding"
                value={funding}
                onChange={(event) => update('funding', event.target.value)}
                options={[{ value: '', label: 'Any' }, ...FUNDING_FILTERS]}
              />
              <Checkbox
                checked={saved}
                label="Saved only"
                onChange={(event) => update('saved', event.target.checked ? 'true' : '')}
              />
              <Button size="sm" type="submit" variant="secondary">
                Search
              </Button>
            </form>
            <Panel
              title="Open now"
              actions={<Badge tone="info">{data.opportunities.length}</Badge>}
            >
              {data.opportunities.length === 0 ? (
                <EmptyState
                  body={
                    qs
                      ? 'Nothing open matches these filters. Clear them, or look at what closed recently.'
                      : 'New verified opportunities appear here as our team checks them.'
                  }
                  icon={Compass}
                  title="Nothing to show yet"
                  action={
                    qs ? (
                      <Link className="nv-button nv-button--secondary nv-button--sm" to="/opportunities/discover">
                        Clear filters
                      </Link>
                    ) : undefined
                  }
                />
              ) : (
                <CardList cards={data.opportunities} />
              )}
            </Panel>
          </div>
        );
      }}
    </Gate>
  );
}

export function DiscoverMine(): JSX.Element {
  const { resource, reload } = useApiResource<DiscoverMineOut>('/discover/mine');
  return (
    <Gate reload={reload} resource={resource} title="Saved & applied">
      {(data) => (
        <div className="nv-stack">
          <PageHeader
            title="Saved & applied"
            description="Your own list. “Applied” is your note to yourself; only the organiser can confirm an application."
            actions={<DiscoverNav current="mine" />}
          />
          <Panel title="Saved" actions={<Badge tone="info">{data.saved.length}</Badge>}>
            {data.saved.length === 0 ? (
              <EmptyState icon={Compass} title="Nothing saved yet" body="Save a listing to keep it here." />
            ) : (
              <CardList cards={data.saved} />
            )}
          </Panel>
          <Panel title="Applied" actions={<Badge tone="info">{data.applied.length}</Badge>}>
            {data.applied.length === 0 ? (
              <EmptyState
                icon={Compass}
                title="No applications noted"
                body="After applying on the organiser's site, mark it here to keep track."
              />
            ) : (
              <CardList cards={data.applied} />
            )}
          </Panel>
        </div>
      )}
    </Gate>
  );
}

export function DiscoverArchive(): JSX.Element {
  const { resource, reload } = useApiResource<DiscoverListOut>('/discover/archive');
  return (
    <Gate reload={reload} resource={resource} title="Closed opportunities">
      {(data) => (
        <div className="nv-stack">
          <PageHeader
            title="Closed opportunities"
            description="Programmes whose deadline has passed. Many run every year, so this is a good place to plan ahead."
            actions={<DiscoverNav current="archive" />}
          />
          <Panel title="Closed" actions={<Badge tone="neutral">{data.opportunities.length}</Badge>}>
            {data.opportunities.length === 0 ? (
              <EmptyState icon={Compass} title="Nothing has closed yet" />
            ) : (
              <CardList cards={data.opportunities} />
            )}
          </Panel>
        </div>
      )}
    </Gate>
  );
}
