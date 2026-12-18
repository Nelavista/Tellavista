/**
 * Matches, Eligibility and My applications — the native counterparts of web
 * `routes/Matches.tsx`, `routes/Eligibility.tsx` and `routes/Applications.tsx`.
 *
 * Order, scores and verdicts come from the API and are never recomputed here.
 * Applications have no withdraw action because the web (and the API) offer none.
 */
import type { ApplicationListOut, EligibilityOut, MatchListOut, MatchOut } from '@nelavista/api-client';
import * as React from 'react';

import type { Route } from '../lib/deepLink';
import { ApiError, api } from '../lib/api';
import { useApi } from '../lib/useApi';
import {
  Badge,
  Body,
  Button,
  Card,
  Checkbox,
  Empty,
  ErrorText,
  H2,
  ListRow,
  Loading,
  Muted,
  Note,
  Row,
  Screen,
  Stat,
  useNav,
} from '../ui';

function rateLabel(currency: string | null | undefined, rateMinor: number | null | undefined): string {
  if (!currency || rateMinor == null) return 'Rate shared on the brief';
  try {
    return `${new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(rateMinor / 100)} per approved task`;
  } catch {
    return `${currency} ${(rateMinor / 100).toFixed(2)} per approved task`;
  }
}

function LoadFailed({ title, message, onRetry }: { title: string; message: string; onRetry: () => void }): JSX.Element {
  return <Empty title={title} body={message} action={<Button label="Try again" tone="ghost" onPress={onRetry} />} />;
}

// ---------------------------------------------------------------------------
// Matches
// ---------------------------------------------------------------------------

function MatchCard({ match, onOpen }: { match: MatchOut; onOpen: () => void }): JSX.Element {
  return (
    <Card>
      <H2>{match.title}</H2>
      <Muted>
        {match.type === 'managed' ? 'Managed by Nelavista' : 'External listing'}
        {match.client_name ? ` for ${match.client_name}` : ''}
      </Muted>
      <Muted>{rateLabel(match.currency, match.rate_minor)}</Muted>
      <Row>
        <Badge label={`${match.score} fit`} />
        <Badge
          label={match.blocked ? 'Blocked' : match.eligible ? 'You qualify' : 'Not yet'}
          tone={match.blocked ? 'bad' : match.eligible ? 'ok' : 'warn'}
        />
      </Row>
      {match.blocked && match.blocked_reason ? <Muted>{match.blocked_reason}</Muted> : null}
      {match.qualifies_because.length > 0 ? <Muted>Because: {match.qualifies_because.join('; ')}</Muted> : null}
      {match.next_steps.length > 0 ? (
        <>
          <Muted>Closest next step:</Muted>
          {match.next_steps.map((step) => (
            <Body key={step.requirement_id}>→ {step.detail}</Body>
          ))}
        </>
      ) : null}
      <Button label="Read the brief" tone="ghost" accessibilityHint={`Opens ${match.title}`} onPress={onOpen} />
    </Card>
  );
}

export function MatchesScreen(): JSX.Element {
  const nav = useNav();
  const { remote, reload } = useApi<MatchListOut>('/opportunities/matches');

  return (
    <Screen title="Matches" onBack={nav.back} onRefresh={reload}>
      {remote.status === 'loading' ? <Loading /> : null}
      {remote.status === 'error' ? (
        <LoadFailed title="Matches did not load" message={remote.message} onRetry={reload} />
      ) : null}
      {remote.status === 'ready' ? (
        <>
          {remote.data.matches.length > 0 ? (
            <Row>
              <Stat label="you qualify for" value={String(remote.data.eligible_count)} />
              <Stat label="open roles" value={String(remote.data.matches.length)} />
            </Row>
          ) : null}
          <Muted>
            {remote.data.matches.length === 0
              ? 'No opportunity is open right now. New work appears here when it is published.'
              : `${remote.data.eligible_count} of ${remote.data.matches.length} open ${
                  remote.data.matches.length === 1 ? 'role matches' : 'roles match'
                } what you have proved so far, best first.`}
          </Muted>
          {(() => {
            const blocked = remote.data.matches.filter((m) => m.blocked).length;
            return blocked > 0 ? (
              <ErrorText
                message={`${
                  blocked === 1 ? 'One match is' : `${blocked} matches are`
                } blocked by a quality consequence. Open the brief to see what was recorded; a re-review is the only way back.`}
              />
            ) : null;
          })()}
          {remote.data.matches.length === 0 ? (
            <Empty
              title="Nothing to match yet"
              body="Matching uses your verified skills and requirements. New work appears here when it is published."
              action={<Button label="Check your proof" onPress={() => nav.navigate({ name: 'verification' })} />}
            />
          ) : (
            remote.data.matches.map((match) => (
              <MatchCard
                key={match.opportunity_id}
                match={match}
                onOpen={() => nav.navigate({ name: 'opportunity', slug: match.slug })}
              />
            ))
          )}
          <Muted>
            The score and the order come from the API. Eligibility for paid work is separate from fit for one role.
          </Muted>
          <Row>
            <Button label="Check eligibility" tone="ghost" onPress={() => nav.navigate({ name: 'eligibility' })} />
            <Button label="Check your proof" tone="ghost" onPress={() => nav.navigate({ name: 'verification' })} />
          </Row>
        </>
      ) : null}
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// Eligibility
// ---------------------------------------------------------------------------

/** Stable blocker codes → the action that clears each one. */
const BLOCKER_COPY: Record<string, { title: string; action?: { label: string; route: Route } }> = {
  email_unverified: {
    title: 'Confirm your email address',
    action: { label: 'Open Settings', route: { name: 'settings' } },
  },
  date_of_birth_missing: {
    title: 'Add your date of birth',
    action: { label: 'Add it to your profile', route: { name: 'profile' } },
  },
  under_minimum_age: { title: 'Paid work starts at the platform minimum age' },
  guardian_consent_required: {
    title: 'A parent or guardian has to agree to the contributor terms',
    action: { label: 'Open consent settings', route: { name: 'consents' } },
  },
  contributor_terms_required: { title: 'Accept the contributor terms' },
};

export function EligibilityScreen(): JSX.Element {
  const nav = useNav();
  const { remote, reload } = useApi<EligibilityOut>('/platform/me/eligibility');
  const [checked, setChecked] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [note, setNote] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function acceptTerms(version: string): Promise<void> {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      await api.post('/auth/consent', { kind: 'contributor_terms', document_version: version, granted: true });
      setNote(`Contributor terms ${version} accepted.`);
      setChecked(false);
      reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not record your acceptance.');
    } finally {
      setBusy(false);
    }
  }

  async function resend(): Promise<void> {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const result = await api.post<{ message: string }>('/auth/email/verify/resend');
      setNote(result.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send the email.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title="Eligibility" onBack={nav.back} onRefresh={reload}>
      {remote.status === 'loading' ? <Loading /> : null}
      {remote.status === 'error' ? (
        <LoadFailed title="Eligibility did not load" message={remote.message} onRetry={reload} />
      ) : null}
      {remote.status === 'ready' ? (
        <>
          <Muted>
            What the platform checks before you can accept paid work. Fitting a role is separate: a match can be a good
            fit while this page still has a blocker.
          </Muted>
          <Card tone="tinted">
            <H2>Platform decision</H2>
            <Row>
              <Badge label={remote.data.eligible ? 'Eligible' : 'Blocked'} tone={remote.data.eligible ? 'ok' : 'warn'} />
            </Row>
            <Body>
              {remote.data.eligible
                ? 'You meet the platform rules for paid work. Each opportunity still checks its own requirements.'
                : `${
                    remote.data.blockers.length === 1 ? 'One rule is' : `${remote.data.blockers.length} rules are`
                  } still open before you can accept paid work.`}
            </Body>
            <Muted>Contributor terms: version {remote.data.contributor_terms_version}</Muted>
            <Muted>Your age: {remote.data.age != null ? remote.data.age : 'unknown'}</Muted>
            <Muted>
              Paid work is open from age {remote.data.min_student_age}. Guardian consent is needed below age{' '}
              {remote.data.guardian_consent_below_age}.
            </Muted>
          </Card>

          {remote.data.blockers.map((blocker, index) => {
            const copy = BLOCKER_COPY[blocker];
            const reason = remote.data.reasons[index];
            return (
              <Card key={blocker}>
                <H2>{copy?.title ?? blocker.replace(/_/g, ' ')}</H2>
                {reason ? <Muted>{reason}</Muted> : null}
                {blocker === 'email_unverified' ? (
                  <Button
                    label={busy ? 'Sending…' : 'Resend confirmation email'}
                    tone="ghost"
                    disabled={busy} onPress={() => void resend()} />
                ) : null}
                {blocker === 'date_of_birth_missing' ? (
                  <Muted>Your date of birth is only used for these age rules and is not shown on your public profile.</Muted>
                ) : null}
                {copy?.action ? (
                  <Button label={copy.action.label} tone="ghost" onPress={() => nav.navigate(copy.action!.route)} />
                ) : null}
              </Card>
            );
          })}

          {remote.data.blockers.includes('contributor_terms_required') ? (
            <Card>
              <H2>Contributor terms {remote.data.contributor_terms_version}</H2>
              {remote.data.contributor_terms_body ? (
                remote.data.contributor_terms_body
                  .split('\n')
                  .filter((line) => line.trim().length > 0)
                  .map((line, index) => <Body key={index}>{line}</Body>)
              ) : (
                <Muted>Read the contributor terms before accepting.</Muted>
              )}
              <Checkbox
                checked={checked}
                label={`I have read and accept contributor terms ${remote.data.contributor_terms_version}.`}
                onChange={setChecked}
              />
              <Button
                label={busy ? 'Recording…' : 'Accept and record'}
                disabled={!checked || busy}
                onPress={() => void acceptTerms(remote.data.contributor_terms_version)}
              />
            </Card>
          ) : null}

          <Note message={note} />
          <ErrorText message={error} />

          <Row>
            <Button label="See your matches" tone="ghost" onPress={() => nav.navigate({ name: 'matches' })} />
            <Button label="Check your proof" tone="ghost" onPress={() => nav.navigate({ name: 'verification' })} />
          </Row>
          <Muted>Eligibility is evaluated by the API on every read; the app never decides it.</Muted>
        </>
      ) : null}
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// Applications
// ---------------------------------------------------------------------------

function toneFor(status: string): 'ok' | 'warn' | 'bad' | 'muted' {
  if (['accepted', 'hired', 'completed'].includes(status)) return 'ok';
  if (['rejected', 'withdrawn', 'failed'].includes(status)) return 'bad';
  if (['pending', 'submitted', 'reviewing', 'shortlisted', 'in_progress'].includes(status)) return 'warn';
  return 'muted';
}

export function ApplicationsScreen(): JSX.Element {
  const nav = useNav();
  const { remote, reload } = useApi<ApplicationListOut>('/opportunities/applications');

  return (
    <Screen title="My applications" onBack={nav.back} onRefresh={reload}>
      {remote.status === 'loading' ? <Loading /> : null}
      {remote.status === 'error' ? (
        <LoadFailed title="Applications did not load" message={remote.message} onRetry={reload} />
      ) : null}
      {remote.status === 'ready' ? (
        remote.data.applications.length === 0 ? (
          <Empty
            title="You have not applied yet"
            body="Open an opportunity, read the eligibility reason and apply when the work fits. Your applications will be listed here."
            action={<Button label="Browse opportunities" onPress={() => nav.navigate({ name: 'opportunities' })} />}
          />
        ) : (
          <>
            <Muted>Every application you have made, with its current status and the note the reviewer left.</Muted>
            {remote.data.applications.map((row) => (
              <ListRow
                key={row.id}
                title={row.opportunity.title}
                subtitle={row.note || 'No note yet.'}
                meta={row.opportunity.type === 'managed' ? 'Managed by Nelavista' : 'External listing'}
                badge={<Badge label={row.status.replace(/_/g, ' ')} tone={toneFor(row.status)} />}
                onPress={() => nav.navigate({ name: 'opportunity', slug: row.opportunity.slug })}
              />
            ))}
          </>
        )
      ) : null}
    </Screen>
  );
}
