/**
 * Gigs: paid work listed by partner platforms, ported from V1.
 *
 * These are not Nelavista work. The provider (or the organisation behind the
 * listing) runs the application and pays you; Nelavista neither sees nor
 * changes the application and nothing shows up in Earnings. Managed work lives
 * under Matches / My work instead, and the two are kept visibly apart.
 *
 * Pay is in WHOLE currency units here (unlike managed work, which is in minor
 * units). The endpoints are being ported into the V2 API in parallel; a 404 on
 * a dev server renders as a calm error.
 */
import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import * as React from 'react';
import { Share } from 'react-native';

import { ApiError, api } from '../lib/api';
import type { AppliedOut, GigCardOut, GigDetailOut, GigListOut, GigMineOut, SavedOut } from '../lib/contracts';
import { useApi } from '../lib/useApi';
import {
  Badge,
  Body,
  Button,
  Card,
  Checkbox,
  Chips,
  Empty,
  ErrorText,
  Eyebrow,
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
// Helpers (local copy; see Discover.tsx)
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

function formatDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const date = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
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

/** Whole currency units, no cents. */
function money(value: number, currency: string | null | undefined): string {
  if (!currency) return value.toLocaleString();
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(value);
  } catch {
    return `${currency} ${value.toLocaleString()}`;
  }
}

const PAY_SUFFIX: Record<string, string> = {
  hourly: ' / hour',
  daily: ' / day',
  weekly: ' / week',
  monthly: ' / month',
  yearly: ' / year',
  annual: ' / year',
  fixed: ' fixed',
  per_task: ' / task',
};

function payLine(gig: GigCardOut): string {
  const { pay_min: min, pay_max: max, currency } = gig;
  if (min == null && max == null) return gig.pay_text ?? 'Pay not stated';
  const suffix = PAY_SUFFIX[gig.pay_type] ?? '';
  if (min != null && max != null && min !== max) return `${money(min, currency)} – ${money(max, currency)}${suffix}`;
  if (min != null && max == null) return `From ${money(min, currency)}${suffix}`;
  if (min == null && max != null) return `Up to ${money(max, currency)}${suffix}`;
  return `${money((min ?? max) as number, currency)}${suffix}`;
}

function whereLine(gig: GigCardOut): string {
  return [humanize(gig.location_type), gig.location].filter(Boolean).join(' · ');
}

function GigBadges({ gig }: { gig: GigCardOut }): JSX.Element | null {
  const badges: JSX.Element[] = [];
  if (gig.featured) badges.push(<Badge key="f" label="Featured" tone="info" />);
  if (gig.status === 'closed') badges.push(<Badge key="x" label="Closed" tone="muted" />);
  if (gig.applied) badges.push(<Badge key="a" label="Applied" tone="ok" />);
  else if (gig.saved) badges.push(<Badge key="s" label="Saved" tone="muted" />);
  return badges.length > 0 ? <>{badges}</> : null;
}

function GigRow({ gig, onPress }: { gig: GigCardOut; onPress: () => void }): JSX.Element {
  return (
    <ListRow
      title={gig.title}
      subtitle={`${gig.organization} · ${payLine(gig)}`}
      meta={`${whereLine(gig)} · Listed by ${gig.provider.name}`}
      badge={<GigBadges gig={gig} />}
      onPress={onPress}
    />
  );
}

// ---------------------------------------------------------------------------
// List
// ---------------------------------------------------------------------------

type LocationType = 'remote' | 'onsite' | 'hybrid';
const LOCATION_OPTIONS: ReadonlyArray<{ value: LocationType; label: string }> = [
  { value: 'remote', label: 'Remote' },
  { value: 'onsite', label: 'On site' },
  { value: 'hybrid', label: 'Hybrid' },
];

export function GigsScreen(): JSX.Element {
  const nav = useNav();
  const [category, setCategory] = React.useState<string | null>(null);
  const [locationType, setLocationType] = React.useState<LocationType | null>(null);
  const [paid, setPaid] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const q = useDebounced(query.trim());

  const params = new URLSearchParams();
  if (category) params.set('category', category);
  if (q) params.set('q', q);
  if (locationType) params.set('location_type', locationType);
  if (paid) params.set('paid', 'true');
  const qs = params.toString();
  const { remote, reload } = useApi<GigListOut>(`/gigs${qs ? `?${qs}` : ''}`);

  const [categories, setCategories] = React.useState<string[]>([]);
  React.useEffect(() => {
    if (remote.status === 'ready' && remote.data.categories.length > 0) setCategories(remote.data.categories);
  }, [remote]);

  const filtered = Boolean(category || q || locationType || paid);
  function clear(): void {
    setCategory(null);
    setLocationType(null);
    setPaid(false);
    setQuery('');
  }

  return (
    <Screen
      title="Gigs"
      onBack={nav.back}
      onRefresh={reload}
      right={<IconButton label="Saved and applied gigs" glyph="☆" onPress={() => nav.navigate({ name: 'gigs-mine' })} />}
    >
      <Muted>
        Paid work listed by partner platforms. You apply on their listing and the provider pays you, not Nelavista.
      </Muted>

      <Field
        label="Search"
        placeholder="Skill, role or company"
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
          allLabel="Any skill"
        />
      ) : null}
      <Chips options={LOCATION_OPTIONS} value={locationType} onChange={setLocationType} allLabel="Anywhere" />
      <Checkbox checked={paid} label="Paid only" onChange={setPaid} />

      {remote.status === 'loading' ? <Loading /> : null}
      {remote.status === 'error' ? (
        <Empty
          title="Gigs did not load"
          body={remote.message}
          action={<Button label="Try again" tone="ghost" onPress={reload} />}
        />
      ) : null}
      {remote.status === 'ready' ? (
        remote.data.gigs.length === 0 ? (
          filtered ? (
            <Empty
              title="No gigs match those filters"
              body="Try widening your search."
              action={<Button label="Clear search and filters" onPress={clear} />}
            />
          ) : (
            <Empty
              title="No gigs open right now"
              body="Partner listings sync regularly. Meanwhile, Matches shows Nelavista work that fits your proof."
              action={<Button label="See your matches" onPress={() => nav.navigate({ name: 'matches' })} />}
            />
          )
        ) : (
          remote.data.gigs.map((gig) => (
            <GigRow key={gig.id} gig={gig} onPress={() => nav.navigate({ name: 'gig', slug: gig.slug })} />
          ))
        )
      ) : null}

      <Muted>Never pay a fee to get a gig. If a listing asks you for money, stop.</Muted>
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// Detail
// ---------------------------------------------------------------------------

export function GigScreen({ slug }: { slug: string }): JSX.Element {
  const nav = useNav();
  const path = `/gigs/${encodeURIComponent(slug)}`;
  const { remote, reload } = useApi<GigDetailOut>(path);
  const [saved, setSaved] = React.useState<boolean | null>(null);
  const [applied, setApplied] = React.useState<boolean | null>(null);
  const [askApplied, setAskApplied] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [note, setNote] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (remote.status === 'ready') {
      setSaved(null);
      setApplied(null);
    }
  }, [remote]);

  if (remote.status !== 'ready') {
    return (
      <Screen title="Gig" onBack={nav.back} onRefresh={reload}>
        {remote.status === 'loading' ? <Loading /> : null}
        {remote.status === 'error' ? (
          <Empty
            title="This gig did not load"
            body={remote.message}
            action={<Button label="Back to Gigs" onPress={() => nav.replace({ name: 'gigs' })} />}
          />
        ) : null}
      </Screen>
    );
  }

  const gig = remote.data;
  const isSaved = saved ?? gig.saved;
  const isApplied = applied ?? gig.applied;
  const canApply = gig.status === 'open' && isWebUrl(gig.application_url);
  const provider = gig.provider.name;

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
      const result = isSaved ? await api.del<SavedOut>(`/gigs/${encodeURIComponent(slug)}/save`) : await api.post<SavedOut>(`/gigs/${encodeURIComponent(slug)}/save`);
      setSaved(result.saved);
      setNote(result.saved ? 'Saved. It stays in Saved & applied.' : 'Removed from saved.');
    }, 'Could not update your saved list.');

  const markApplied = (): Promise<void> =>
    run(async () => {
      const result = await api.post<AppliedOut>(`/gigs/${encodeURIComponent(slug)}/applied`);
      setApplied(result.applied);
      setAskApplied(false);
      setNote('Marked as applied. It moves to Saved & applied → Applied.');
    }, 'Could not mark this as applied.');

  const openApplication = (): Promise<void> =>
    run(async () => {
      if (!gig.application_url) return;
      await openWeb(gig.application_url);
      if (!isApplied) setAskApplied(true);
    }, 'Could not open the application.');

  async function share(): Promise<void> {
    const url = `${webBase}/opportunities/gigs/${encodeURIComponent(gig.slug)}`;
    try {
      await Share.share({ title: gig.title, message: `${gig.title} · ${gig.organization} · ${payLine(gig)}\n${url}`, url });
    } catch {
      // Dismissing the share sheet is not an error worth showing.
    }
  }

  const deadline = formatDate(gig.deadline);
  const posted = formatDate(gig.posted_at);
  const confirmed = formatDate(gig.last_verified_at);
  const sections: Array<[string, string | null]> = [
    ['About the gig', gig.description ?? null],
    ['Requirements', gig.requirements ?? null],
    ['Who can apply', gig.eligibility ?? null],
  ];

  return (
    <Screen
      title="Gig"
      onBack={nav.back}
      onRefresh={reload}
      right={<IconButton label="Share this gig" glyph="↗" onPress={() => void share()} />}
    >
      <Card>
        <Eyebrow>{humanize(gig.category)}</Eyebrow>
        <H2>{gig.title}</H2>
        <Muted>
          {gig.organization} · Listed by {provider}
        </Muted>
        <Row>
          <GigBadges gig={{ ...gig, saved: isSaved, applied: isApplied }} />
        </Row>
        <Body>{payLine(gig)}</Body>
        {gig.summary ? <Body>{gig.summary}</Body> : null}
      </Card>

      <Card>
        {gig.status === 'closed' ? (
          <Muted>No longer accepting applications.</Muted>
        ) : canApply ? (
          <>
            <Button
              label="Open application"
              accessibilityHint={`Opens ${provider}'s listing in the in-app browser`}
              disabled={busy}
              onPress={() => void openApplication()}
            />
            <Muted>
              You apply on {provider}'s listing for {gig.organization}. Nelavista doesn't see or change your application,
              and the provider pays you, not Nelavista.
            </Muted>
          </>
        ) : (
          <Muted>The application link isn't available. Check the original listing below.</Muted>
        )}
        <Row>
          <Button label={isSaved ? 'Unsave' : 'Save'} tone="ghost" disabled={busy} onPress={() => void toggleSave()} />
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
        <Muted>Where: {whereLine(gig)}</Muted>
        <Muted>Work type: {gig.work_type ? humanize(gig.work_type) : 'Not stated'}</Muted>
        <Muted>Deadline: {deadline ?? 'Not stated'}</Muted>
        {posted ? <Muted>Posted: {posted}</Muted> : null}
      </Card>

      {gig.skills.length > 0 ? (
        <Section title="Skills">
          <Row>
            {gig.skills.map((skill) => (
              <Badge key={skill} label={skill} />
            ))}
          </Row>
        </Section>
      ) : null}

      {sections
        .filter((entry): entry is [string, string] => Boolean(entry[1]))
        .map(([title, text]) => (
          <Card key={title}>
            <H2>{title}</H2>
            <Body>{text}</Body>
          </Card>
        ))}

      <Section title="Source">
        <Card tone="tinted">
          <Body>
            This is not a Nelavista gig. It is listed by {provider}, and hiring decisions are {gig.organization}'s alone.
          </Body>
          {gig.provider.attribution_text ? <Muted>{gig.provider.attribution_text}</Muted> : null}
          {confirmed ? <Muted>Last confirmed {confirmed}.</Muted> : null}
          {isWebUrl(gig.source_url) ? (
            <Button
              label={`Original listing on ${provider}`}
              tone="ghost"
              onPress={() => void run(() => openWeb(gig.source_url!), 'Could not open the link.')}
            />
          ) : null}
          <Muted>Never pay a fee to get a gig. If this listing asks you for money, stop.</Muted>
        </Card>
      </Section>
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// Saved and applied
// ---------------------------------------------------------------------------

type MineTab = 'saved' | 'applied';
const MINE_TABS: ReadonlyArray<{ value: MineTab; label: string }> = [
  { value: 'saved', label: 'Saved' },
  { value: 'applied', label: 'Applied' },
];

export function GigsMineScreen(): JSX.Element {
  const nav = useNav();
  const [tab, setTab] = React.useState<MineTab>('saved');
  const { remote, reload } = useApi<GigMineOut>('/gigs/mine');
  const rows = remote.status === 'ready' ? remote.data[tab] : [];
  const browse = <Button label="Browse gigs" onPress={() => nav.navigate({ name: 'gigs' })} />;

  return (
    <Screen title="Saved & applied gigs" onBack={nav.back} onRefresh={reload}>
      <Chips options={MINE_TABS} value={tab} onChange={(value) => setTab(value ?? 'saved')} allLabel={null} />
      {remote.status === 'loading' ? <Loading /> : null}
      {remote.status === 'error' ? (
        <Empty
          title="This list did not load"
          body={remote.message}
          action={<Button label="Try again" tone="ghost" onPress={reload} />}
        />
      ) : null}
      {remote.status === 'ready' && rows.length === 0 ? (
        tab === 'saved' ? (
          <Empty title="No saved gigs" body="Save a gig to come back to it before it closes." action={browse} />
        ) : (
          <Empty
            title="Nothing marked as applied"
            body="After you apply on the provider's listing, tap “I applied” on the gig to track it here."
            action={browse}
          />
        )
      ) : null}
      {rows.map((gig) => (
        <GigRow key={gig.id} gig={gig} onPress={() => nav.navigate({ name: 'gig', slug: gig.slug })} />
      ))}
    </Screen>
  );
}
