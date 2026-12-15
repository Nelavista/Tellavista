/**
 * The Work tab root and one managed/external opportunity.
 *
 * The hub keeps three kinds of work apart, in the order V1 shows them:
 * Discover (verified student programmes run by other organisations), Gigs
 * (paid work from partner platforms — the provider pays, not Nelavista), and
 * Nelavista's own matched opportunities with applications, eligibility, work
 * and earnings. Content and copy follow the web routes (ADR-0012).
 */
import type { ApplyOut, EligibilityOut, NextStepOut, OpportunityListOut, OpportunityOut } from '@nelavista/api-client';
import { colors } from '@nelavista/design-tokens';
import * as React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Route } from '../lib/deepLink';
import { ApiError, api } from '../lib/api';
import { useApi } from '../lib/useApi';
import {
  Badge,
  Body,
  Button,
  Card,
  Divider,
  Empty,
  ErrorText,
  Eyebrow,
  Field,
  H2,
  Headline,
  ListRow,
  Loading,
  Muted,
  Note,
  Row,
  Screen,
  Section,
} from '../ui';

function rateLabel(currency: string | null | undefined, rateMinor: number | null | undefined): string {
  if (!currency || rateMinor == null) return 'Rate shared on the brief';
  try {
    return `${new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(rateMinor / 100)} per approved task`;
  } catch {
    return `${currency} ${(rateMinor / 100).toFixed(2)} per approved task`;
  }
}

/**
 * `closes_via` carries ids, not slugs, so it maps to the hub that lists them —
 * the same targets the web uses (`/verification`, `/skills`).
 */
function closesViaLink(step: NextStepOut): { label: string; route: Route } | null {
  if (step.closes_via.assessment_id) return { label: 'Sit the assessment', route: { name: 'verification' } };
  if (step.closes_via.learning_path_id) return { label: 'Open the learning path', route: { name: 'skills' } };
  return null;
}

export function Opportunities({ navigate }: { navigate: (route: Route) => void }): JSX.Element {
  const list = useApi<OpportunityListOut>('/opportunities');
  const remote = list.remote;
  const rows = remote.status === 'ready' ? remote.data.opportunities : [];
  const eligible = rows.filter((row) => row.match.eligible).length;

  return (
    <Screen title="Opportunities" eyebrow="Work" onRefresh={list.reload}>
      {remote.status === 'ready' && rows.length > 0 ? (
        <Card tone="inverted">
          <View
            accessible
            accessibilityLabel={`${eligible} of ${rows.length} opportunities fit what you have proved.`}
            style={local.statRow}
          >
            <View style={local.stat}>
              <Text style={local.statValue}>{eligible}</Text>
              <Text style={local.statLabel}>you qualify for</Text>
            </View>
            <View style={local.stat}>
              <Text style={local.statValue}>{rows.length}</Text>
              <Text style={local.statLabel}>open now</Text>
            </View>
          </View>
          <Text style={local.statLabel}>
            {eligible} of {rows.length} fit what you have proved.
          </Text>
        </Card>
      ) : null}

      <Headline strong="Find what fits." soft="Programmes, gigs and Nelavista work, kept apart." />

      <Section title="For students">
        <ListRow
          title="Discover"
          subtitle="Scholarships, internships, fellowships and competitions, checked against the official source."
          meta="The organisation runs the application"
          onPress={() => navigate({ name: 'discover' })}
        />
        <ListRow
          title="Gigs"
          subtitle="Paid work listed by partner platforms."
          meta="The provider pays you, not Nelavista"
          onPress={() => navigate({ name: 'gigs' })}
        />
      </Section>

      <Section title="Nelavista work">
        <ListRow
          title="Matches"
          subtitle="Open roles ranked against what you have proved."
          onPress={() => navigate({ name: 'matches' })}
        />

        {remote.status === 'loading' ? <Loading /> : null}
        {remote.status === 'error' ? (
          <Card>
            <ErrorText message={remote.message} />
            <Button label="Try again" tone="ghost" onPress={list.reload} />
          </Card>
        ) : null}
        {remote.status === 'ready' && rows.length === 0 ? (
          <Empty
            title="Nothing open right now"
            body="Managed work appears here when it is published. Proving a skill makes you a match sooner."
            action={<Button label="Prove a skill" onPress={() => navigate({ name: 'verification' })} />}
          />
        ) : null}
        {rows.map((row) => {
          const first = row.match.next_steps[0];
          return (
            <ListRow
              key={row.id}
              title={row.title}
              subtitle={
                !row.match.eligible && first ? `To qualify: ${first.detail}` : rateLabel(row.currency, row.rate_minor)
              }
              meta={`${row.type === 'managed' ? 'Managed by Nelavista' : 'External listing'}${
                row.headcount ? ` · ${row.headcount} place(s)` : ''
              }`}
              badge={
                <Badge label={row.match.eligible ? 'You qualify' : 'Not yet'} tone={row.match.eligible ? 'ok' : 'warn'} />
              }
              onPress={() => navigate({ name: 'opportunity', slug: row.slug })}
            />
          );
        })}

        <ListRow
          title="My applications"
          subtitle="Every application with its current status."
          onPress={() => navigate({ name: 'applications' })}
        />
        <ListRow
          title="Eligibility"
          subtitle="What the platform checks before you can accept paid work."
          onPress={() => navigate({ name: 'eligibility' })}
        />
      </Section>

      <Section title="Your work">
        <ListRow
          title="My work"
          subtitle="Assignments, submissions and quality."
          onPress={() => navigate({ name: 'work' })}
        />
        <ListRow
          title="Earnings"
          subtitle="What approved tasks have earned, line by line."
          onPress={() => navigate({ name: 'earnings' })}
        />
      </Section>
    </Screen>
  );
}

export function OpportunityScreen({
  slug,
  navigate,
}: {
  slug: string;
  navigate: (route: Route) => void;
}): JSX.Element {
  const detail = useApi<OpportunityOut>(`/opportunities/${encodeURIComponent(slug)}`);
  const eligibility = useApi<EligibilityOut>('/platform/me/eligibility');
  const [note, setNote] = React.useState('');
  const [applied, setApplied] = React.useState<ApplyOut | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function apply(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      setApplied(
        await api.post<ApplyOut>(`/opportunities/${encodeURIComponent(slug)}/apply`, { note: note.trim() || null }),
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send your application.');
    } finally {
      setBusy(false);
    }
  }

  function reload(): void {
    detail.reload();
    eligibility.reload();
  }

  const elig = eligibility.remote;
  const eligibilityBlocked = elig.status === 'ready' && !elig.data.eligible;

  return (
    <Screen title="Opportunity" onBack={() => navigate({ name: 'opportunities' })} onRefresh={reload}>
      {detail.remote.status === 'loading' ? <Loading /> : null}
      {detail.remote.status === 'error' ? (
        <Empty
          title="This opportunity did not load"
          body={detail.remote.message}
          action={<Button label="Try again" tone="ghost" onPress={detail.reload} />}
        />
      ) : null}
      {detail.remote.status === 'ready' ? (
        <OpportunityBody
          opportunity={detail.remote.data}
          navigate={navigate}
          eligibility={elig.status === 'ready' ? elig.data : null}
          eligibilityError={elig.status === 'error' ? elig.message : null}
          eligibilityBlocked={eligibilityBlocked}
          note={note}
          setNote={setNote}
          applied={applied}
          busy={busy}
          onApply={() => void apply()}
        />
      ) : null}
      <ErrorText message={error} />
    </Screen>
  );
}

function OpportunityBody({
  opportunity,
  navigate,
  eligibility,
  eligibilityError,
  eligibilityBlocked,
  note,
  setNote,
  applied,
  busy,
  onApply,
}: {
  opportunity: OpportunityOut;
  navigate: (route: Route) => void;
  eligibility: EligibilityOut | null;
  eligibilityError: string | null;
  eligibilityBlocked: boolean;
  note: string;
  setNote: (value: string) => void;
  applied: ApplyOut | null;
  busy: boolean;
  onApply: () => void;
}): JSX.Element {
  const { match } = opportunity;
  return (
    <>
      <Card>
        <Eyebrow>{opportunity.type === 'managed' ? 'Managed work' : 'External listing'}</Eyebrow>
        <H2>{opportunity.title}</H2>
        <Muted>
          {[
            opportunity.client_name,
            opportunity.headcount ? `${opportunity.headcount} place(s)` : null,
            rateLabel(opportunity.currency, opportunity.rate_minor),
          ]
            .filter(Boolean)
            .join(' · ')}
        </Muted>
        <Row>
          <Badge label={match.eligible ? 'You qualify' : 'Not yet'} tone={match.eligible ? 'ok' : 'warn'} />
        </Row>
        {opportunity.description ? <Body>{opportunity.description}</Body> : null}
      </Card>

      {match.eligible && match.qualifies_because.length > 0 ? (
        <Card tone="tinted">
          <H2>Why you qualify</H2>
          {match.qualifies_because.map((reason) => (
            <Muted key={reason}>✓ {reason}</Muted>
          ))}
        </Card>
      ) : null}

      <Card>
        <H2>What this needs</H2>
        {opportunity.requirements.length === 0 ? (
          <Muted>This brief has no formal requirements.</Muted>
        ) : (
          match.explanation.map((check) => (
            <Row key={check.requirement_id}>
              <Badge
                label={check.met ? 'Met' : check.mandatory ? 'Missing' : 'Optional'}
                tone={check.met ? 'ok' : check.mandatory ? 'bad' : 'warn'}
              />
              <Body>
                {check.description} · {check.detail}
              </Body>
            </Row>
          ))
        )}
      </Card>

      {match.next_steps.length > 0 ? (
        <Card>
          <H2>What is missing</H2>
          {match.next_steps.map((step, index) => {
            const link = closesViaLink(step);
            return (
              <React.Fragment key={step.requirement_id}>
                {index > 0 ? <Divider /> : null}
                <Body>→ {step.detail}</Body>
                {link ? (
                  <Button
                    label={link.label}
                    tone="ghost"
                    accessibilityHint={`Closes: ${step.detail}`}
                    onPress={() => navigate(link.route)}
                  />
                ) : null}
              </React.Fragment>
            );
          })}
        </Card>
      ) : null}

      <Card tone="tinted">
        <H2>Before you apply</H2>
        {eligibilityError ? <ErrorText message={eligibilityError} /> : null}
        {eligibility ? (
          <>
            <Row>
              <Badge label={eligibility.eligible ? 'Eligible' : 'Blocked'} tone={eligibility.eligible ? 'ok' : 'warn'} />
            </Row>
            <Body>
              {eligibility.eligible
                ? 'You meet the platform rules for paid work.'
                : 'The platform still has a blocker before you can accept paid work.'}
            </Body>
            {eligibility.reasons.map((reason) => (
              <Muted key={reason}>• {reason}</Muted>
            ))}
            {!eligibility.eligible ? (
              <Button label="Clear the blocker" tone="ghost" onPress={() => navigate({ name: 'eligibility' })} />
            ) : null}
          </>
        ) : eligibilityError ? null : (
          <Muted>Checking the platform rules…</Muted>
        )}
      </Card>

      {applied ? (
        <Card>
          <H2>Application sent</H2>
          <Note
            message={`Status: ${applied.status.replace(/_/g, ' ')}. We will contact you here if the client shortlists you.`}
          />
          <Button label="See all your applications" tone="ghost" onPress={() => navigate({ name: 'applications' })} />
        </Card>
      ) : opportunity.type === 'external' ? (
        <Card>
          <H2>Apply</H2>
          <Muted>One short note helps the client see how your proof fits. You can apply once.</Muted>
          <Field
            label="Note"
            hint="Optional. Up to 1,000 characters."
            multiline
            maxLength={1000}
            value={note}
            onChangeText={setNote}
          />
          <Button
            label={busy ? 'Sending…' : 'Apply'}
            onPress={onApply}
            disabled={busy || eligibilityBlocked}
          />
          {eligibilityBlocked ? <Muted>Resolve the platform blocker above before applying.</Muted> : null}
        </Card>
      ) : (
        <Muted>
          Managed work is invitation-only. Matching runs against your verified skills; there is nothing to apply for
          here.
        </Muted>
      )}

      <Row>
        <Button label="Prove a skill" tone="ghost" onPress={() => navigate({ name: 'verification' })} />
        <Button label="Your work" tone="ghost" onPress={() => navigate({ name: 'work' })} />
      </Row>
    </>
  );
}

/**
 * Text on the inverted summary card. ui.tsx text primitives are light-on-dark,
 * so on the light inverted surface the page background token is the ink.
 */
const local = StyleSheet.create({
  statRow: { flexDirection: 'row', gap: 16 },
  stat: { flex: 1, gap: 2 },
  statValue: { color: colors.bg, fontSize: 32, fontWeight: '700', letterSpacing: -0.8 },
  statLabel: { color: colors.bg, fontSize: 13, fontWeight: '400' },
});
