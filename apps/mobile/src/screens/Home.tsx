import type { AnnouncementListOut, MeOut, OnboardingStateOut } from '@nelavista/api-client';
import * as React from 'react';

import type { Route } from '../lib/deepLink';
import { useApi } from '../lib/useApi';
import { Badge, Body, Button, Card, ErrorText, Headline, IconButton, ListRow, Loading, Muted, Screen, Section } from '../ui';

/**
 * Published platform notices, in the home feed.
 *
 * Not a dismissible overlay: on the phone the feed already scrolls, so a notice is
 * simply a card and the shell is never blocked by a read that failed.
 */
function Announcements(): JSX.Element | null {
  const latest = useApi<AnnouncementListOut>('/announcements?limit=2');
  if (latest.remote.status !== 'ready') return null;
  const rows = latest.remote.data.announcements;
  if (rows.length === 0) return null;

  return (
    <Section title="Notices">
      {rows.map((row) => (
        <Card key={row.id} tone="tinted">
          <Body>{row.title}</Body>
          {row.body ? <Muted>{row.body}</Muted> : null}
        </Card>
      ))}
    </Section>
  );
}

function nextStep(state: OnboardingStateOut): { title: string; detail: string; route: Route } {
  if (state.next_step === 'enrol') {
    return { title: 'Choose your courses', detail: 'Academia reads the courses you enrol in.', route: { name: 'onboarding' } };
  }
  if (state.next_step === 'choose_path') {
    return { title: 'Choose a space', detail: 'Pick where you want to start.', route: { name: 'onboarding' } };
  }
  return {
    title: 'Keep your record moving',
    detail: 'Continue a path, practise, or check work that fits what you have proved.',
    route: { name: 'my-learning' },
  };
}

export function Home({ me, navigate }: { me: MeOut; navigate: (route: Route) => void }): JSX.Element {
  const state = useApi<OnboardingStateOut>('/onboarding/state');
  const ready = state.remote.status === 'ready' ? state.remote.data : null;
  const next = ready ? nextStep(ready) : null;
  const firstName = (me.name ?? me.username).split(' ')[0] ?? me.username;

  return (
    <Screen
      eyebrow="Home"
      onRefresh={state.reload}
      right={<IconButton glyph="🔔" label="Notifications" onPress={() => navigate({ name: 'notifications' })} />}
      title={`Hello, ${firstName}`}
    >
      {me.email_verified ? null : (
        <Card tone="tinted">
          <Badge label="Action needed" tone="warn" />
          <Body>Confirm your email</Body>
          <Muted>Proof and payout notices go to {me.email}. Open the link we sent, or send a new one from Settings.</Muted>
          <Button label="Open Settings" onPress={() => navigate({ name: 'settings' })} tone="ghost" />
        </Card>
      )}

      {state.remote.status === 'loading' ? <Loading /> : null}
      {state.remote.status === 'error' ? <ErrorText message={state.remote.message} /> : null}
      {ready ? (
        <>
          <Card tone="inverted">
            <Headline soft={next?.detail} strong={next?.title ?? ''} />
          </Card>
          <Button label="Continue" onPress={() => next && navigate(next.route)} />
          {ready.has_enrolment ? (
            <Section title="This semester">
              <Card>
                {ready.enrolments.map((row) => (
                  <Body key={row.enrolment_id}>
                    {row.code} · {row.title}
                  </Body>
                ))}
                {ready.current_semester ? <Muted>{ready.current_semester.name}</Muted> : null}
              </Card>
            </Section>
          ) : null}
        </>
      ) : null}

      <Announcements />

      <Section title="Jump back in">
        <ListRow meta="Paths you started and their next step" onPress={() => navigate({ name: 'my-learning' })} title="My learning" />
        <ListRow meta="Verified scholarships, internships and programmes" onPress={() => navigate({ name: 'discover' })} title="Discover" />
        <ListRow meta="Paid work from partner platforms" onPress={() => navigate({ name: 'gigs' })} title="Gigs" />
        <ListRow meta="Assignments, invitations and messages" onPress={() => navigate({ name: 'work' })} title="My work" />
        <ListRow meta="Ask Nelavista about your course materials" onPress={() => navigate({ name: 'ask' })} title="Ask" />
        <ListRow meta="Your university's information and map" onPress={() => navigate({ name: 'campus' })} title="Campus" />
      </Section>

      <Muted>Lessons and practice are progress. Only a passed assessment or a reviewed practical task is proof.</Muted>
    </Screen>
  );
}
