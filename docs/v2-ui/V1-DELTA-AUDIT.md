# V1 delta audit: what V1 shipped after the parity freeze, and its V2 port

V2 parity (`docs/v2-ui/PARITY.md`) inventoried V1 as of **2026-11-08**. V1 kept
shipping on `main` after that. This document lists that delta, its V2 state, and the
port plan. First written 2026-11-26 as a working note (`V2-PORT-ORDER.md`); moved
into the docs and updated 2026-12-15 and 2026-12-17. File paths in the step
sections below are **V1 files on `main`** (some, like `docs/partnerships.md`, exist
only there).

## Status (2026-12-17)

| Step | V1 commits | V2 state |
|---|---|---|
| 1 Discover | 42fad99, bcad05b, 12525d4, af6084f | Merged to `develop` (PR #43), migration `20261215_1000` |
| 2 Gigs | 312b01f, 6db5e78, b6e66e0, af6084f | Merged to `develop` (PR #43), migration `20261215_1100` |
| 3 Talent requests | b2aca28, c4b992a, 6a164ab | Merged to `develop` (PR #43), migration `20261215_1200` |
| 4 Campus maps | fb072d5, edf795b, dd9553c | Merged to `develop` (PR #43), migration `20261215_1300` |
| 5 Footer share intents | 61560cf | Already in V2 |
| 5 Landing Entrepreneurship → Discover | af6084f | With step 1 |
| 5 V1 template fixes | f667392, 15b2230 | V1-only markup; nothing to port |
| 6 Mobile re-consent gate | (V2 gap) | Done: `apps/mobile/src/screens/ConsentGate.tsx` |
| 7.1–7.2 Mobile screens, Discover/Gigs on mobile | (V2 gap) | Done: mobile 1.0, `docs/mobile/BUILD-ORDER.md` |
| 7.3 CI drift check | (V2 gap) | Done: `pnpm check:mobile-drift` |
| 7.4 Newsletter double opt-in | (V2 gap) | Done on `develop` (ac899fe) |
| Mobile app coming soon | 0446e62 (V1) | Done on `develop` (5721ce3) |
| **Discover funding (V1 PR #44)** | 472c895, merged 4a675af (2026-12-15) | **Not ported.** Funding type/amount/currency/note, equity and repayment labels, funding filter, `deadline_time` and 14-day closing soon, `keep_when_closed`, duplicate detection, 8 new listings; V1 migration `b91f4d7c2e65`. Owed before the V2 website switch: `docs/build/REMAINING_WORK.md` M7 |
| V1 data export of these features | (V2 gap) | Done 2026-12-23: `tools/export_v1.py` exports Discover (with saves and applications), Gigs (providers, gigs, saves, applications), talent requests and campus maps; `app/services/imports/v1_newer.py` imports them. M8 |
| Not ported | a202e63 skill redesign (V1 styling), 85151d4 gitleaks, 8577aea Railway Dockerfile | V2 has its own design, CI and infra |

The four ports were merged into `develop` on 2026-12-15 with their migrations
chained linearly (`20261126_1400` → 1000 → 1100 → 1200 → 1300); `alembic heads`
shows one head, and CI ran them against Postgres.

## How a port is built

- V1 = Flask app at repo root (`app/`, `migrations/`, `tests/`), latest on `origin/main`;
  read it with `git show origin/main:<path>`.
- Pattern for a full V2 feature: commits `87d850a` and `5a4f141` (model → migration →
  service → `app/api/v1/domains/<x>/routes.py` + `schemas.py` → `router.py` → tests →
  admin route + nav → web route + nav → `pnpm generate:api-client`).
- Tests: `cd apps/api && python -m pytest -q <files>`, `pnpm typecheck`, web/admin
  `vitest`, `ruff check app tests`.

## Step 1 — Discover: verified student opportunities (V1 `42fad99`, `bcad05b`, `12525d4`)

V1 files: `app/services/student_opportunity_service.py`,
`app/routes/opportunities_discover_routes.py`, `app/templates/opportunities_discover*.html`,
`app/templates/admin_student_opportunit*.html`,
`migrations/versions/e4c9a7b21d50_add_student_opportunities.py`,
`seed_data/opportunities/opportunities.json`, `scripts/seed/seed_student_opportunities.py`,
`tests/test_student_opportunities.py`, `docs/opportunities_research_2026-11-16.md`.

Build in V2:
- Model `StudentOpportunity` (+ saved table), separate from managed `Opportunity` in
  `app/models/matching.py`. Migration `20261215_1000_student_opportunities.py`,
  `down_revision = "20261126_1400"`.
- Student API: list with filters (category, deadline, verified), detail, save/unsave,
  "mine", archive of closed ones, apply = link out (http/https only).
- Ops API (permission-gated, audited): create/edit/verify/publish/archive.
- Idempotent seed from V1 `opportunities.json` into `apps/api/app/seed/`.
- Web: Discover screens in the Opportunities space, **first** in that space's nav.
- Admin: Discover management screen + nav entry.
- This is what `FLAG_EXTERNAL_OPPORTUNITIES` (`app/core/flags.py`, audit N5) was
  reserved for — either put Discover behind it or delete the placeholder flag.
- Tests: port V1's test file to `apps/api/tests/test_student_opportunities.py`; one web test.

## Step 2 — Gigs: external + manual paid gigs (V1 `312b01f`, `6db5e78`, `12525d4`, `af6084f`, `b6e66e0`)

V1 files: `app/services/gigs/{__init__,adapters,core,sync}.py`,
`app/routes/opportunities_gigs_routes.py`, `app/templates/opportunities_gig*.html`,
`app/templates/admin_gig*.html`, `migrations/versions/a7d2f9c41e83_add_gigs.py`,
`tests/test_gigs.py`, `docs/partnerships.md`. Port the **final** state (6db5e78 removed
the "Nelavista gigs" section from the hub).

Build in V2:
- Models `Gig`, `GigProvider` (+ saved/apply-out tracking). Migration
  `20261215_1100_gigs.py`, `down_revision = "20261215_1000"`.
- Provider adapters + sync as a worker job in `apps/api/app/worker`, behind setting
  `GIG_SYNC_ENABLED` (default off; add to the API env example). Mock adapters in tests —
  no network. Sanitise provider text; only http/https links.
- Seed NaijaLancers as a manual partner provider (af6084f).
- Student API + web Gigs hub and detail in the Opportunities space, **after** Discover.
- Ops API + admin screens for gigs and providers, with a "sync now" action.
- Copy: the provider pays, not Nelavista. Keep it clearly separate from managed Work.
  (PARITY §7 "gig marketplace dropped" was about a payment marketplace — this isn't one.)
- Tests: port `tests/test_gigs.py`.

## Step 3 — Talent requests: employer intake emailed to the team (V1 `b2aca28`, `c4b992a`, `6a164ab`)

V1 files: `app/routes/talent_routes.py`, `app/services/talent_network.py`,
`app/services/talent_notify.py`, `app/templates/talent/*.html`,
`app/templates/admin_talent_requests.html`, `TalentRequest` in `app/models.py`,
`migrations/versions/c5e8b2f17a40_add_talent_requests.py`, `tests/test_talent.py`.

Build in V2:
- Model `TalentRequest`. Migration `20261215_1200_talent_requests.py`,
  `down_revision = "20261215_1100"`.
- Public unauthenticated `POST` (rate-limited, length limits, honeypot) + public web pages
  at a new path such as `/hire` (home, request form, "request received"); add to public
  nav/footer. Do **not** clash with the student `Talent.tsx` route or admin TalentDirectory.
- Email each new request using V2's existing mail/worker path; recipient setting
  `TALENT_REQUEST_NOTIFY_EMAIL`, default `hello@nelavista.com` (env example).
- Ops queue in admin: list, detail, status (new → contacted → qualified → closed), notes,
  audit log.
- **Do not port** V1's public student profiles — V2 uses scoped, expiring share links
  (privacy decision). Show aggregate capability info instead.
- Tests: port `tests/test_talent.py`; public-route + axe web test.

## Step 4 — Multi-university campus map (V1 `fb072d5`, `edf795b`, `dd9553c`)

V1 files: `app/services/campus_maps.py`, `app/routes/campus_map_routes.py`,
`app/static/js/campus-map.js`, `app/static/css/campus.css`, `app/templates/campus_map/*`,
`app/templates/admin_campus_map.html`, `data/campus_maps/university-of-abuja.json`,
`scripts/seed/seed_campus_map.py`, `tests/test_campus_map.py`. Port the **final** state:
University of Abuja uses the live OpenStreetMap map, not the scanned plan.

Build in V2:
- Extend the existing campus model in `app/models/ops.py` (university link, lat/lng,
  category) + per-university map config (centre, zoom, bounds). Migration
  `20261215_1300_campus_maps.py`, `down_revision = "20261215_1200"`. Keep
  `GET/POST /ops/campus` backward-compatible.
- Student API: universities with maps; one university's map + locations (category filter).
- Web: choose a university → its map (default to the student's own university). Use
  `leaflet`, lazy-loaded so the 150 KB first-load budget holds (`pnpm check:web-budget`).
  Credit OpenStreetMap.
- Admin Campus screen: university selector + map config.
- Seed the V1 map data. Tests: port `tests/test_campus_map.py`.

## Step 5 — Small V1 fixes

- **Footer share links** (`61560cf`): replace placeholder social profile links in the V2
  public footer with share intents (Facebook sharer, `wa.me/?text=`, `t.me/share/url`),
  text "Nelavista: learn it, prove it, get paid for it." Drop TikTok.
- **Landing Entrepreneurship card → Discover** filtered by `category=entrepreneurship`
  (`af6084f`, needs Step 1).
- `f667392`, `15b2230` (install banner, sidebar close) are V1-template fixes — check the
  V2 shell for the same bug; likely nothing to do.

## Step 6 — New V2 update: mobile re-consent gate (audit N1, top compliance gap)

- Mobile (`apps/mobile`) never calls `POST /auth/consent`, so mobile-only students are
  never asked to accept a new policy version.
- Mirror the web `ConsentGate` (grep `apps/web/src` for `ConsentGate`): after sign-in /
  session restore, if consent is outdated show a full-screen gate (policy versions, links
  to terms/privacy, Accept → `POST /auth/consent`, Sign out, error + retry, accessible).
- Add the date-of-birth field on mobile if consent/onboarding needs it.
- Mobile tests + `pnpm --filter mobile typecheck`.

## Step 7 — Next V2 updates (after the above, in order)

1. Mobile screens for eligibility, matches, applications, CBT history + adaptive practice,
   password change (audit N1, `praise-to-know.md` §7b #3).
2. Mobile Discover + Gigs lists (once Steps 1–2 ship on web).
3. CI drift check: fail when an API path has a web caller but no mobile caller unless
   allow-listed (§7b #4).
4. Newsletter double opt-in + Settings subscribe/leave toggle (Stage A #6).

## Step 8 — Final checks

- `cd apps/api && alembic heads` → one head (`20261215_1300`); run the migration on Postgres.
- `pnpm generate:api-client`, `pnpm typecheck`, `pnpm lint`, web/admin/mobile tests,
  full API suite, `pnpm build && pnpm check:web-budget`.

## Step 9 — Update the docs

- `docs/v2-ui/PARITY.md`: new §1.3 "V1 additions after 2026-11-08" table (Discover, Gigs,
  Talent requests, campus maps, footer share, TEF link) with V2 state + verdict; update §4.4
  and §4.5 rows, §7 (gig marketplace row: note the external Gigs listing; full campus map
  row: now built), status line.
- `docs/v2-ui/AUDIT.md`: N1 (mobile re-consent fixed), N5 (flag now used or removed), new
  endpoints in the unused-edges list, verification run date.
- `docs/v2-ui/ROUTE-MAP.md`: new web routes (Discover, Gigs, `/hire`, campus map) and admin
  screens.
- `docs/build/REMAINING_WORK.md`: new section for this delta, tick items; fix the duplicate
  "H" heading.
- `docs/architecture/07-risk-register.md`: R16 (mobile drift) update; add a risk for
  third-party gig data quality.
- `docs/runbooks/v2-launch-checklist.md`: set `GIG_SYNC_ENABLED`,
  `TALENT_REQUEST_NOTIFY_EMAIL`; smoke-test Discover, Gigs, `/hire`, campus map.
- Copy V1's `docs/partnerships.md` to V2 docs (TEF/NaijaLancers workflow) and link it from
  `docs/README.md`.
