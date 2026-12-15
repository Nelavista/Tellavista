/**
 * Sign in, create an account, recover a password, and finish the email links.
 *
 * Native for 1.0 (ADR-0012 amendment row "Signup, password reset"): a store
 * reviewer, and a student, can create an account and recover it without leaving
 * the app. Copy and rules match the web (routes/Login, Signup, ResetPassword,
 * VerifyEmail); the API enforces them.
 */
import { colors } from '@nelavista/design-tokens';
import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import * as React from 'react';
import { Text, View } from 'react-native';

import { ApiError, api, login, signup, verifyMfa } from '../lib/api';
import type { AuthLink } from '../lib/deepLink';
import { MIN_PASSWORD, newPasswordProblem, signupProblem } from '../lib/forms';
import { Button, Card, Checkbox, ErrorText, Field, Headline, Muted, Note, Screen, styles } from '../ui';

const webBase = ((Constants.expoConfig?.extra ?? {}) as Record<string, string>).webBaseUrl ?? 'https://nelavista.com';

type Mode = 'signin' | 'signup' | 'forgot';

function openLegal(path: string): void {
  void WebBrowser.openBrowserAsync(`${webBase}${path}`);
}

function SwitchLink({ prompt, label, onPress }: { prompt: string; label: string; onPress: () => void }): JSX.Element {
  return (
    <View style={{ alignItems: 'center', gap: 4, marginTop: 8 }}>
      <Muted>{prompt}</Muted>
      <Text accessibilityRole="button" onPress={onPress} style={[styles.h2, { color: colors.accentStrong, padding: 8 }]}>
        {label}
      </Text>
    </View>
  );
}

function SignIn({ onSignedIn, setMode }: { onSignedIn: () => void; setMode: (mode: Mode) => void }): JSX.Element {
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [reveal, setReveal] = React.useState(false);
  const [challenge, setChallenge] = React.useState<string | null>(null);
  const [code, setCode] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function submit(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      if (challenge) await verifyMfa(challenge, code.trim());
      else await login(email.trim().toLowerCase(), password);
      onSignedIn();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'mfa_required') {
        const details = err.details as { mfa_token?: string } | undefined;
        if (details?.mfa_token) {
          setChallenge(details.mfa_token);
          return;
        }
      }
      setError(err instanceof ApiError ? err.message : 'Could not sign you in. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  if (challenge) {
    return (
      <Screen eyebrow="Two-factor" title="Enter your code">
        <Muted>Your account has two-factor authentication. Enter the code from your authenticator app.</Muted>
        <Field
          autoComplete="one-time-code"
          keyboardType="number-pad"
          label="Code"
          maxLength={20}
          onChangeText={setCode}
          value={code}
        />
        <ErrorText message={error} />
        <Button
          disabled={busy || code.trim().length < 6}
          label={busy ? 'Checking…' : 'Verify and sign in'}
          onPress={() => void submit()}
        />
        <Button label="Use a different account" onPress={() => setChallenge(null)} tone="ghost" />
      </Screen>
    );
  }

  return (
    <Screen eyebrow="Nelavista" title="Welcome back">
      <Headline soft="on this device." strong="Your learning, proof and earnings," />
      <Field
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        label="Email"
        onChangeText={setEmail}
        textContentType="emailAddress"
        value={email}
      />
      <Field
        autoComplete="current-password"
        label="Password"
        onChangeText={setPassword}
        secureTextEntry={!reveal}
        textContentType="password"
        value={password}
      />
      <Checkbox checked={reveal} label="Show password" onChange={setReveal} />
      <ErrorText message={error} />
      <Button
        disabled={busy || !email.includes('@') || password.length === 0}
        label={busy ? 'Signing in…' : 'Sign in'}
        onPress={() => void submit()}
      />
      <Button label="Forgot your password?" onPress={() => setMode('forgot')} tone="ghost" />
      <SwitchLink label="Create an account" onPress={() => setMode('signup')} prompt="New to Nelavista?" />
    </Screen>
  );
}

function SignUp({ onSignedIn, setMode }: { onSignedIn: () => void; setMode: (mode: Mode) => void }): JSX.Element {
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [username, setUsername] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [reveal, setReveal] = React.useState(false);
  const [accepted, setAccepted] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function submit(): Promise<void> {
    const problem = signupProblem({ email: email.trim(), username: username.trim(), password, accepted });
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signup({
        email: email.trim().toLowerCase(),
        username: username.trim(),
        password,
        name: name.trim() || undefined,
      });
      onSignedIn();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create your account. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen eyebrow="Nelavista" onBack={() => setMode('signin')} title="Create your account">
      <Muted>One account for your courses, skills, evidence, work and earnings.</Muted>
      <Field autoComplete="name" label="Name" onChangeText={setName} textContentType="name" value={name} />
      <Field
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        label="Email"
        onChangeText={setEmail}
        textContentType="emailAddress"
        value={email}
      />
      <Field
        autoCapitalize="none"
        autoComplete="username"
        hint="Letters, numbers, dot, dash or underscore."
        label="Username"
        onChangeText={setUsername}
        textContentType="username"
        value={username}
      />
      <Field
        autoComplete="new-password"
        hint={`At least ${MIN_PASSWORD} characters.`}
        label="Password"
        onChangeText={setPassword}
        secureTextEntry={!reveal}
        textContentType="newPassword"
        value={password}
      />
      <Checkbox checked={reveal} label="Show password" onChange={setReveal} />
      <Checkbox checked={accepted} label="I accept the terms and the privacy notice." onChange={setAccepted} />
      <Card tone="tinted">
        <Muted>Read them before you accept:</Muted>
        <Button label="Terms of Service" onPress={() => openLegal('/legal/terms')} tone="ghost" />
        <Button label="Privacy Notice" onPress={() => openLegal('/legal/privacy')} tone="ghost" />
      </Card>
      <ErrorText message={error} />
      <Button disabled={busy} label={busy ? 'Creating your account…' : 'Create account'} onPress={() => void submit()} />
      <SwitchLink label="Sign in" onPress={() => setMode('signin')} prompt="Already have an account?" />
    </Screen>
  );
}

function Forgot({ setMode }: { setMode: (mode: Mode) => void }): JSX.Element {
  const [email, setEmail] = React.useState('');
  const [sent, setSent] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function submit(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const result = await api.post<{ message: string }>('/auth/password/reset-request', {
        email: email.trim().toLowerCase(),
      });
      // Same answer whether or not the address has an account (anti-enumeration).
      setSent(result.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send the link. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen eyebrow="Account" onBack={() => setMode('signin')} title="Reset your password">
      <Muted>Enter your email. If it has an account, we send a link that opens this app to set a new password.</Muted>
      <Field
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        label="Email"
        onChangeText={setEmail}
        value={email}
      />
      <Note message={sent} />
      <ErrorText message={error} />
      <Button
        disabled={busy || !email.includes('@')}
        label={busy ? 'Sending…' : sent ? 'Send again' : 'Send the reset link'}
        onPress={() => void submit()}
      />
      <Button label="Back to sign in" onPress={() => setMode('signin')} tone="ghost" />
    </Screen>
  );
}

function ResetFromLink({ token, onDone }: { token: string; onDone: () => void }): JSX.Element {
  const [password, setPassword] = React.useState('');
  const [confirm, setConfirm] = React.useState('');
  const [reveal, setReveal] = React.useState(false);
  const [done, setDone] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function submit(): Promise<void> {
    const problem = newPasswordProblem(password, confirm);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await api.post<{ message: string }>('/auth/password/reset', { token, password });
      setDone(result.message);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'This link could not be used. Ask for a new one from the sign-in screen.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <Screen eyebrow="Account" title="Password updated">
        <Note message={done} />
        <Muted>Other devices were signed out. Sign in with your new password.</Muted>
        <Button label="Go to sign in" onPress={onDone} />
      </Screen>
    );
  }

  return (
    <Screen eyebrow="Account" onBack={onDone} title="Choose a new password">
      <Field
        autoComplete="new-password"
        hint={`At least ${MIN_PASSWORD} characters.`}
        label="New password"
        onChangeText={setPassword}
        secureTextEntry={!reveal}
        value={password}
      />
      <Field
        autoComplete="new-password"
        label="Repeat the new password"
        onChangeText={setConfirm}
        secureTextEntry={!reveal}
        value={confirm}
      />
      <Checkbox checked={reveal} label="Show passwords" onChange={setReveal} />
      <ErrorText message={error} />
      <Button disabled={busy} label={busy ? 'Saving…' : 'Set the new password'} onPress={() => void submit()} />
    </Screen>
  );
}

function VerifyFromLink({ token, onDone }: { token: string; onDone: () => void }): JSX.Element {
  const [state, setState] = React.useState<{ status: 'working' | 'done' | 'error'; message?: string }>({
    status: 'working',
  });

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const me = await api.post<{ email: string }>('/auth/email/verify', { token });
        if (!cancelled) setState({ status: 'done', message: `${me.email} is confirmed.` });
      } catch (err) {
        if (!cancelled) {
          setState({
            status: 'error',
            message:
              err instanceof ApiError
                ? err.message
                : 'This link could not be used. Ask for a new one from Settings after signing in.',
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <Screen eyebrow="Account" title="Confirm your email">
      {state.status === 'working' ? <Muted>Confirming…</Muted> : null}
      {state.status === 'done' ? <Note message={state.message ?? null} /> : null}
      {state.status === 'error' ? <ErrorText message={state.message ?? null} /> : null}
      {state.status !== 'working' ? <Button label="Continue" onPress={onDone} /> : null}
    </Screen>
  );
}

export function Auth({
  link,
  onLinkHandled,
  onSignedIn,
  signedIn,
}: {
  link: AuthLink | null;
  onLinkHandled: () => void;
  onSignedIn: () => void;
  /** True when a session exists and only an email link is being finished. */
  signedIn: boolean;
}): JSX.Element {
  const [mode, setMode] = React.useState<Mode>('signin');

  if (link?.kind === 'verify-email') {
    return (
      <VerifyFromLink
        onDone={() => {
          onLinkHandled();
          if (signedIn) onSignedIn();
        }}
        token={link.token}
      />
    );
  }
  if (link?.kind === 'reset-password') {
    return <ResetFromLink onDone={onLinkHandled} token={link.token} />;
  }

  if (mode === 'signup') return <SignUp onSignedIn={onSignedIn} setMode={setMode} />;
  if (mode === 'forgot') return <Forgot setMode={setMode} />;
  return <SignIn onSignedIn={onSignedIn} setMode={setMode} />;
}
