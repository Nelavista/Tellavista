# Mobile 1.0: build order for Android and iOS

One app, its first store release: **Nelavista 1.0** for iPhone and Android, built from
`apps/mobile` (Expo SDK 52, React Native 0.76) on the **V2 API**. "V1" and "V2" in this
document are the *web platform* generations (Flask on `main`, FastAPI + React on
`develop`). The phone app has no V1; it carries V2 plus the V1 features V2 lacked.

Written 2026-12-15. Related: ADR-0012 (mobile/web lockstep), ADR-0010 (force
update), ADR-0007 (offline queue), ADR-0009 (tokens), `docs/store/mobile-store-readiness.md`,
`docs/runbooks/mobile-release.md`, `docs/design/UI-PRINCIPLES.md`.

---

## 1. Where the feature set came from

### 1.1 V1 → V2 (web) gaps found in the audit

V1 kept shipping on `main` after the V2 parity audit froze its inventory on
2026-11-08 (`docs/v2-ui/PARITY.md`). The V1 commits after that date, checked
against `develop`:

| V1 feature (commits on `main`) | In V2 before this work | Now |
|---|---|---|
| Four-space Choose Path (89a53c3) | Yes (onboarding `preferred_path`) | Yes |
| Footer share intents (61560cf) | Yes | Yes |
| **Discover**: verified scholarships, internships, programmes, saves, applications, reports (42fad99, bcad05b, 12525d4, af6084f TEF entry) | No | Ported: `port/discover-v2` |
| **Gigs**: partner-platform gigs, providers, sync runs, saves (312b01f, 6db5e78, b6e66e0, af6084f NaijaLancers) | No | Ported: `port/gigs-v2` |
| **Talent requests**: employer intake site and request emails (b2aca28, c4b992a, 6a164ab) | No | Ported: `port/talent-requests-v2` |
| **Multi-university campus maps** (fb072d5, edf795b, dd9553c) | One campus only | Ported: `port/campus-maps-v2` |
| Landing "Entrepreneurship" card → Discover | No | With the Discover port |
| Skill section redesign (a202e63), UI fixes (f667392, 15b2230) | V2 has its own design | Not ported (V1 styling) |
| gitleaks (85151d4), Railway Dockerfile (8577aea) | V2 has its own CI and infra | Not applicable |
| "Mobile app coming soon" (0446e62) | Added to V2 web too (5721ce3) | Both |

Migrations for the four ports are chained after `20261126_1400` in this order:
`20261215_1000` Discover → `1100` Gigs → `1200` Talent requests → `1300` Campus maps.

### 1.2 V2 web → mobile gaps found in the audit

Before this work, mobile called 122 of the API's 168 paths; **46 paths the web used
had no mobile screen**, including the re-consent gate ADR-0012 makes a store
blocker. All of them are now on mobile except the six that are web-only by design
(public marketing, email-link landings, the public share page and language-profile
editing). `pnpm check:mobile-drift` (CI) keeps it that way.

---

## 2. What is in 1.0

Five tabs in a floating pill bar: **Home, Academia, Skills, Work, Me**.

| Area | Screens |
|---|---|
| Account | Native sign in (with 2FA), **sign up**, forgot password, reset and email-verify from the email link, **change password**, sign out |
| First run | **Onboarding / Choose Path**: name, first space, then university → faculty → department → courses (level filter) for Academia, or university only for Campus; waitlist for an uncovered university |
| Consent | **Re-consent gate** when Terms or Privacy versions change; consent history; contributor terms accepted inline from Eligibility |
| Home | Next step (inverted card), this semester, notices, jump-back rows |
| Academia | Dashboard root, **course** and **topic** detail, materials, Ask Nelavista, CBT, **CBT history**, **adaptive practice**, Campus with **multi-university maps** (opens Apple/Google Maps) |
| Skills | Skills root, **My learning** with progress, paths, lessons (records lesson start), practice, Language lab, languages, Verification, assessments, **attempt review**, **practical tasks**, transcript, talent profile |
| Work | Opportunities hub, opportunity detail with why/what is missing, **matches**, **eligibility** with blocker actions, **applications**, **Discover** (+ detail, mine), **Gigs** (+ detail, mine), My work with **cohort invites**, assignment (**start**, submit offline-safe, **messages**), **submissions**, **quality**, earnings |
| Me | Hub, **profile** (bio, location, **date of birth**, visibility, **availability**), security, notifications, settings and data (push, email, **newsletter**, export, delete account), **devices**, consent history, switch space, help and legal |
| Shell | Secure token storage, SQLite offline queue, deep + universal links for every web path, notification tap routing, Android back button, 426 force-update screen, pull to refresh, safe areas |

Bold = new in this build.

---

## 3. Build order

Do the steps in order; each one unblocks the next. **Owner** says who can do it:
*repo* means a code change in this repository; *you* means an account, a console or a
device only the team has.

### Phase A: code (done in `feat/mobile-complete`)

1. **Shell**: router (`src/lib/router.ts`), deep links for all web paths
   (`src/lib/deepLink.ts`), floating tab bar (`src/navigation.tsx`), design
   primitives (`src/ui.tsx`), safe areas (`react-native-safe-area-context`). *repo*
2. **Account**: native sign-up, reset, verify, change password (`screens/Auth.tsx`,
   `screens/Me.tsx`). *repo*
3. **Re-consent gate** (`screens/ConsentGate.tsx`, `lib/consent.ts`): the store
   blocker from ADR-0012. *repo*
4. **Onboarding / Choose Path** (`screens/Onboarding.tsx`). *repo*
5. **Screens for the 46 paths** (`AcademiaMore`, `SkillsMore`, `WorkMore`,
   `OpportunitiesMore`, `Discover`, `Gigs`, `Campus`, `Me`). *repo*
6. **API ports from V1**: Discover, Gigs, Talent requests, Campus maps; regenerate
   the API client (`pnpm generate:api-client`); swap `src/lib/contracts.ts` to the
   generated types. *repo*
7. **Checks**: `pnpm --filter @nelavista/mobile typecheck`, `test`,
   `pnpm check:mobile-drift`; all run in CI (`ci-js.yml`). *repo*

### Phase B: accounts and identifiers (you, once)

8. **Apple Developer Program** (organisation enrolment needs a D-U-N-S number;
   allow 1–2 weeks). Note the **Team ID**.
9. **Google Play Console** organisation account (one-off fee; identity
   verification can take days). New personal accounts must run a 14-day closed
   test with 12+ testers before production, so use an **organisation** account.
10. **Expo**: `npx eas login`, then in `apps/mobile`: `npx eas init`. Put the
    project id in the CI/EAS environment as `EAS_PROJECT_ID` (app.config.js reads it;
    the zero UUID is a placeholder that must not ship).
11. Create the apps: App Store Connect app `com.nelavista.app`; Play app
    `com.nelavista.app`. Note the App Store Connect **app id** (`ascAppId`).
12. **Signing**: let EAS create and hold the iOS distribution certificate and
    provisioning profile and the Android upload keystore (`eas credentials`).
    Nothing goes in the repo (`.gitignore` blocks `*.p8 *.p12 *.keystore *.jks
    *.mobileprovision`).
13. **Submit keys**: App Store Connect API key and a Play service-account JSON,
    stored as EAS secrets (`docs/runbooks/mobile-release.md`, "Repository
    configuration").

### Phase C: links and push (repo + you)

14. **Universal / App Links**: serve from the **web host**
    `https://nelavista.com/.well-known/apple-app-site-association` (Team ID +
    `com.nelavista.app`, paths `*`) and `/.well-known/assetlinks.json` (package +
    the Play **app signing** SHA-256, from Play Console → App integrity). Same for
    `dev.nelavista.com` with the `.dev` ids. Until these exist, links open the web;
    the `nelavista://` scheme works regardless.
15. **Push**: iOS: create an APNs key in the Apple portal, upload it with
    `eas credentials`. Android: create a Firebase project, add the
    `google-services.json` as an EAS file secret, upload the FCM V1 service
    account to Expo. Then set the API's push credentials for the environment.

### Phase D: builds (Android first, it needs no Mac and no review to sideload)

16. **Android dev build** on a phone or emulator:
    `pnpm --filter @nelavista/mobile build:dev -- --platform android`, install the
    APK, `make mobile-start`. Walk every tab against `api-dev`.
17. **Android preview** (`eas build --profile preview --platform android`): an
    installable APK for internal testers on staging.
18. **iOS preview** (`eas build --profile preview --platform ios`): register test
    iPhones with `eas device:create` first (ad hoc), or skip to TestFlight.
19. **QA pass** on both (section 4).
20. **Production builds** from a version tag (`docs/runbooks/mobile-release.md`):
    bump `expo.version` to `1.0.0` (already set), tag `v1.0.0`, approve the
    `production-mobile` environment. `appVersionSource: remote` makes EAS own the
    build number; `autoIncrement` raises it each build.

### Phase E: store listing and submission (you)

21. Screenshots from the release build with the seeded review account
    (`docs/store/mobile-store-readiness.md`, capture checklist).
22. Listing copy, data-safety / privacy nutrition answers, age rating (16+), the
    review notes with the review account (password only in the consoles).
23. **TestFlight** internal → external beta; **Play internal testing** →
    closed testing. `eas submit --platform all --latest` (Play submits as a
    draft to the internal track; see `eas.json`).
24. Submit for review. Release with **phased release** (iOS) and a **staged
    rollout** (Android: 5% → 20% → 100%).
25. After launch: swap the "coming soon" store badges on V1 (`main`) and V2
    (`develop`) web for real store links, and raise
    `packages/config/versions.json` minimums only when an old build must stop.

---

## 4. QA checklist before the first store build

- [ ] Fresh install → sign up → confirm email from the link (opens the app) → onboarding → the chosen space opens
- [ ] Sign out → forgot password → reset from the email link → sign in
- [ ] 2FA account signs in with a TOTP code
- [ ] Raise `terms_version` on staging → app shows the gate → accept → continues; "Sign out instead" works
- [ ] Every tab root loads; pull to refresh works; Android back returns to Home, then closes the app
- [ ] A link of each kind opens the right screen: `/opportunities/discover/<slug>`, `/opportunities/gigs/<slug>`, `/work/assignments/<id>/messages`, `/academia/courses/<code>`, `/verification/attempts/<id>`
- [ ] Tapping a push notification opens its screen
- [ ] Airplane mode → submit work → reconnect → it syncs once (offline queue)
- [ ] Old build against a raised minimum → the update screen with the store link
- [ ] Delete account from Me → Settings and data
- [ ] Push permission denied → nothing breaks
- [ ] Large text (Dynamic Type / font scale 1.3) and a small screen (iPhone SE, 5" Android) stay usable
- [ ] Screen reader: tab bar, buttons and checkboxes announce role and state

## 5. Known gaps after 1.0 (allowed by ADR-0012)

- Language-profile editing (`/me/languages`) stays on the web.
- Recording tasks in the Language lab stay web-only (the app says so).
- Maps open the phone's map app; there is no in-app map view yet.
- `src/lib/contracts.ts` holds hand-written types for the newly ported endpoints until
  the generated client is regenerated after the port branches merge.
