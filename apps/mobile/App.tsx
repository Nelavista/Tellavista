import type { MeOut, ProfileOut } from '@nelavista/api-client';
import { StatusBar } from 'expo-status-bar';
import * as React from 'react';
import { AppState, BackHandler, Linking, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { UpgradeRequired, api, hydrateSession, refresh, setUpgradeHandler } from './src/lib/api';
import { type AuthLink, parseAuthLink, parseDeepLink, routeFromNotification, type Route } from './src/lib/deepLink';
import { onNotificationTapped, registerForPush } from './src/lib/notifications';
import { reduce, tabOf, type NavAction } from './src/lib/router';
import { flushQueue } from './src/lib/sync';
import { RouteView, TabBar } from './src/navigation';
import { Auth } from './src/screens/Auth';
import { ConsentGate } from './src/screens/ConsentGate';
import { OnboardingScreen } from './src/screens/Onboarding';
import { Button, Card, H2, Loading, Muted, type Nav, NavContext, Screen, ShellProvider } from './src/ui';

function UpgradeScreen({ error }: { error: UpgradeRequired }): JSX.Element {
  return (
    <Screen title="Update required">
      <Card>
        <H2>This version is no longer supported</H2>
        <Muted>
          Update Nelavista to keep your learning, proof and earnings in sync.
          {error.minVersion ? ` Minimum version: ${error.minVersion}.` : ''}
        </Muted>
        {error.storeUrl ? (
          <Button label="Open the store" onPress={() => void Linking.openURL(error.storeUrl as string)} />
        ) : null}
      </Card>
    </Screen>
  );
}

function SignedIn({
  me,
  onSignedOut,
  onMeChanged,
}: {
  me: MeOut;
  onSignedOut: () => void;
  onMeChanged: () => void;
}): JSX.Element {
  const [stack, setStack] = React.useState<Route[]>([{ name: 'home' }]);
  const stackRef = React.useRef(stack);
  stackRef.current = stack;
  const route = stack[stack.length - 1] ?? { name: 'home' };

  const dispatch = React.useCallback((action: NavAction) => setStack((current) => reduce(current, action)), []);
  const nav = React.useMemo<Nav>(
    () => ({
      navigate: (next) => dispatch({ type: 'push', route: next }),
      back: () => dispatch({ type: 'back' }),
      replace: (next) => dispatch({ type: 'replace', route: next }),
    }),
    [dispatch],
  );

  // Android hardware back pops the stack; on Home's root the OS closes the app.
  React.useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      const current = stackRef.current;
      const next = reduce(current, { type: 'back' });
      if (next === current) return false;
      setStack(next);
      return true;
    });
    return () => subscription.remove();
  }, []);

  // Universal links and `nelavista://` both arrive here.
  React.useEffect(() => {
    const handle = (url: string | null): void => {
      const next = url ? parseDeepLink(url) : null;
      if (next) nav.navigate(next);
    };
    void Linking.getInitialURL().then(handle);
    const subscription = Linking.addEventListener('url', (event) => handle(event.url));
    return () => subscription.remove();
  }, [nav]);

  // A tapped push notification opens the screen it is about.
  React.useEffect(
    () =>
      onNotificationTapped((data) => {
        const next = routeFromNotification(data);
        nav.navigate(next ?? { name: 'notifications' });
      }),
    [nav],
  );

  // Retry queued work when the app comes back to the foreground.
  React.useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void flushQueue();
    });
    void flushQueue();
    return () => subscription.remove();
  }, []);

  React.useEffect(() => {
    void registerForPush();
  }, []);

  return (
    <NavContext.Provider value={nav}>
      <ShellProvider value>
        <View style={{ flex: 1 }}>
          <RouteView
            key={`${stack.length}:${JSON.stringify(route)}`}
            me={me}
            navigate={nav.navigate}
            onMeChanged={onMeChanged}
            onSignedOut={onSignedOut}
            route={route}
          />
          <TabBar active={tabOf(route)} onSelect={(tab) => dispatch({ type: 'tab', tab })} />
        </View>
      </ShellProvider>
    </NavContext.Provider>
  );
}

/**
 * New accounts finish onboarding before the workspace opens. Older accounts that
 * already have a path or an enrolment are never sent back through it.
 */
function needsOnboarding(me: MeOut, profile: ProfileOut | null): boolean {
  if (!profile) return false;
  return !profile.onboarding_completed_at && !me.preferred_path && !profile.preferred_path;
}

function Root(): JSX.Element {
  const [booting, setBooting] = React.useState(true);
  const [me, setMe] = React.useState<MeOut | null>(null);
  const [profile, setProfile] = React.useState<ProfileOut | null>(null);
  const [upgrade, setUpgrade] = React.useState<UpgradeRequired | null>(null);
  const [authLink, setAuthLink] = React.useState<AuthLink | null>(null);

  React.useEffect(() => {
    setUpgradeHandler(setUpgrade);
    return () => setUpgradeHandler(null);
  }, []);

  // Verify-email and reset-password links work signed in or out.
  React.useEffect(() => {
    const handle = (url: string | null): void => {
      const link = url ? parseAuthLink(url) : null;
      if (link) setAuthLink(link);
    };
    void Linking.getInitialURL().then(handle);
    const subscription = Linking.addEventListener('url', (event) => handle(event.url));
    return () => subscription.remove();
  }, []);

  const loadMe = React.useCallback(async (): Promise<void> => {
    try {
      const [nextMe, nextProfile] = await Promise.all([
        api.get<MeOut>('/auth/me'),
        api.get<ProfileOut>('/me').catch(() => null),
      ]);
      setMe(nextMe);
      setProfile(nextProfile);
    } catch (err) {
      if (err instanceof UpgradeRequired) return;
      setMe(null);
      setProfile(null);
    }
  }, []);

  React.useEffect(() => {
    void (async () => {
      try {
        const hasToken = await hydrateSession();
        if (hasToken && (await refresh())) await loadMe();
      } catch {
        // A stale refresh token is not an error the student needs to see.
      } finally {
        setBooting(false);
      }
    })();
  }, [loadMe]);

  const signedOut = React.useCallback(() => {
    setMe(null);
    setProfile(null);
  }, []);

  if (upgrade) return <UpgradeScreen error={upgrade} />;
  if (booting) {
    return (
      <Screen title="Nelavista">
        <Loading />
      </Screen>
    );
  }

  if (!me || authLink) {
    return (
      <Auth
        link={authLink}
        onLinkHandled={() => setAuthLink(null)}
        onSignedIn={() => void loadMe()}
        signedIn={me !== null}
      />
    );
  }

  return (
    <ConsentGate onSignedOut={signedOut}>
      {needsOnboarding(me, profile) ? (
        <OnboardingScreen firstRun onDone={() => void loadMe()} />
      ) : (
        <SignedIn me={me} onMeChanged={() => void loadMe()} onSignedOut={signedOut} />
      )}
    </ConsentGate>
  );
}

export default function App(): JSX.Element {
  return (
    <SafeAreaProvider>
      <Root />
      <StatusBar style="light" />
    </SafeAreaProvider>
  );
}
