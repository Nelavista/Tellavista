# apps/mobile

One **Expo (React Native) + TypeScript** codebase for **iOS and Android** (ADR-0001).

**The team has no Mac.** Handling that is a core design constraint:
- iOS is built and tested through **EAS cloud builds** — no Mac required.
- Local development uses the **Android Emulator** (or a real Android device over LAN).
- iOS verification is via **TestFlight** (needs the Apple Developer account) and EAS **simulator builds** if a Mac is ever available.

## Environment = build profile, not runtime (ADR-0002/0009)
`eas.json` sets `APP_VARIANT` per profile; `app.config.js` derives the name, bundle
identifier/package name and API base URL from it:

| Profile | Name | iOS bundle / Android package | API |
|---|---|---|---|
| development | Nelavista Dev | `com.nelavista.app.dev` | `api-dev.nelavista.com` |
| preview | Nelavista (Preview) | `com.nelavista.app.preview` | `api-dev.nelavista.com` |
| production | Nelavista | `com.nelavista.app` | `api.nelavista.com` |

DEV and PROD install **side by side** on one phone.

## Common commands
```bash
make mobile-start            # Expo dev server
make mobile-android          # Android Emulator
pnpm --filter @nelavista/mobile build:dev      # EAS dev build (internal)
pnpm --filter @nelavista/mobile build:prod     # store build (tagged commits only)
pnpm --filter @nelavista/mobile update         # OTA for JS-only changes
```

## What is in 1.0
Five tabs (Home, Academia, Skills, Work, Me) in a floating pill bar. Native sign-up,
sign-in with 2FA, password reset and email verification from the email link,
onboarding / Choose Path, the re-consent gate, and a screen for every API path the
web calls except the few that are web-only by design. Full list and the Android/iOS
build order: `docs/mobile/BUILD-ORDER.md`.

## Layout
| Path | What |
|---|---|
| `App.tsx` | Boot, session, auth links, consent gate, first-run onboarding, signed-in shell |
| `src/navigation.tsx` | Route → screen switch and the floating tab bar |
| `src/lib/router.ts` | Pure navigation reducer (stack per tab, Android back) |
| `src/lib/deepLink.ts` | Web paths, `nelavista://` and notification payloads → routes |
| `src/ui.tsx` | Design primitives; follow `docs/design/UI-PRINCIPLES.md` |
| `src/lib/contracts.ts` | Hand-written types for endpoints not yet in the generated client |
| `src/screens/` | Screens, one file per area |

## Checks
```bash
pnpm --filter @nelavista/mobile typecheck
pnpm --filter @nelavista/mobile test     # router, links, consent, forms, offline queue
pnpm check:mobile-drift                  # web path with no mobile caller fails (ADR-0012)
pnpm --filter @nelavista/mobile doctor   # expo-doctor: native module versions vs SDK 52
```
All but `doctor` run in CI.

## In the shell
Secure token storage, the SQLite offline queue with an idempotent retry, deep and
universal links, push registration and notification-tap routing, the Android back
button, per-environment build profiles and the 426 force-update screen
(ADR-0007/0009/0010).
Release: `docs/runbooks/mobile-release.md`; store readiness:
`docs/store/mobile-store-readiness.md`.
