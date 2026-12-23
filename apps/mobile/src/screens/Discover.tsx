/**
 * Discover: verified student opportunities (scholarships, internships,
 * fellowships, competitions…) ported from V1 (`bcad05b`).
 *
 * Nelavista checks each listing against the organiser's official source, but
 * the organisation runs the application and makes the decisions. The app opens
 * the application in the in-app browser and lets the student self-report that
 * they applied; it never submits anything to the organiser itself.
 *
 * The endpoints are being ported into the V2 API in parallel. Until they ship a
 * dev server answers 404, which renders as a calm error, never a crash.
 */
import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import * as React from 'react';
import { Share } from 'react-native';

import { ApiError, api } from '../lib/api';
import type {
  AppliedOut,
  CreatedOut,
  DiscoverCardOut,
  DiscoverDetailOut,
  DiscoverListOut,
  DiscoverMineOut,
  DiscoverReportReason,
  SavedOut,
} from '../lib/contracts';
import { useApi } from '../lib/useApi';
import {
  Badge,
  Body,
  Button,
  Card,
  Checkbox,
  Chips,
  Divider,
  Empty,
  ErrorText,
  Field,
  H2,
  IconButton,
  ListRow,
  Loading,
  Muted,
  Note,
  Row,
  Screen,
  Section,
  useNav,
} from '../ui';

const webBase = ((Constants.expoConfig?.extra ?? {}) as Record<string, string>).webBaseUrl ?? 'https://nelavista.com';

// ---------------------------------------------------------------------------
// Helpers (kept local: Gigs has its own copy so each screen file stands alone)
// ---------------------------------------------------------------------------

function useDebounced<T>(value: T, ms = 350): T {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

function humanize(value: string): string {
  const text = value.replace(/[_-]+/g, ' ').trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** `YYYY-MM-DD` as a local calendar date (no UTC shift). */
function formatDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  const date = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "18:00" -> "6:00 pm". Closing times are 24-hour HH:MM in WAT. */
function formatClosingTime(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  if (h === undefined || m === undefined || Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

function deadlineText(card: DiscoverCardOut): string {
  if (card.is_rolling) return 'Rolling deadline';
  const date = formatDate(card.deadline);
  if (date) {
    const time = card.deadline_time ? `, ${formatClosingTime(card.deadline_time)} WAT` : '';
    return card.status === 'closed' ? `Closed ${date}` : `Closes ${date}${time}`;
  }
  return card.deadline_note ?? 'Deadline not stated';
}

function daysLeftLabel(days: number | null | undefined): string {
  if (days === null || days === undefined) return 'Closing soon';
  if (days === 0) return 'Closing today';
  return `${days} day${days === 1 ? '' : 's'} left`;
}

/** "Up to ₦50 million grant. No equity, no repayment." (amount formatted by the API). */
function fundingText(card: DiscoverCardOut): string | null {
  const funding = card.funding;
  if (!funding) return null;
  const head = funding.amount_text ? `${funding.amount_text} ${funding.type_label.toLowerCase()}` : funding.type_label;
  return `${head}. ${funding.class_label}.`;
}

function isWebUrl(url: string | null | undefined): url is string {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
}

async function openWeb(url: string): Promise<void> {
  if (!isWebUrl(url)) throw new Error('Only web links can be opened.');
  await WebBrowser.openBrowserAsync(url.trim());
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

function CardBadges({ card }: { card: DiscoverCardOut }): JSX.Element | null {
  const badges: JSX.Element[] = [];
  if (card.verification_status === 'verified') badges.push(<Badge key="v" label="Verified" tone="info" />);
  if (card.is_partner) badges.push(<Badge key="p" label="Partner" tone="info" />);
  if (card.status === 'closing_soon') badges.push(<Badge key="c" label={daysLeftLabel(card.days_left)} tone="warn" />);
  if (card.status === 'closed') badges.push(<Badge key="x" label="Closed" tone="muted" />);
  if (card.applied) badges.push(<Badge key="a" label="Applied" tone="ok" />);
  else if (card.saved) badges.push(<Badge key="s" label="Saved" tone="muted" />);
  return badges.length > 0 ? <>{badges}</> : null;
}

function CardRow({ card, onPress }: { card: DiscoverCardOut; onPress: () => void }): JSX.Element {
  const funding = fundingText(card);
  return (
    <ListRow
      title={card.title}
      subtitle={card.organization}
      meta={`${humanize(card.category)}. ${deadlineText(card)}${funding ? ` ${funding}` : ''}`}
      badge={<CardBadges card={card} />}
      onPress={onPress}
    />
  );
}

// ---------------------------------------------------------------------------
// List
// ---------------------------------------------------------------------------

type StatusFilter = 'open' | 'closing_soon';
const STATUS_OPTIONS: ReadonlyArray<{ value: StatusFilter; label: string }> = [
  { value: 'open', label: 'Open' },
  { value: 'closing_soon', label: 'Closing soon' },
];

type FundingFilter = 'any' | 'non_dilutive' | 'dilutive' | 'debt';
const FUNDING_OPTIONS: ReadonlyArray<{ value: FundingFilter; label: string }> = [
  { value: 'any', label: 'Offers money' },
  { value: 'non_dilutive', label: 'No equity, no repayment' },
  { value: 'dilutive', label: 'Takes equity' },
  { value: 'debt', label: 'Must be repaid' },
];

export function DiscoverScreen({ category: initialCategory }: { category?: string }): JSX.Element {
  const nav = useNav();
  const [category, setCategory] = React.useState<string | null>(initialCategory ?? null);
  const [status, setStatus] = React.useState<StatusFilter | null>(null);
  const [funding, setFunding] = React.useState<FundingFilter | null>(null);
  const [verified, setVerified] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const q = useDebounced(query.trim());

  const params = new URLSearchParams();
  if (category) params.set('category', category);
  if (q) params.set('q', q);
  if (status) params.set('status', status);
  if (funding) params.set('funding', funding);
  if (verified) params.set('verified', 'true');
  const qs = params.toString();
  const { remote, reload } = useApi<DiscoverListOut>(`/discover${qs ? `?${qs}` : ''}`);

  // Keep the category chips stable while a filtered request loads.
  const [categories, setCategories] = React.useState<string[]>(initialCategory ? [initialCategory] : []);
  React.useEffect(() => {
    if (remote.status === 'ready' && remote.data.categories.length > 0) setCategories(remote.data.categories);
  }, [remote]);

  const filtered = Boolean(category || q || status || funding || verified);
  function clear(): void {
    setCategory(null);
    setStatus(null);
    setFunding(null);
    setVerified(false);
    setQuery('');
  }

  return (
    <Screen
      title="Discover"
      onBack={nav.back}
      onRefresh={reload}
      right={
        <IconButton label="Saved and applied" glyph="☆" onPress={() => nav.navigate({ name: 'discover-mine' })} />
      }
    >
      <Muted>
        Scholarships, fellowships, competitions and programmes that are open now. Each one is checked against the
        organiser's official page before it's listed.
      </Muted>

      <Field
        label="Search"
        placeholder="Try “scholarship”, “tech” or “finance”"
        value={query}
        onChangeText={setQuery}
        returnKeyType="search"
        autoCorrect={false}
      />
      {categories.length > 0 ? (
        <Chips
          options={categories.map((value) => ({ value, label: humanize(value) }))}
          value={category}
          onChange={setCategory}
          allLabel="All"
        />
      ) : null}
      <Chips options={STATUS_OPTIONS} value={status} onChange={setStatus} allLabel="Any deadline" />
      <Chips options={FUNDING_OPTIONS} value={funding} onChange={setFunding} allLabel="Any funding" />
      <Checkbox checked={verified} label="Verified only" onChange={setVerified} />

      {remote.status === 'loading' ? <Loading /> : null}
      {remote.status === 'error' ? (
        <Empty
          title="Discover did not load"
          body={remote.message}
          action={<Button label="Try again" tone="ghost" onPress={reload} />}
        />
      ) : null}
      {remote.status === 'ready' ? (
        remote.data.opportunities.length === 0 ? (
          filtered ? (
            <Empty
              title="No matches"
              body="Try a broader word, or remove a filter."
              action={<Button label="Clear search and filters" onPress={clear} />}
            />
          ) : (
            <Empty
              title="Nothing is open right now"
              body="We only list programmes we've confirmed are accepting applications. New ones appear here as soon as they're checked."
              action={<Button label="See closed programmes" onPress={() => nav.navigate({ name: 'discover-mine' })} />}
            />
          )
        ) : (
          remote.data.opportunities.map((card) => (
            <CardRow
              key={card.id}
              card={card}
              onPress={() => nav.navigate({ name: 'discover-detail', slug: card.slug })}
            />
          ))
        )
      ) : null}

      <Button label="Saved, applied and closed" tone="ghost" onPress={() => nav.navigate({ name: 'discover-mine' })} />
      <Muted>
        Nelavista lists programmes from their official sources and isn't affiliated with these organisations unless a
        listing says so. You always apply through the organiser's own application. Never pay anyone to “secure” a place.
      </Muted>
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// Detail
// ---------------------------------------------------------------------------

const REPORT_REASONS: ReadonlyArray<{ value: DiscoverReportReason; label: string }> = [
  { value: 'expired', label: 'Expired' },
  { value: 'broken_link', label: 'Broken link' },
  { value: 'wrong_info', label: 'Wrong info' },
  { value: 'scam', label: 'Looks like a scam' },
  { value: 'other', label: 'Other' },
];

export function DiscoverDetailScreen({ slug }: { slug: string }): JSX.Element {
  const nav = useNav();
  const path = `/discover/${encodeURIComponent(slug)}`;
  const { remote, reload } = useApi<DiscoverDetailOut>(path);
  const [saved, setSaved] = React.useState<boolean | null>(null);
  const [applied, setApplied] = React.useState<boolean | null>(null);
  const [askApplied, setAskApplied] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [note, setNote] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  // A fresh read replaces any optimistic local state.
  React.useEffect(() => {
    if (remote.status === 'ready') {
      setSaved(null);
      setApplied(null);
    }
  }, [remote]);

  if (remote.status !== 'ready') {
    return (
      <Screen title="Opportunity" onBack={nav.back} onRefresh={reload}>
        {remote.status === 'loading' ? <Loading /> : null}
        {remote.status === 'error' ? (
          remote.code === 'discover_not_found' ? (
            <Empty
              title="This listing is no longer available"
              body="It may have closed or been taken down after a re-check."
              action={<Button label="Back to Discover" onPress={() => nav.replace({ name: 'discover' })} />}
            />
          ) : (
            <Empty
              title="This listing did not load"
              body={remote.message}
              action={<Button label="Try again" tone="ghost" onPress={reload} />}
            />
          )
        ) : null}
      </Screen>
    );
  }

  const opp = remote.data;
  const isSaved = saved ?? opp.saved;
  const isApplied = applied ?? opp.applied;
  const canApply = opp.status !== 'closed' && isWebUrl(opp.application_url);

  async function run(action: () => Promise<void>, fallback: string): Promise<void> {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err, fallback));
    } finally {
      setBusy(false);
    }
  }

  const toggleSave = (): Promise<void> =>
    run(async () => {
      const result = isSaved
        ? await api.del<SavedOut>(`/discover/${encodeURIComponent(slug)}/save`)
        : await api.post<SavedOut>(`/discover/${encodeURIComponent(slug)}/save`);
      setSaved(result.saved);
      setNote(result.saved ? 'Saved. It stays in Saved & applied.' : 'Removed from saved.');
    }, 'Could not update your saved list.');

  const markApplied = (): Promise<void> =>
    run(async () => {
      const result = await api.post<AppliedOut>(`/discover/${encodeURIComponent(slug)}/applied`);
      setApplied(result.applied);
      setAskApplied(false);
      setNote('Marked as applied. It moves to Saved & applied → Applied.');
    }, 'Could not mark this as applied.');

  const openApplication = (): Promise<void> =>
    run(async () => {
      if (!opp.application_url) return;
      await openWeb(opp.application_url);
      if (!isApplied) setAskApplied(true);
    }, 'Could not open the application.');

  const openLink = (url: string): Promise<void> => run(() => openWeb(url), 'Could not open the link.');

  async function share(): Promise<void> {
    const url = `${webBase}/opportunities/discover/${encodeURIComponent(opp.slug)}`;
    try {
      await Share.share({ title: opp.title, message: `${opp.title}\n${opp.organization}\n${url}`, url });
    } catch {
      // Dismissing the share sheet is not an error worth showing.
    }
  }

  const where = [opp.location, opp.delivery_format ? humanize(opp.delivery_format) : null].filter(Boolean).join(', ');
  const sections: Array<[string, string | null]> = [
    ['Overview', opp.description ?? null],
    ['Eligibility', opp.eligibility ?? null],
    ['What you get', opp.benefits ?? null],
    ["What you'll need", opp.requirements ?? null],
    ['How to apply', opp.application_steps ?? null],
    ['From the partner', opp.partner_note ?? null],
  ];
  const verifiedOn = formatDate(opp.verified_at);
  const checkedOn = formatDate(opp.last_checked_at);

  return (
    <Screen
      title="Opportunity"
      onBack={nav.back}
      onRefresh={reload}
      right={<IconButton label="Share this opportunity" glyph="↗" onPress={() => void share()} />}
    >
      <Card>
        <H2>{opp.title}</H2>
        <Muted>
          {humanize(opp.category)} from {opp.organization}
        </Muted>
        <Row>
          <CardBadges card={{ ...opp, saved: isSaved, applied: isApplied }} />
        </Row>
        <Body>{deadlineText(opp)}</Body>
        {opp.deadline_note && !opp.is_rolling && opp.deadline ? <Muted>{opp.deadline_note}</Muted> : null}
        {opp.summary ? <Body>{opp.summary}</Body> : null}
      </Card>

      {opp.funding ? (
        <Card tone="tinted">
          <H2>Funding</H2>
          <Body>{fundingText(opp)}</Body>
          {opp.funding.note ? <Muted>{opp.funding.note}</Muted> : null}
        </Card>
      ) : null}

      <Card>
        {opp.status === 'closed' ? (
          <Muted>Applications closed.</Muted>
        ) : canApply ? (
          <>
            <Button
              label="Open application"
              accessibilityHint={`Opens ${opp.organization}'s application in the in-app browser`}
              disabled={busy}
              onPress={() => void openApplication()}
            />
            <Muted>You apply on {opp.organization}'s own application. Come back and mark it when you're done.</Muted>
          </>
        ) : (
          <Muted>The application link isn't published yet. Save it to keep it in Saved & applied.</Muted>
        )}
        <Row>
          <Button
            label={isSaved ? 'Unsave' : 'Save'}
            tone="ghost"
            disabled={busy}
            onPress={() => void toggleSave()}
          />
          {isApplied ? (
            <Badge label="Applied" tone="ok" />
          ) : (
            <Button label="I applied" tone="ghost" disabled={busy} onPress={() => void markApplied()} />
          )}
        </Row>
        <Note message={note} />
        <ErrorText message={error} />
      </Card>

      {askApplied && !isApplied ? (
        <Card tone="tinted">
          <H2>Did you finish applying?</H2>
          <Muted>Mark it and it moves to Saved & applied → Applied, so you can keep track.</Muted>
          <Row>
            <Button label="Yes, I applied" tone="ghost" disabled={busy} onPress={() => void markApplied()} />
            <Button label="Not yet" tone="ghost" onPress={() => setAskApplied(false)} />
          </Row>
        </Card>
      ) : null}

      <Card tone="tinted">
        <H2>Who can apply</H2>
        <Body>{opp.eligible_summary ?? 'University students'}</Body>
        <Muted>Courses: {opp.disciplines.length > 0 ? opp.disciplines.map(humanize).join(', ') : 'Any course'}</Muted>
        {opp.levels.length > 0 ? <Muted>Levels: {opp.levels.map(humanize).join(', ')}</Muted> : null}
        {where ? <Muted>Where: {where}</Muted> : null}
      </Card>

      {sections
        .filter((entry): entry is [string, string] => Boolean(entry[1]))
        .map(([title, text]) => (
          <Card key={title}>
            <H2>{title}</H2>
            <Body>{text}</Body>
          </Card>
        ))}

      {opp.tags.length > 0 ? (
        <Row>
          {opp.tags.map((tag) => (
            <Badge key={tag} label={humanize(tag)} />
          ))}
        </Row>
      ) : null}

      <Section title="Source">
        <Card tone="tinted">
          {verifiedOn ? (
            <Muted>
              Verified by Nelavista against the official source on {verifiedOn}
              {checkedOn ? `, last re-checked ${checkedOn}` : ''}.
            </Muted>
          ) : null}
          <Body>
            Nelavista verifies listings, but {opp.organization} runs the application and makes the selection decisions.
            Confirm the details on the official page before you apply.
          </Body>
          {isWebUrl(opp.official_website) ? (
            <Button label="Official website" tone="ghost" onPress={() => void openLink(opp.official_website!)} />
          ) : null}
          {isWebUrl(opp.source_url) ? (
            <Button label="Official announcement" tone="ghost" onPress={() => void openLink(opp.source_url!)} />
          ) : null}
        </Card>
      </Section>

      <ReportProblem slug={slug} />
    </Screen>
  );
}

function ReportProblem({ slug }: { slug: string }): JSX.Element {
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState<DiscoverReportReason | null>(null);
  const [details, setDetails] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [sent, setSent] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function send(): Promise<void> {
    if (!reason) return;
    setBusy(true);
    setError(null);
    try {
      const body: { reason: DiscoverReportReason; details?: string } = { reason };
      if (details.trim()) body.details = details.trim();
      await api.post<CreatedOut>(`/discover/${encodeURIComponent(slug)}/report`, body);
      setSent(true);
      setOpen(false);
    } catch (err) {
      setError(errorMessage(err, 'Could not send your report.'));
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return <Note message="Thanks. The team will re-check this listing against the official source." />;
  }
  if (!open) {
    return <Button label="Report a problem with this listing" tone="ghost" onPress={() => setOpen(true)} />;
  }
  return (
    <Card>
      <H2>Report a problem</H2>
      <Muted>What's wrong?</Muted>
      <Chips options={REPORT_REASONS} value={reason} onChange={setReason} allLabel={null} />
      <Field
        label="Details (optional)"
        multiline
        maxLength={1000}
        value={details}
        onChangeText={setDetails}
      />
      <Muted>Never pay anyone to “secure” a place. If this listing asks you to, choose “Looks like a scam”.</Muted>
      <Divider />
      <Row>
        <Button label={busy ? 'Sending…' : 'Send report'} tone="ghost" disabled={!reason || busy} onPress={() => void send()} />
        <Button label="Cancel" tone="ghost" onPress={() => setOpen(false)} />
      </Row>
      <ErrorText message={error} />
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Saved, applied and closed
// ---------------------------------------------------------------------------

type MineTab = 'saved' | 'applied' | 'archive';
const MINE_TABS: ReadonlyArray<{ value: MineTab; label: string }> = [
  { value: 'saved', label: 'Saved' },
  { value: 'applied', label: 'Applied' },
  { value: 'archive', label: 'Closed programmes' },
];

export function DiscoverMineScreen({ initialTab = 'saved' }: { initialTab?: MineTab }): JSX.Element {
  const nav = useNav();
  const [tab, setTab] = React.useState<MineTab>(initialTab);
  const mine = useApi<DiscoverMineOut>('/discover/mine');
  const archive = useApi<DiscoverListOut>(tab === 'archive' ? '/discover/archive' : null);
  const active = tab === 'archive' ? archive : mine;

  const open = (card: DiscoverCardOut): void => nav.navigate({ name: 'discover-detail', slug: card.slug });
  const browse = <Button label="Browse Discover" onPress={() => nav.navigate({ name: 'discover' })} />;

  let rows: DiscoverCardOut[] = [];
  if (tab === 'archive' && archive.remote.status === 'ready') rows = archive.remote.data.opportunities;
  if (tab !== 'archive' && mine.remote.status === 'ready') rows = mine.remote.data[tab];

  return (
    <Screen title="Saved & applied" onBack={nav.back} onRefresh={active.reload}>
      <Chips options={MINE_TABS} value={tab} onChange={(value) => setTab(value ?? 'saved')} allLabel={null} />
      {active.remote.status === 'loading' ? <Loading /> : null}
      {active.remote.status === 'error' ? (
        <Empty
          title="This list did not load"
          body={active.remote.message}
          action={<Button label="Try again" tone="ghost" onPress={active.reload} />}
        />
      ) : null}
      {active.remote.status === 'ready' && rows.length === 0 ? (
        tab === 'saved' ? (
          <Empty title="Nothing saved yet" body="Save a programme and it stays here until its deadline." action={browse} />
        ) : tab === 'applied' ? (
          <Empty
            title="Nothing marked as applied"
            body="After you apply on the organiser's site, tap “I applied” on the listing to track it here."
            action={browse}
          />
        ) : (
          <Empty title="No closed programmes" body="Programmes move here after their deadline passes." action={browse} />
        )
      ) : null}
      {rows.map((card) => (
        <CardRow key={card.id} card={card} onPress={() => open(card)} />
      ))}
    </Screen>
  );
}
