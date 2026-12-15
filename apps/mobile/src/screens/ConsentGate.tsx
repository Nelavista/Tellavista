/**
 * Re-consent gate (ADR-0012 amendment: required before store submission).
 *
 * Mirrors the web `ConsentGate`: when the published terms version moves past the
 * version a student last accepted, the workspace is replaced by a full-screen
 * prompt until they accept or sign out. The API already records consent; this is
 * the prompt, not a second source of truth.
 *
 * A failed read never locks the student out: the gate only appears when both
 * reads succeed and show an outdated version.
 */
import type { ConsentListOut, PlatformConfigOut } from '@nelavista/api-client';
import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import * as React from 'react';

import { ApiError, api, logout } from '../lib/api';
import { outdatedConsents } from '../lib/consent';
import { useApi } from '../lib/useApi';
import { Button, Card, Checkbox, ErrorText, Headline, Muted, Screen } from '../ui';

const webBase = ((Constants.expoConfig?.extra ?? {}) as Record<string, string>).webBaseUrl ?? 'https://nelavista.com';

export function ConsentGate({
  children,
  onSignedOut,
}: {
  children: React.ReactNode;
  onSignedOut: () => void;
}): JSX.Element {
  const config = useApi<PlatformConfigOut>('/platform/config');
  const consents = useApi<ConsentListOut>('/me/consents');
  const [checked, setChecked] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  if (config.remote.status !== 'ready' || consents.remote.status !== 'ready') return <>{children}</>;

  const version = config.remote.data.terms_version;
  const needs = outdatedConsents(consents.remote.data.consents, version);
  if (needs.length === 0) return <>{children}</>;

  async function accept(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      for (const item of needs) {
        await api.post('/auth/consent', { kind: item.kind, document_version: version, granted: true });
      }
      setChecked(false);
      consents.reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not record your acceptance. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const labels = needs.map((item) => item.label).join(' and ');

  return (
    <Screen eyebrow="Before you continue" title="Updated terms">
      <Headline soft={`Version ${version} is now current.`} strong="We published a new version." />
      <Muted>Read the documents below and accept them to keep using Nelavista on this device.</Muted>
      <Card>
        {needs.map((item) => (
          <Button
            key={item.kind}
            label={`Read the ${item.label}`}
            onPress={() => void WebBrowser.openBrowserAsync(`${webBase}${item.path}`)}
            tone="ghost"
          />
        ))}
      </Card>
      <Checkbox checked={checked} label={`I have read and accept the current ${labels}.`} onChange={setChecked} />
      <ErrorText message={error} />
      <Button
        disabled={!checked || busy}
        label={busy ? 'Recording…' : 'Accept and continue'}
        onPress={() => void accept()}
      />
      <Button
        label="Sign out instead"
        onPress={() => {
          void (async () => {
            await logout();
            onSignedOut();
          })();
        }}
        tone="ghost"
      />
    </Screen>
  );
}
