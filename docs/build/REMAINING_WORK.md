# V2 remaining work - build tracker

> **Build history, not the UI readiness list.** This tracker records the
> implementation work through 2026-10-27. For the current public/auth/app/admin
> screen gaps and the launch blockers, use `docs/v2-ui/AUDIT.md` and
> `docs/v2-ui/ROUTE-MAP.md`.

Last updated: 2026-12-17 (full audit of `main` and `develop`: open work is §M
below. 2026-12-15: mobile 1.0 and the four V1 ports merged into `develop`, §L.
Earlier, 2026-11-26: audit refresh; the V1 delta I1-I8 is ported and the
web public-route test wait budget was raised after a reproducible slow-import
failure. Earlier: 2026-11-08 V1 delta ported; Phases 0-10 delivered as code;
B13/B14 typed contracts and web + mobile screens; F7 curriculum seeded; G1-G5
policy plus admin controls; the B6 answer drafts and B7 re-verification prompt
closed; the API suite run green - see Verification below. UI readiness is tracked
separately in `docs/v2-ui/AUDIT.md`. The 2026-11-23 impact/PostHog change is
recorded in `AUDIT.md` §11; the 2026-11-26 re-audit is §K below.)

This is the build list still to do for V2, in the order it was worked through. It
exists so progress is visible and nothing gets forgotten. UI readiness and the
missing public/app/admin screens are tracked separately in
`docs/v2-ui/AUDIT.md`. The build prompt's rules still apply: V1 untouched, no
production data, small changes behind feature flags, tests with the code.

Status legend: `[ ]` to do · `[~]` in progress · `[x]` done · `[!]` blocked on you
or on an external decision.

## Verification (last full code run 2026-12-15)

**2026-12-15 run** (mobile 1.0 and the four V1 ports, before merging to `develop`):
API `pytest` **576 passed, 1 skipped**; `ruff` clean; one Alembic head
`20261215_1300`; typecheck web, admin, mobile clean; web **96/96**, admin **12/12**,
mobile **30/30** (31 with the Discover archive link test); `check:mobile-drift`
passed; web budget **127.4 KB of 150 JS, 11.0 KB of 20 CSS**. GitHub CI on PR #43
also ran the migrations against Postgres: passed. Still owed: a successful EAS
Android build, manual 2FA/a11y passes.

Run after the last code change, not before it. Every line below is a command that
was executed and its real result.

**2026-11-26 run** (after the public-route wait-budget change):

| Check | Command | Result |
|---|---|---|
| Typechecks | `pnpm typecheck` (turbo, 8 tasks) | **8/8 successful** |
| Web DOM/unit | `vitest run` in `apps/web` | **82 passed** (15 files) |
| Admin DOM | `vitest run` in `apps/admin` | **4 passed** (2 files) |
| API suite | `pytest -q -x` in `apps/api` | **442 passed, 1 skipped** (7 min 03 s); only Alembic `path_separator` deprecation warnings |
| Web build + budget | `vite build`, `node tools/check_web_budget.mjs` | **125.8 KB gzip JS of 150, 10.3 KB gzip CSS of 20** |
| Not run | mobile `vitest`, lint, Postgres migration job, manual 2FA/a11y passes | still owed |

**2026-11-08 run** (kept for history; the budget figure below predates the
redesign and PostHog wiring):

| Check | Command | Result |
|---|---|---|
| API suite (including migrations) | `pytest -q` in `apps/api` | **366 passed, 1 skipped, 1 failed** on 2026-11-08 — the failure (`test_export_v1`) was a stale expectation for the I7 course fields; the test was updated and `tests/test_export_v1.py` then passed. New coverage: `tests/test_skills_catalog.py` (4 passed) |
| Web DOM/unit | `npx vitest run` in `apps/web` | **65 passed** (12 files, 2026-11-08) |
| Admin DOM | `npx vitest run` in `apps/admin` | **2 passed** (2026-11-08) |
| Mobile core (queue, deep links, versions, structured answers) | `npx vitest run` in `apps/mobile` | **14 passed** (2026-11-08) |
| Typechecks | `tsc --noEmit` in web, admin, mobile | **0 errors** each (2026-11-08) |
| Lint | `ruff check` on the changed API files, `eslint` on the changed web/admin/mobile files | **clean**; `ruff check app tests` still reports pre-existing style findings in the imported `app/seed/all_skills/*` data files, which are not reformatted here |
| First-load budget | `node tools/check_web_budget.mjs` after `vite build` | **58.7 KB JS + 1.4 KB CSS** of 150/20 KB (last recorded) |
| Typed client freshness | `node tools/gen_api_client.mjs --schema openapi.json` | regenerated after the B13/B14 models; the generated file is committed |
| Load-test tool | offline: percentile/report maths, over-budget exit 1, unreachable API exit 2 | **works**; no live measurement yet (F6) |

Fixed while verifying (they were real defects, not test noise): the typed client
was stale after the new response models (regenerated, now including Talent,
Materials, Ask and CBT); a generated `answers[current.id]` access lost narrowing
under `noUncheckedIndexedAccess` on both web and mobile; the seed's span-gold
offsets did not point at the words they claimed (a broken assessment, caught by
the new curriculum test); `CandidateListOut` silently dropped the candidate's
name; a passing practical could not move verification from unverified because the
state machine requires `in_progress` first; the scheduler counted an existing
day's job as new on every tick; the platform migration's timestamps were nullable
against the models; and a handful of screens lost null-narrowing against the
stricter generated types.

On 2026-11-08 the web suite's five public-route failures were real defects, not
test noise: `SocialLinks` called `window.matchMedia` unguarded (jsdom and some
embedded browsers omit it) and the Impact route test had been nested inside the
FAQ test so it never ran. Both are fixed, and the stale `test_export_v1` course
expectation was updated for the I7 provenance fields.

## Decisions taken (were open questions)

- **Money rounding rule: approved as documented.** `fee = round_half_up(10% of
  total)`, `department = round_half_up(20% of fee)`, `platform = fee − department`,
  `students = total − fee`; per-student allocation is largest remainder with ties
  by ascending user id. Leftover minor units land with the platform, never with
  the student pool or the department. Recorded in ADR-0011.
- **Mobile ships in lockstep with web** for the core journey screens (D2).
  *Release order, 2026-12-15:* the mobile app launches **first**, on the V2 API,
  while `nelavista.com` is still V1; the V2 website replaces V1 later.
- **G1 — currency:** billing and payout default to **NGN**; allowed currencies are
  NGN, USD, GBP, EUR, GHS, KES and ZAR. Admins change it in the Platform screen.
- **G2 — payouts:** a second approver is required at or above **NGN 50,000.00**
  (5,000,000 minor units); an admin can require one for every payout. Payees need a
  verified email by default; deleted or under-minimum-age accounts are blocked.
- **G3 — age and consent:** paid work starts at **16**; under **18** needs guardian
  consent. Contributor terms are version **2026-10-01**, owner Nelavista, licence
  Nelavista Contributor Licence 1.0.
- **G4 — curriculum:** Nelavista owns and authors the AI Data Annotation
  curriculum in house (`in_house`). The five task types are the five validators the
  engine already has.
- **G5 — ownership:** CODEOWNERS is `@hiipraise`. Launch date is still a business
  input, not a build decision.
- **H2 — Python interpreter:** keep `apps/api/.venv` as the documented local
  interpreter; it stays gitignored and `uv sync` remains the source of truth.
- **TOTP** is the staff second factor (C8/F1); **Resend** is the email provider.

## H. Gaps closed after the first build (2026-11-13)

Five gaps found in a review of the delivered build, and where each one landed.

- [x] **H4 — First-login 2FA browser flow, end to end.** The pieces existed (C8/F1),
  but the first-login path was never exercised as one sequence. `tests/test_two_factor_and_delivery.py`
  now walks login -> `/me` -> `/2fa` -> `/2fa/setup` -> `/2fa/enable` -> next login
  challenged -> code -> session, plus the recovery-code path and its single use.
  `apps/admin/src/first-login-2fa.test.tsx` walks the same flow through the real shell
  (password, enrolment gate, setup, confirm, recovery codes) and the returning-user
  challenge, and asserts no ops screen renders before the factor exists.
- [x] **H5 — Bulk actions.** Review, money and content all edited one record per
  request. Now: `POST /v1/work/review-queue/bulk`, `POST /v1/verification/practical/submissions/bulk-review`,
  `POST /v1/money/payout-batches/bulk` (approve/cancel; **pay stays single** on purpose),
  and `POST /v1/skills/content/{lessons,paths,tasks}/bulk`. Every one answers the same
  `BulkResultOut` (`requested`, `applied`, `unchanged`, `failed[]` with per-id `code`),
  because a bulk call that hides a refusal is worse than no bulk call. A student is
  refused, duplicate ids are collapsed, and one bad id never aborts the batch.
  `app/api/v1/bulk.py` is the shared helper; admin Review, Money and Content have
  selection bars that show the per-id failures. Tests: `tests/test_bulk_actions.py`.
  **Re-checked 2026-11-26:** the admin bars called only `work/review-queue/bulk`,
  `money/payout-batches/bulk` and `skills/content/lessons/bulk`. **Closed
  2026-11-26:** Content now has path and task-template bars and Review has a
  practical-submission bar (own score; fail asks first). Bulk template publish
  now bumps the version like the single PATCH. Tests: `tests/test_bulk_actions.py`,
  `apps/admin/src/bulk-bars.test.tsx`.
- [x] **H6 — Aggregate overview endpoint.** The ops overview screen made six list
  requests and derived its own numbers, so the counts and the audit trail could
  disagree. `GET /v1/ops/overview` returns every queue with its count and timestamp
  from the same query, plus recent audit rows and live projects; `Overview.tsx` reads
  it once. Tests: `tests/test_admin_overview.py`.
- [x] **H7 — Deeper application lifecycle.** `opportunity_applications` moved from
  five loosely-related statuses to a real lifecycle (interested -> applied ->
  shortlisted -> offered -> accepted -> in_progress -> submitted -> completed, with
  rejected/withdrawn/expired) with an explicit transition table
  (`APPLICATION_TRANSITIONS`) enforced in `services/matching/opportunities.py`.
  Skipped steps are refused (409 with the allowed moves), `decided_at` is stamped on
  decisions, re-sending the current status is a no-op, and the ops response carries
  `allowed_next` so the UI cannot offer a refused move. Tests:
  `tests/test_application_lifecycle.py`.
- [x] **H8 — Newsletter and platform announcements.** New `announcements` and
  `newsletter_subscribers` tables (migration `20261113_1000`), a service
  (`services/comms/announcements.py`) and three surfaces: `POST /v1/newsletter/subscribe`
  (public, IP-limited, answer identical for new and existing addresses),
  `GET /v1/announcements` (audience-filtered in the service), and the `/v1/ops`
  administration behind `comms.read`/`comms.write`. Publishing is idempotent: one
  email job per (announcement, subscriber) key, so a second publish sends nothing.
  An unsubscribe deactivates the row instead of deleting it, so an import cannot
  re-subscribe someone who opted out. Admin screen: **Announcements**.
  Student surfaces: `AnnouncementBanner` renders published notices above the
  workspace web screen (`GET /v1/announcements`, dismissible per id and remembered
  across reloads, and silent when the read fails because a notice is news, not a
  dependency); the mobile Home screen shows the same notices as feed cards; and
  `NewsletterSignup` in the public footer posts to `/v1/newsletter/subscribe` with
  the same neutral confirmation for every address.
- [x] **H9 — Leaving the newsletter.** A public opt-in with no way out is not a
  consent flow, so every newsletter email now ends with an unsubscribe link and
  `/newsletter/unsubscribe` (web) confirms it. The link carries an opaque
  per-subscriber token (migration `20261119_1200`, backfilled for addresses that
  existed before the column), never the address: an address in a URL can be
  guessed, and one reader must not be able to opt out another. The token is the
  whole authorisation, so no API response ever returns it. Opening the page does
  not unsubscribe -- mail clients prefetch links -- and the POST is idempotent, so
  a second click is not an error the reader has to interpret.
  Tests: `tests/test_comms.py`, `tests/test_migrations.py`,
  `apps/web/src/comms-surfaces.test.tsx`.

## A. Contracts and tooling

- [x] **A1** Typed client generation adopted. `packages/api-client/src/generated/schema.d.ts`
  is committed, `tools/gen_api_client.mjs` runs on Windows, `ci-contracts.yml`
  regenerates and diffs every PR. Generated types are re-exported from
  `@nelavista/api-client`.
- [x] **A2** Shared V2 types live in `packages/contracts`; the generated schema owns
  the rest.
- [x] **A3** The routes the student journey reads have real `response_model`s,
  including materials, CBT, Ask, talent and the platform policy (B13/B14/G1–G5).
  The generated client now types every screen in this tracker; admin-only write
  routes keep their own models in `apps/admin`.

## B. Web PWA (`apps/web`) — student journey

- [x] **B1** Sign in / register / **verify-email landing** / **password reset**,
  session refreshed from the httpOnly cookie, access token in memory, single-flight
  refresh on 401. Resend is wired into the home banner (F8).
- [x] **B2** Onboarding wizard (university → faculty → department → courses) writing
  real enrolments, **level filter** and the **waitlist path** included.
- [x] **B3** Choose Path + profile basics, switching that never loses learning,
  proof or earnings.
- [x] **B0** Web test harness: Vitest + jsdom, route-guard, CSRF, error-envelope
  and single-flight tests.
- [x] **B-fix** Dev/preview proxy no longer forwards `/api/v1/...` unchanged.
- [x] **B4** Academia dashboard with the five questions, the single next action and
  its reason, skeletons, and the flag-off state.
- [x] **B5** Campus utility page, map links from coordinates.
- [x] **B6** Skills overview, detail, path, lesson reader, practice, my-learning,
  all typed. The practice form is generated from the template schemas; markdown is
  an in-repo subset with a link allow-list. Answers are written to a versioned
  per-student draft in `localStorage` as they are typed and cleared only when the
  API accepts them (`lib/draft.ts`, `useDraft`), so a reload, a closed tab or a
  failed send never loses work — the web counterpart of the mobile queue.
- [x] **B7** Verification hub, sitting, review and transcript, with resume, form
  generation, expiry and zero-for-unanswered. A lowered badge is a prompt, not a
  silent label change: `/verification` returns the latest event's reason and time,
  the hub and the mobile Proof screen show what happened and link straight at the
  re-sitting, and the quality review sends a verification notification carrying
  the skill and assessment so Settings can link to it too. Answers typed during a
  sitting are drafted by attempt id, so reloading a timed sitting does not lose
  them.
- [x] **B8** Opportunities list/detail with "why you qualify or what's missing".
- [x] **B9** Work: assignments, idempotent submission, rework, messages.
- [x] **B10** Earnings screen with per-line explanations.
- [x] **B11** Settings: languages, availability, notifications, data export,
  in-app account deletion.
- [x] **B12** Performance budgets: route-level splitting, skeletons, and
  `tools/check_web_budget.mjs` enforcing 150 KB JS / 20 KB CSS in CI
  (last measurement **58.6 KB JS + 1.4 KB CSS** after B13/B14 landed). Store
  assets are D4.
- [x] **B13** **Talent profile and shares (Phase 7 UI).** Typed contracts
  (`TalentProfileOut`, `Share*Out`) and screens on **web and mobile**: the
  evidence-only profile, scoped/expiring share creation with the token shown once,
  and revoke. The public `/share/:token` page renders the same shape; the mobile
  app opens both `/talent` and a shared link. Tests cover the API; the deep-link
  parser covers the new route.
- [x] **B14** **Academia connected screens (Phase 8 UI).** Typed contracts
  (`Material*Out`, `Ask*Out`, `Cbt*Out`) and screens on **web and mobile**:
  materials list/search/reader, Ask Nelavista (course-aware, citations, honest
  decline) and CBT practice/results. Web routes are `/academia/materials[/:id]`,
  `/academia/ask` and `/academia/cbt`; the dashboard links to all three. Mobile
  mirrors them through deep links and Home buttons.

## C. Admin ops (`apps/admin`)

- [x] **C1** Login, role gating (students refused), audit trail.
- [x] **C2** Import runs: upload the V1 export, dry-run, apply, reconciliation.
- [x] **C3** User lookup and support view.
- [x] **C4** Opportunities, requirements, candidate list with explanations, cohorts,
  invites, replacements.
- [x] **C5** Review queue, quality record, consequences, override with a reason.
- [x] **C6** Money: funding, financials, payout batches, second approver, ledger
  explorer, CSV exports, reconciliation.
- [x] **C7** Content: paths, lessons, steps, task templates, draft/publish.
- [x] **C8** Mandatory TOTP for staff, enforced in the shell and by the API, with
  recovery codes shown once.

## D. Mobile (`apps/mobile`) — iOS and Android

- [x] **D1** Shell: navigation, SecureStore tokens, SQLite offline queue with an
  idempotent retry and backoff, deep/universal links, push registration, EAS
  profiles. Covered by `mobile-core.test.ts`.
- [x] **D2** Journey screens in lockstep with B1–B14 (auth, home, learning,
  proof, opportunities, work, earnings, notifications, settings, materials, Ask,
  CBT and the talent profile). The deep-link parser has a test for each new route.
- [x] **D3** Minimum-version and force-update: server `426` + blocking screen,
  store link, comparison helpers and `versions.json` policy.
- [~] **D4** Store readiness (`docs/store/mobile-store-readiness.md`): generated
  icon/adaptive/splash **and a 1024×500 feature graphic**
  (`tools/gen-mobile-assets.mjs`, wired into `app.config.js`), listing copy,
  data-safety table, review notes, test-account plan, in-app deletion, the
  16+/guardian-consent policy, a screenshot/feature-graphic capture checklist and a
  pre-submission checklist.
  **Owed (external):** real-brand assets and the store screenshots captured from a
  signed release build on a device (mock-ups are rejected). That is the only part
  of D4 this repository cannot produce.
- [x] **D5** Release pipeline: `.github/workflows/mobile-release.yml` builds only
  from `v*.*.*` tags, requires the `production-mobile` approval, fails when the tag
  and `expo.version` disagree, submits to TestFlight/Play, and documents staged
  rollout and rollback (`docs/runbooks/mobile-release.md`).
  **Owed:** a device smoke run (Maestro) on the first dev build.
- [x] **D6** Mobile 1.0 feature-complete (2026-12-15): see §L.

## E. Docs

- [x] **E1** ADR-0011 records the rounding and largest-remainder rules.
- [x] **E2** ADR-0012 records that mobile ships in lockstep with web.
- [x] **E3** `docs/build/phase-1-10-plan.md`: per-phase scope, delivered state,
  evidence, owed items, the build-prompt ↔ milestone mapping and every flagged
  difference. Phase 0 keeps its own gap analysis in `phase-0-plan.md`.
- [x] **E4** `docs/architecture/06-roadmap.md` has a delivery-status table and the
  stale milestone references in the API/admin/mobile READMEs and the academia
  model are fixed.
- [x] **E5** Runbooks: local setup, deploy dev/prod, mobile local setup, mobile
  release, **load test**, restore, rollback, secrets rotation, domain switch.

## F. Server follow-ups found while building

- [x] **F1** Two-factor for staff (schema, TOTP service, routes, admin UI, recovery
  codes, login challenge). Covered by `test_two_factor_and_delivery.py`.
- [x] **F2** Real Postgres execution of the migration suite in CI: the
  `migrations-postgres` job starts a `postgres:16` service and
  `test_migrations_execute_on_postgres` applies, reverses and re-applies the real
  DDL (skips locally when `POSTGRES_TEST_URL` is unset).
- [x] **F3** Daily reconciliation on the worker: `worker/scheduler.py` enqueues
  `reconcile:{YYYY-MM-DD}` with a date key, and the worker loop calls it every
  tick, so one day produces one run.
  **Owed:** watch the first run in an environment.
- [x] **F4** Push delivery wired: `push_devices` (unique token, reassigns on
  re-login), `POST/DELETE /me/push-devices`, a `send_push` job and the
  `PUSH_ENDPOINT` doc. In-app rows always exist; push is best-effort.
- [x] **F5** Rate limiting on money reads/writes and on the review/quality routes
  (auth routes were already covered); the store is in-process until Redis is wired.
- [x] **F6** Read-path load test: `tools/load_read_paths.py` measures the eleven
  journey GETs, reports p50/p95/p99 and row counts, fails over the 300 ms p95
  budget, and warns when the dataset is too small to trust
  (`docs/runbooks/load-test.md`, `make load-test`).
  Verified offline: percentile maths, the pass/fail report exits (0/1) and the
  unreachable-API exit (2).
  **Owed:** an actual DEV run with representative volumes — the tool is proven,
  the measurement is not.
- [x] **F7** Content: the AI Data Annotation curriculum in
  `apps/api/app/seed/curriculum.py` — one skill, five lessons, a published learning
  path, five task templates with practice samples and expected answers, an
  assessment with five gold tasks, and a practical task with a 100-point rubric.
  The local seed also creates an AID301 course with topics, searchable material
  chunks and eight CBT questions so the Academia/Ask screens have real content.
  `tests/test_curriculum_seed.py` proves every gold task validates and that a
  re-run changes nothing.
- [x] **F8** `POST /auth/email/verify/resend` with a per-account limit and a
  "send the link again" action on the home banner.
- [x] **F9** The verification email now links to the web screen, and
  `/auth/verify` exists to consume it (signed out is fine).

## G. Open questions for you

- [x] **G1** Currency: **NGN** for billing and payouts by default, editable by an
  admin; allowed set NGN/USD/GBP/EUR/GHS/KES/ZAR. Seeded in local and enforced by
  `platform_settings`.
- [x] **G2** Payouts: second approver at **≥ NGN 50,000.00**, optional
  always-require, verified email required by default, deleted/under-age recipients
  blocked. Enforced in `services/money/payouts.py`, not just the admin form.
- [x] **G3** Age and consent: minimum **16**, guardian consent below **18**,
  contributor terms **2026-10-01** (Nelavista Contributor Licence 1.0), recorded
  per student and checked before work/payout.
- [x] **G4** Curriculum: owned and authored in house by Nelavista; five task types,
  all backed by the existing validators. Delivered as F7.
- [x] **G5** Ownership: CODEOWNERS is `@hiipraise`. The target launch date is a
  business input and remains outside the build; the release pipeline is D5.

All five are dynamic admin controls, not constants: `/v1/platform/settings`
(super-admin only) validates, audits and applies them, and `/v1/platform/config`
publishes the parts a signed-out visitor needs. Admin UI: **Platform** in
`apps/admin`. Tests: `tests/test_platform_policy.py`.

## H. Local hygiene

- [x] **H1** `apps/api/.venv` is gitignored.
- [x] **H2** `apps/api/.venv` is **kept** as the documented local interpreter and
  stays gitignored; `uv sync`/`uv run` remain the source of truth and CI uses its
  own environment. Documented in `docs/runbooks/local-setup.md`.
- [x] **H3** `packages/api-client/src/generated/schema.d.ts` is committed and the
  freshness gate passes locally.

## I. V1 delta after the V2 build (2026-11-04, ported 2026-11-08)

V1 `main` moved while V2 was being closed out. These items were **new V1 scope**,
not regressions in the V2 code that already existed. They are ported; the
mapping is in `docs/v2-ui/PARITY.md` §1.2 and `docs/v2-ui/AUDIT.md` §6. Only
career-track progress is still open, and it is a product decision.

- [x] **I1 — ALL curriculum decision and port.** V1 added 9 African Languages Lab
  categories, 94 skills (including `african-language-data-beginner`), 10
  multi-skill tracks, lessons, practice tasks, assessments and projects.
  V2 seeds the 9 categories, 94 skills, lessons, practice tasks, assessments and
  10 ordered tracks through `app.seed.all_language`, and the `/skills/african-languages`
  hub plus `/skills/career-tracks` read them. V1's project templates remain
  future content work, not a screen gap.
- [x] **I2 — V2 schema for language data.** V2 now has the ALL programme,
  skill language/tags and career-track tables, `user_languages.dialect` plus the
  five self-reported capability flags, and persisted `practice_attempts.score` /
  `result` (migration `20261108_1200`). Verified capabilities are still derived
  at read time, never stored. Remaining V1 task metadata can be added when a
  concrete screen needs it.
- [x] **I3 — Structured scoring and assessment gate.** Deterministic scoring is
  ported in `app/services/skills/language_tasks.py`: transcription word/character
  accuracy and WER, translation chrF plus key terms, labeling field accuracy and
  repeat consistency, and recording technical requirements. Practice returns and
  stores the 0-100 score; assessments grade each ALL task against its own spec and
  award its points at the configured pass score (70 by default). Expected answers
  stay server-side and are stripped from practice briefs and sitting payloads.
  Structured assessments now require one scored practice attempt for every
  published structured practice task for that skill before a sitting can start.
- [x] **I4 — Web screens.** `/skills/languages` edits the self-reported profile and
  shows verified capabilities separately; the practice screen renders all four
  structured task kinds. `/skills/african-languages` lists the tracks and skills
  with server-side search/language/level filters, `/skills` filters by search,
  programme, language and level, and the API filters on the same fields so web
  and mobile cannot disagree. The transcript has a "By skill" table with the
  latest evidence row, and Talent shows per-skill evidence plus languages and
  academic context. `/impact` and the landing band are live with honest copy: no
  unverified reach numbers.
- [x] **I5 — Mobile lockstep.** `nelavista://skills/african-languages` and
  `.../skills/languages` resolve to their own screens (tested, including that a
  real skill slug still opens as a skill), Home links to both, the language
  profile edits the self-reported flags and shows the verified column, and the
  practice/assessment control builds the structured `responses` answer from the
  published spec. Recording says plainly that it needs the web app instead of
  submitting an empty answer.
- [x] **I6 — Admin and talent search.** New admin **Talent directory** screen over
  `GET /v1/talent/directory` with language, language level, academic level,
  visibility and background filters. Verification/practical-done filters stay out
  of scope while employer self-service is dropped by design.
- [x] **I7 — FUTA taxonomy and course provenance.** V2 now seeds the verified FUTA
  school/department structure and the 35 published Surveying & GeoInformatics
  course rows with `source="futa_official"`. `Course` now carries `semester`,
  `course_type`, `description` and `source`; the V1 export/import bridge preserves
  and updates those values. The remaining FUTA work is limited to sourcing and
  verifying additional department course lists before adding them.
- [x] **I8 — AI prompt hardening.** V2 Ask now escapes material and student-question
  markup inside explicit untrusted-content boundaries and sends a separate system
  instruction that forbids following embedded instructions. V2 practice remains
  deterministic and has no AI prompt path, so student answers are validated by the
  task engine rather than sent to a model. Any future AI feedback path must reuse
  the same boundary helper.

**Not carried across:** the V1 test-only SQLite speed pragmas
(`synchronous=OFF`, `journal_mode=MEMORY`) belong in V1's `tests/conftest.py`, not
in V2 application or production configuration.

**Definition of done for §I:** met. The delta is ported and tested on web,
admin, mobile and API. Career-track progress (no per-student progress is stored;
a track is an ordered suggestion) needs a recorded product decision in
`PARITY.md` before anyone claims full V1 parity. It does not block the merge.

## J. Known unused or partially wired V2 edges (2026-11-04, re-checked 2026-11-26)

These are current V2 gaps that are **not** V1-delta items. They are recorded so a
future change does not treat an unused endpoint as delivered UI, or a deferred
read as an outage. Full context is in `docs/v2-ui/AUDIT.md` §6.1.

| Edge | Current state | Decision |
|---|---|---|
| `GET /opportunities/matches` | `/opportunities/matches` renders the ranked list | Delivered |
| `GET /platform/me/eligibility` | `/eligibility` renders the verdict and each blocker's fix | Delivered |
| `GET /academia/cbt/practice-next` | Adaptive practice panel in `/academia/cbt` | Delivered |
| `POST /auth/google` | No Google sign-in button | Deferred; normal auth is complete |
| `POST /work/submissions/sync` | No web offline submission queue | Deferred; API exists for a future client |
| Browser push registration | Settings registers, lists and removes browser devices through `push-sw.js`; delivery is signed with VAPID and needs both keys configured | Delivered; a native provider endpoint (`PUSH_ENDPOINT`) is still required for mobile |
| `GET /talent/me/transcript` | Duplicate of the transcript read used by `/verification/transcript` | Leave unused; do not build a second transcript screen |
| `GET /talent/students/{user_id}` | Admin uses `GET /talent/directory`; nothing reads one student's talent profile by id | Leave unused until a support-detail drawer needs it |
| `GET /opportunities/{slug}/gaps` | Opportunity detail embeds the verdict, reasons and blocks, so nothing calls the standalone read | Leave unused; the embedded contract is authoritative |
| `GET /onboarding/sessions/{session_id}/semesters` | Onboarding reads `/onboarding/sessions/current` only | Leave unused until a semester picker exists |
| `REDIS_URL` | Read by `app/core/ratelimit.py`; when set, rate-limit counters live in Redis and are shared across workers and restarts | Set it on Render; with it unset the limiter falls back to the in-process store |
| `FLAG_EXTERNAL_OPPORTUNITIES` | *Updated 2026-12-15:* gates Discover (verified student opportunities); on by default | Keep on; web and mobile both show Discover |

Do not invent UI for these to make a checklist look complete. Close an edge by
building the product decision behind it, or leave it documented as unused.

## K. Re-audit (2026-11-26)

Method: every path in the generated client (166) was searched for a caller in
`apps/web/src`, `apps/admin/src` and `apps/mobile/src`; docs were checked against
the code; the suites in Verification were re-run.

- [x] **K1** Stale tracker state fixed: §I said "do not merge while undecided" and
  I1/I2 were `[~]` although the delta is ported; this file pointed at a §K that did
  not exist; the Verification block was from 2026-11-08.
- [x] **K2** Bulk scope corrected in H5, `AUDIT.md` and `ROUTE-MAP.md`: admin calls
  only the review-queue, payout-batch and lesson bulk endpoints.
- [x] **K3** New unused edges recorded in §J: path/task bulk, practical
  bulk-review, onboarding semesters, `REDIS_URL`, `FLAG_EXTERNAL_OPPORTUNITIES`.
- [x] **K4** Web public-route test wait budget raised from 1.5 s to 5 s after a
  reproducible slow lazy-import failure.
- [x] **K5 — Mobile lockstep drift.** *Closed 2026-12-15 (§L1).* Mobile had no caller for matches,
  eligibility, adaptive CBT, CBT history, course/topic detail, applications,
  cohort invitations, password change, consent history, the re-consent gate or
  date of birth. Signup/reset/onboarding/path link out to the web. **Decided
  2026-11-26:** web launches first; the gaps are a written exception in the
  ADR-0012 amendment and no longer block the web launch or cutover. They block
  mobile store submission only — the re-consent gate must ship first. Risk R16.
- [x] **K6** `REDIS_URL` wired into the rate limiter: Redis-backed fixed windows
  with an in-process fallback when Redis is unreachable.
- [x] **K7** `prefers-contrast: more` and `forced-colors: active` rules added to
  the shared styles; `vitest-axe` runs on the root and public-route tests
  (`AUDIT.md` §7).

## L. Mobile 1.0 and the V1 delta (2026-12-15)

- [x] **L1** Mobile covers every web API path except six web-only by design;
  `pnpm check:mobile-drift` in CI. Native sign-up, reset, verify, onboarding/Choose
  Path, re-consent gate, change password, consent history, date of birth, devices,
  newsletter, availability; academia/skills/work/opportunities detail screens.
  Screen list: `apps/mobile/README.md`; what is left: `docs/mobile/BUILD-ORDER.md`.
- [x] **L2** Mobile UI rebuilt on `docs/design/UI-PRINCIPLES.md` (tonal surfaces,
  pills, floating tab bar, one primary action per screen).
- [x] **L3** Mobile typecheck and unit tests run in `ci-js.yml` (they did not before).
- [x] **L4** Store config: `appVersionSource: remote`, `ITSAppUsesNonExemptEncryption:
  false`, Android `POST_NOTIFICATIONS`, app links on the web host, `expo-dev-client`
  and `react-native-safe-area-context` added, `EAS_PROJECT_ID` read from env.
- [x] **L5** "Mobile app coming soon" on V1 `main` (0446e62) and V2 `develop` (5721ce3).
- [x] **L6** Web fix: practical task page read `:slug` but the route is `:taskSlug`.
- [x] **L7** V1 delta ports (Discover, Gigs, Talent requests, campus maps) merged into
  `develop` (PR #43); migrations chained `20261215_1000`→`1300`; client regenerated;
  mobile `contracts.ts` re-exports the generated types. Record:
  `docs/v2-ui/V1-DELTA-AUDIT.md`.
- [ ] **L8** Owed (external): `eas init`, Apple/Play accounts, signing, APNs/FCM,
  `.well-known` association files, store screenshots. Order: `docs/mobile/BUILD-ORDER.md`.

## M. Full audit of `main` and `develop` (2026-12-17)

Read-only audit of both branches. Release order: the **mobile app launches first**
on the V2 API while `nelavista.com` is still V1; the V2 website replaces V1 later.
Manual and account steps are not here: see `docs/mobile/BUILD-ORDER.md` and
`docs/runbooks/v2-launch-checklist.md`.

### Coding that blocks the mobile store launch

- [x] **M1 — App links to pages V1 does not have.** *Done 2026-12-17, V1 PR #47:* adds
  `/legal/privacy`, `/legal/terms`, `/legal/contributor-terms`, `/faq` and `/contact`
  with the V2 texts and version the app records (`2026-10-01`); V1's own policy pages
  are unchanged. Keep both copies in step until the switch. Original finding: The app opens
  `nelavista.com/legal/privacy`, `/legal/terms`, `/legal/contributor-terms`, `/faq`
  and `/contact` (`apps/mobile/src/screens/Me.tsx`, `Auth.tsx`; host from
  `app.config.js` `extra.webBaseUrl`). At launch that host is V1, which serves only
  `/about`, `/privacy-policy` and `/terms-of-service`
  (`app/routes/static_pages_routes.py` on `main`). The store listing uses the same
  URLs. Fix on V1 `main`: redirect `/legal/privacy` and `/legal/terms` to the V1
  pages and add simple pages for the rest. Size S.
- [ ] **M2 — App-link files: moved to the website switch (decided 2026-12-17).** Do
  **not** serve them from V1: the app and V1 share path names (`/auth`, `/onboarding`,
  `/opportunities`, `/settings`, `/skills`, `/talent`, `/notifications`), so phones
  with the app would open V1's own sign-in and email links in the app. Without the
  files, links open in the browser; push taps and in-app links still work, and the
  stores do not require them. Serve them from the V2 website at the switch. Original
  finding: Neither branch serves
  `/.well-known/apple-app-site-association` or `/.well-known/assetlinks.json`; at
  launch they must come from V1 (`main`). Needs the Apple Team ID and the Play
  signing SHA-256; read them from settings. Size S.
- [x] **M3 — Android push config.** *Done 2026-12-17:* `app.config.js` reads
  `GOOGLE_SERVICES_JSON` (an EAS file variable); steps in `docs/mobile/BUILD-ORDER.md`.
  Original finding: `app.config.js` has no
  `android.googleServicesFile`, so a Play build gets no push token. Size S.
- [x] **M4 — Push sending.** *Done 2026-12-17:* Expo push API in batches of 100,
  optional `EXPO_ACCESS_TOKEN`, phones only, `DeviceNotRegistered` revoked from
  tickets and from a `check_push_receipts` job 15 minutes later; 3 tests.
  Original finding: `apps/api/app/worker/tasks.py` posts one plain request per
  device only when `PUSH_ENDPOINT` is set (empty by default); no Expo access token,
  no ticket or receipt handling, so dead tokens are never removed. Use the Expo push
  API with batching and receipts, and add the settings to the launch checklist.
  Size S–M.
- [x] **M5 — Tester builds point at a host that will not exist.** *Done 2026-12-17:*
  every build uses `https://api.nelavista.com` (one V2 server) and opens legal pages
  on `nelavista.com`; the `api` DNS record is now an app-launch step. Original finding: `apps/mobile/eas.json`
  development and preview profiles use `https://api-dev.nelavista.com`; the launch
  checklist creates no `api-dev`. Point them at the V2 Render API URL. Size S.
- [x] **M6 — Push permission timing.** *No change needed (checked 2026-12-17):* the
  prompt runs only in the signed-in shell, after sign-in, the consent gate and
  onboarding (`apps/mobile/App.tsx`), not on first open.

### Coding owed before the V2 website replaces V1

- [x] **M7 — Port V1 PR #44, funding on Discover.** *Done 2026-12-23 (branch
  `feat/discover-funding`):* migration `20261223_1000` adds funding type, amounts,
  currency and note, `deadline_time` and `keep_when_closed`; `catalog.funding_for`
  derives the class (no equity and no repayment / takes equity / must be repaid)
  and formats the amount on the server, so web and mobile read the same words;
  `?funding=any|non_dilutive|dilutive|debt` filters the feed; closing soon starts
  at 14 days and the closing time closes a listing on its deadline day; a closed
  listing marked "Keep as a closed record" may be published into Closed
  programmes; `find_duplicate` warns ops (create/edit) and makes the seed skip a
  likely duplicate; the seed gains `--new-only` and V1's 16 reviewed listings (8
  new, Hult Prize with its funding); the M8 importer now imports the funding
  fields. Admin form, web and mobile cards, detail pages and filters updated.
  Tests: `test_discover_funding.py`, web and admin Discover tests. Not ported
  (V2 Discover never had them): V1's featured section, "not open" search matches
  and `application_mode`/embed fields. Original finding (`472c895` on `main`): funding
  type, amount range, currency and note; equity/repayment labels and a funding
  filter; `deadline_time` with closing-soon at 14 days; `keep_when_closed`
  reference records; duplicate detection; the 8 new verified listings. One
  migration plus model, schemas, service, API, admin form, web and mobile cards,
  seed and tests. Size M–L. Row added to `docs/v2-ui/V1-DELTA-AUDIT.md`.
- [x] **M8 — Export V1's newer data.** *Done 2026-12-23 (branch
  `feat/export-v1-newer-data`):* `tools/export_v1.py` now also exports Discover
  listings, students' Discover saves and "I applied" records, gig providers, gigs
  with their saves and applications, talent requests and campus maps;
  `app/services/imports/v1_newer.py` imports them in the same run. Listings, gigs
  and talent requests follow V1 edits (newest wins); providers and map points are
  only created; saves and applications are never removed. V1's funding fields
  (PR #44) are imported since M7. V1 campus photos and gig raw
  payloads are not carried. Tests: `test_export_v1_newer.py`,
  `test_imports_newer.py`. Original finding: `tools/export_v1.py` (last changed
  2026-11-08) does not export student opportunities with their saved and applied
  state, gigs, talent requests or campus map locations, and the V2 importer does not
  accept them. Without this they are lost at the switch. Size M.
- [ ] **M9 — Still open from earlier audits:** career-track progress (product decision
  first), newsletter controls in web Settings, web offline submit queue,
  visual-regression tests, Maestro device smoke run (`docs/v2-ui/AUDIT.md` §4, §8).
- [ ] **M10 — V2 web FAQ** (`apps/web/src/routes/Faq.tsx`) still says the mobile app is
  "a later release, not part of this launch". Update it when the app is live (the V1
  copy says it is coming to the stores).

### Housekeeping found by the audit

- V1's Discover route tests expired on 2026-12-16 (fixed test date plus a 30-day
  deadline), failing every V1 pull request; fixed in PR #47 so stored test rows use
  the real date. V2's tests were not affected (PR #46 passed the full API suite).

- `main` holds V1's live `Dockerfile` (Railway), which `develop` lacks: keep it when
  `develop` is merged into `main` at the V2 switch.
- Docs that exist only on `main` (`docs/opportunities_research_*.md`,
  `docs/partnerships.md`, `docs/drive_import/futa_official_structure.md`) are V1
  records; V2 docs link to them on `main`.
- `v2_build_plan.txt` on `main` is an old kickoff prompt nothing uses: removal in
  PR #45. The local working note `V2-PORT-ORDER.md` was deleted (its content is in
  `docs/v2-ui/V1-DELTA-AUDIT.md`).

