# Mobile 1.0: what is left to do

The app code is finished and on the `release/mobile-1.0` branch. Everything below is
what still has to happen, in order. Tick each box as it is done.

**Who:** *You* = needs your accounts or a phone. *Dev* = a code or config change.

---

## Step 1. First Android test (on your own PC, no store accounts needed)

No V2 API is online yet, so for this first test the phone talks to the API running
on your PC. The phone and the PC must be on the same Wi-Fi.

- [ ] **You:** create a free Expo account at https://expo.dev/signup.
- [x] Expo project created (id `871acde1-476f-402b-91f8-0ebace48f516`, in `app.config.js`).
- [ ] **You:** in your own PowerShell window (it asks for your password), in `apps/mobile`:
      `npx eas-cli login`.
- [ ] **You:** build the test app in the cloud (about 15–20 min, free):
      `npx eas-cli build --profile development --platform android`.
      Open the link it prints on your Android phone and install the APK.
- [ ] **You:** on the PC, start the API so the phone can reach it:
      `make up`, `make db-upgrade`, `make seed-local`, then
      `uv run --package nelavista-api uvicorn app.main:app --host 0.0.0.0 --port 8000 --app-dir apps/api`
      (`--host 0.0.0.0` lets the phone reach it; `make api-dev` only listens to the PC itself).
- [ ] **You:** find the PC's Wi-Fi address (`ipconfig` → IPv4, e.g. `192.168.1.20`) and start the app server:
      `$env:API_BASE_URL = "http://192.168.1.20:8000"; pnpm --filter @nelavista/mobile start`
      (PowerShell). Allow it through Windows Firewall if asked.
      Open the installed app on the phone; it connects to the PC.
- [ ] **You:** walk the test list in Step 2 and note anything wrong.

## Step 2. Test list (on the phone)

- [ ] Sign up → open the confirmation email (Mailpit, http://localhost:8025) → choose a space → it opens
- [ ] Sign out → forgot password → reset from the email → sign in
- [ ] Every tab opens: Home, Academia, Skills, Work, Me; pull down refreshes
- [ ] Android back button goes back, and from Home closes the app
- [ ] Discover, Gigs and Campus map open and show the seeded data
- [ ] Turn on airplane mode → submit work → turn it off → it sends once
- [ ] Delete account from Me → Settings and data
- [ ] Large text (phone font size at maximum) still readable; nothing cut off

## Step 3. Put V2 online (needed before any store build)

The store app must talk to a real server, not your PC.

- [ ] **You:** create the `nelavista-v2` project in the Supabase account (see "Database" below).
- [ ] **You + Dev:** deploy the V2 API, worker and web from `release/mobile-1.0`
      (merged into `develop`) following `docs/runbooks/v2-launch-checklist.md`.
- [ ] **Dev:** run the four new migrations on the real Postgres (they only add tables
      and columns; nothing existing changes) and check `/v1/health`.
- [ ] **You:** after deploying, send one test request on `/hire/request` and reply to
      the alert email; the reply must reach the address you typed.

## Step 4. Store accounts (start early, approval takes days to weeks)

- [ ] **You:** Apple Developer Program, organisation (needs a D-U-N-S number). Note the Team ID.
- [ ] **You:** Google Play Console, organisation account (a personal account must run a
      14-day closed test with 12 testers first).
- [ ] **You:** create the app `com.nelavista.app` in App Store Connect and in Play Console.

## Step 5. Signing, push notifications, links

- [ ] **You:** `npx eas-cli credentials` — let EAS create and keep the iOS certificate and
      the Android keystore. Nothing goes in the repo.
- [ ] **You:** App Store Connect API key and a Play service-account JSON, saved as EAS secrets
      (for automatic upload).
- [ ] **You:** Apple push key (APNs) uploaded with `npx eas-cli credentials`; a Firebase project for
      Android push, its `google-services.json` saved as an EAS file secret.
- [ ] **Dev:** serve `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json`
      from `nelavista.com` (needs the Team ID and the Play signing SHA-256), so links open the app.

## Step 6. Store builds and listing

- [ ] **You:** preview builds for testers: `npx eas-cli build --profile preview --platform all`.
- [ ] **You:** screenshots from the real app with the review account
      (`docs/store/mobile-store-readiness.md`).
- [ ] **You:** listing text, privacy / data-safety answers, age rating 16+, review notes,
      review account (password only in the store consoles).
- [ ] **Dev:** tag `v1.0.0` → the release workflow builds both platforms
      (`docs/runbooks/mobile-release.md`).
- [ ] **You:** TestFlight and Play internal testing first, then submit for review.
- [ ] **You:** release slowly: iOS phased release; Android 5% → 20% → 100%.

## Step 7. After the app is live

- [ ] **Dev:** replace the "coming soon" badges on the V1 site (`main`) and V2 site
      (`develop`) with the real store links.

---

## Database (decided 2026-12-15)

V2 gets its **own project in the same Supabase account as V1**. It cannot share
V1's tables: V2's design is different, and V1 keeps running untouched for 30 days
after the switch as the rollback. V1's data is copied in once
(`tools/export_v1` → admin Import; safe to run again on switch day). Setup is in
`docs/runbooks/v2-launch-checklist.md`, section 2.
