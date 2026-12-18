/**
 * The Me tab: account, profile, security and data. Mirrors the web Settings
 * split (profile, security, notifications, data) on native screens.
 */
import type {
  AvailabilityOut,
  ConsentListOut,
  MeOut,
  NewsletterStatusOut,
  ProfileOut,
  PushDeviceListOut,
} from '@nelavista/api-client';
import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import * as React from 'react';
import { Alert } from 'react-native';

import { ApiError, adoptTokens, api, PLATFORM } from '../lib/api';
import { dateOfBirthProblem, MIN_PASSWORD, newPasswordProblem } from '../lib/forms';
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
  Headline,
  ListRow,
  Loading,
  Muted,
  Note,
  Screen,
  Section,
  useNav,
} from '../ui';

const webBase = ((Constants.expoConfig?.extra ?? {}) as Record<string, string>).webBaseUrl ?? 'https://nelavista.com';

const VISIBILITY = [
  { value: 'private', label: 'Private' },
  { value: 'link', label: 'Link only' },
  { value: 'public', label: 'Public' },
] as const;

const VISIBILITY_HELP: Record<string, string> = {
  private: 'Nobody sees your profile.',
  link: 'Someone with a share link you create can see it.',
  public: 'Companies can discover your profile.',
};

const CONSENT_LABEL: Record<string, string> = {
  terms_of_service: 'Terms of Service',
  privacy_policy: 'Privacy Notice',
  contributor_terms: 'Contributor terms',
  guardian_consent: 'Guardian consent',
  newsletter: 'Newsletter',
};

function appVersionLabel(): string {
  const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string>;
  const variant = extra.appVariant && extra.appVariant !== 'production' ? ` (${extra.appVariant})` : '';
  return `Nelavista ${Constants.expoConfig?.version ?? ''}${variant}`;
}

function humanize(value: string): string {
  return CONSENT_LABEL[value] ?? value.replace(/_/g, ' ');
}

function openWeb(path: string): void {
  void WebBrowser.openBrowserAsync(`${webBase}${path}`);
}

export function MeScreen({ me }: { me: MeOut }): JSX.Element {
  const nav = useNav();
  return (
    <Screen title={me.name ?? me.username}>
      <Card tone="inverted">
        <Headline soft={me.email_verified ? 'Confirmed' : 'Not confirmed yet'} strong={me.email} />
        <Muted>@{me.username}</Muted>
      </Card>

      <Section title="Your record">
        <ListRow meta="Evidence-only, shared through links you control" onPress={() => nav.navigate({ name: 'talent' })} title="Talent profile" />
        <ListRow meta="What you have learned, proved and delivered" onPress={() => nav.navigate({ name: 'transcript' })} title="Transcript" />
        <ListRow meta="Every line, its rate and its status" onPress={() => nav.navigate({ name: 'earnings' })} title="Earnings" />
      </Section>

      <Section title="Account">
        <ListRow meta="Name, bio, date of birth, visibility, availability" onPress={() => nav.navigate({ name: 'profile' })} title="Profile" />
        <ListRow meta="Change your password" onPress={() => nav.navigate({ name: 'change-password' })} title="Security" />
        <ListRow meta="Inbox and what reaches you" onPress={() => nav.navigate({ name: 'notifications' })} title="Notifications" />
        <ListRow meta="Email, push, newsletter, export, delete" onPress={() => nav.navigate({ name: 'settings' })} title="Settings and data" />
        <ListRow meta="Phones that receive push notices" onPress={() => nav.navigate({ name: 'push-devices' })} title="Devices" />
        <ListRow meta="Every document you accepted, and when" onPress={() => nav.navigate({ name: 'consents' })} title="Consent history" />
        <ListRow meta="Choose a different first space" onPress={() => nav.navigate({ name: 'onboarding' })} title="Switch space" />
      </Section>

      <Section title="Help and legal">
        <ListRow onPress={() => openWeb('/faq')} title="FAQ" />
        <ListRow onPress={() => openWeb('/contact')} title="Contact support" />
        <ListRow onPress={() => openWeb('/legal/terms')} title="Terms of Service" />
        <ListRow onPress={() => openWeb('/legal/privacy')} title="Privacy Notice" />
        <ListRow onPress={() => openWeb('/legal/contributor-terms')} title="Contributor terms" />
      </Section>
      <Muted>{appVersionLabel()}</Muted>
    </Screen>
  );
}

export function ProfileScreen(): JSX.Element {
  const nav = useNav();
  const profile = useApi<ProfileOut>('/me');
  const availability = useApi<AvailabilityOut>('/me/availability');

  const [displayName, setDisplayName] = React.useState('');
  const [bio, setBio] = React.useState('');
  const [location, setLocation] = React.useState('');
  const [dob, setDob] = React.useState('');
  const [visibility, setVisibility] = React.useState<string>('private');
  const [hours, setHours] = React.useState('');
  const [from, setFrom] = React.useState('');
  const [availabilityNote, setAvailabilityNote] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [note, setNote] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const ready = profile.remote.status === 'ready' ? profile.remote.data : null;
  React.useEffect(() => {
    if (!ready) return;
    setDisplayName(ready.display_name ?? '');
    setBio(ready.bio ?? '');
    setLocation(ready.location ?? '');
    setDob(ready.date_of_birth ?? '');
    setVisibility(ready.profile_visibility);
  }, [ready]);
  const avail = availability.remote.status === 'ready' ? availability.remote.data : null;
  React.useEffect(() => {
    if (!avail) return;
    setHours(avail.hours_per_week != null ? String(avail.hours_per_week) : '');
    setFrom(avail.available_from ?? '');
    setAvailabilityNote(avail.note ?? '');
  }, [avail]);

  async function save(): Promise<void> {
    if (dob.trim()) {
      const problem = dateOfBirthProblem(dob.trim());
      if (problem) {
        setError(`Date of birth: ${problem}`);
        return;
      }
    }
    const hoursNumber = hours.trim() ? Number(hours.trim()) : null;
    if (hoursNumber !== null && (!Number.isInteger(hoursNumber) || hoursNumber < 0 || hoursNumber > 80)) {
      setError('Hours per week is a whole number from 0 to 80.');
      return;
    }
    if (from.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(from.trim())) {
      setError('Available from: use the format YYYY-MM-DD.');
      return;
    }
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      await api.patch<ProfileOut>('/me', {
        display_name: displayName.trim() || null,
        bio: bio.trim() || null,
        location: location.trim() || null,
        date_of_birth: dob.trim() || null,
        profile_visibility: visibility,
      });
      await api.put<AvailabilityOut>('/me/availability', {
        hours_per_week: hoursNumber,
        available_from: from.trim() || null,
        note: availabilityNote.trim() || null,
      });
      setNote('Profile saved.');
      profile.reload();
      availability.reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save your profile.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen onBack={nav.back} onRefresh={profile.reload} title="Profile">
      {profile.remote.status === 'loading' ? <Loading /> : null}
      {profile.remote.status === 'error' ? <ErrorText message={profile.remote.message} /> : null}
      {ready ? (
        <>
          <Field autoComplete="name" label="Name" onChangeText={setDisplayName} value={displayName} />
          <Field label="About you" maxLength={500} multiline onChangeText={setBio} value={bio} />
          <Field label="Location" onChangeText={setLocation} value={location} />
          <Field
            hint="Paid work has a minimum age; below 18 a parent or guardian must agree. YYYY-MM-DD."
            keyboardType="numbers-and-punctuation"
            label="Date of birth"
            maxLength={10}
            onChangeText={setDob}
            placeholder="2004-05-17"
            value={dob}
          />
          <Section title="Who can see your profile">
            <Chips allLabel={null} onChange={(next) => next && setVisibility(next)} options={VISIBILITY} value={visibility as (typeof VISIBILITY)[number]['value']} />
            <Muted>{VISIBILITY_HELP[visibility] ?? ''}</Muted>
          </Section>
          <Section title="Availability for work">
            <Field keyboardType="number-pad" label="Hours per week" maxLength={2} onChangeText={setHours} value={hours} />
            <Field
              keyboardType="numbers-and-punctuation"
              label="Available from (YYYY-MM-DD)"
              maxLength={10}
              onChangeText={setFrom}
              value={from}
            />
            <Field label="Note for the team (optional)" multiline onChangeText={setAvailabilityNote} value={availabilityNote} />
          </Section>
          <Note message={note} />
          <ErrorText message={error} />
          <Button disabled={busy} label={busy ? 'Saving…' : 'Save profile'} onPress={() => void save()} />
        </>
      ) : null}
    </Screen>
  );
}

export function ChangePasswordScreen(): JSX.Element {
  const nav = useNav();
  const [current, setCurrent] = React.useState('');
  const [next, setNext] = React.useState('');
  const [confirm, setConfirm] = React.useState('');
  const [reveal, setReveal] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [note, setNote] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function submit(): Promise<void> {
    const problem = newPasswordProblem(next, confirm);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      // The API renews this session and revokes every other refresh token.
      const token = await api.post<{ access_token: string; refresh_token?: string | null }>('/auth/password/change', {
        current_password: current,
        new_password: next,
        platform: PLATFORM,
      });
      await adoptTokens(token);
      setCurrent('');
      setNext('');
      setConfirm('');
      setNote('Password changed. Other devices were signed out.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not change your password.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen onBack={nav.back} title="Security">
      <Muted>Changing your password signs out every other device. This one stays signed in.</Muted>
      <Field autoComplete="current-password" label="Current password" onChangeText={setCurrent} secureTextEntry={!reveal} value={current} />
      <Field
        autoComplete="new-password"
        hint={`At least ${MIN_PASSWORD} characters.`}
        label="New password"
        onChangeText={setNext}
        secureTextEntry={!reveal}
        value={next}
      />
      <Field autoComplete="new-password" label="Repeat the new password" onChangeText={setConfirm} secureTextEntry={!reveal} value={confirm} />
      <Checkbox checked={reveal} label="Show passwords" onChange={setReveal} />
      <Note message={note} />
      <ErrorText message={error} />
      <Button
        disabled={busy || current.length === 0 || next.length === 0}
        label={busy ? 'Changing…' : 'Change password'}
        onPress={() => void submit()}
      />
    </Screen>
  );
}

export function ConsentsScreen(): JSX.Element {
  const nav = useNav();
  const consents = useApi<ConsentListOut>('/me/consents');
  return (
    <Screen onBack={nav.back} onRefresh={consents.reload} title="Consent history">
      <Muted>Every document you accepted or withdrew, with its version. Newest first.</Muted>
      {consents.remote.status === 'loading' ? <Loading /> : null}
      {consents.remote.status === 'error' ? <ErrorText message={consents.remote.message} /> : null}
      {consents.remote.status === 'ready' ? (
        consents.remote.data.consents.length === 0 ? (
          <Empty body="Accepting the terms at sign-up records the first entry." title="No consents recorded" />
        ) : (
          <Card>
            {[...consents.remote.data.consents]
              .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
              .map((row, index) => (
                <React.Fragment key={row.id}>
                  {index > 0 ? <Divider /> : null}
                  <H2>{humanize(row.kind)}</H2>
                  <Muted>
                    Version {row.document_version}, {row.created_at.slice(0, 10)}
                  </Muted>
                  <Badge label={row.granted ? 'Accepted' : 'Withdrawn'} tone={row.granted ? 'ok' : 'warn'} />
                </React.Fragment>
              ))}
          </Card>
        )
      ) : null}
    </Screen>
  );
}

export function PushDevicesScreen(): JSX.Element {
  const nav = useNav();
  const devices = useApi<PushDeviceListOut>('/me/push-devices');
  const [error, setError] = React.useState<string | null>(null);

  function remove(id: number): void {
    Alert.alert('Remove this device?', 'It stops receiving push notices until it registers again.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await api.del(`/me/push-devices/${id}`);
              devices.reload();
            } catch (err) {
              setError(err instanceof ApiError ? err.message : 'Could not remove the device.');
            }
          })();
        },
      },
    ]);
  }

  return (
    <Screen onBack={nav.back} onRefresh={devices.reload} title="Devices">
      <Muted>Phones and browsers that receive push notices for this account. The in-app inbox works without any.</Muted>
      <ErrorText message={error} />
      {devices.remote.status === 'loading' ? <Loading /> : null}
      {devices.remote.status === 'error' ? <ErrorText message={devices.remote.message} /> : null}
      {devices.remote.status === 'ready' ? (
        devices.remote.data.devices.length === 0 ? (
          <Empty body="Turn on push from Settings and data to register this phone." title="No devices yet" />
        ) : (
          devices.remote.data.devices.map((device) => (
            <Card key={device.id}>
              <H2>{device.platform === 'ios' ? 'iPhone' : device.platform === 'android' ? 'Android phone' : 'Browser'}</H2>
              <Muted>
                {device.last_seen_at ? `Last seen ${device.last_seen_at.slice(0, 10)}` : 'Not seen yet'}, token ending{' '}
                {device.token.slice(-6)}
              </Muted>
              <Button label="Remove" onPress={() => remove(device.id)} tone="danger" />
            </Card>
          ))
        )
      ) : null}
    </Screen>
  );
}

/** Newsletter preference, used by Settings. */
export function NewsletterCard(): JSX.Element {
  const status = useApi<NewsletterStatusOut>('/me/newsletter');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function toggle(subscribe: boolean): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      if (subscribe) await api.post<NewsletterStatusOut>('/me/newsletter', {});
      else await api.del<NewsletterStatusOut>('/me/newsletter');
      status.reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update the newsletter.');
    } finally {
      setBusy(false);
    }
  }

  if (status.remote.status !== 'ready') return <></>;
  const data = status.remote.data;
  return (
    <Card>
      <H2>Newsletter</H2>
      <Body>
        {data.subscribed
          ? `Subscribed as ${data.email}.`
          : data.pending
            ? `Check ${data.email} for the confirmation link.`
            : 'Product news, at most once a month.'}
      </Body>
      <ErrorText message={error} />
      <Button
        disabled={busy}
        label={data.subscribed || data.pending ? 'Leave the newsletter' : 'Subscribe'}
        onPress={() => void toggle(!(data.subscribed || data.pending))}
        tone="ghost"
      />
    </Card>
  );
}
