# V1 → V2 parity

| Field | Value |
|---|---|
| Status | **Implemented 2026-11-01; V1 delta audited 2026-11-04; V1 delta ported 2026-11-08; admin operations and comms closed 2026-11-19; live impact metrics and instrumentation 2026-11-23; re-audited 2026-11-26.** The original parity scope is wired and the V1 additions (ALL content, language profile, structured scored tasks and gate, hub and catalogue filters, evidence rows, talent directory filters, Impact, FUTA, prompt hardening, mobile lockstep) are in place. |
| Date | 2026-10-27; post-build, palette correction and API closure 2026-11-01; V1 delta 2026-11-04; V1 delta port 2026-11-08; admin bulk actions, aggregate overview, application lifecycle, announcements and newsletter 2026-11-19; live Impact metrics, admin Public site and PostHog instrumentation 2026-11-23; audit refresh 2026-11-26 |
| Method | V2 code and API contracts are the source of truth. V1 is read-only reference. |
| Legend | **Stronger** = V2 does more or does it better. **Parity** = capability exists in both. **Gap** = V2 needs work to match. **Dropped** = V2 intentionally removes it; a reason is required. **New** = not in V1. **Decide** = product decision needed. |
| Companion documents | `docs/v2-ui/AUDIT.md`, `docs/v2-ui/ROUTE-MAP.md`, `docs/v2-ui/DESIGN-DIRECTION.md`, `docs/v2-ui/IMAGE-PROMPTS.md` |

> The rule: every V1 screen, flow, capability and piece of information must exist
> in V2, be replaced by something stronger, or be explicitly dropped with a
> reason. “It is not in the PRD” is not enough on its own; say what the student
> gains instead.

> **Read this first.** The tables below preserve the Gate 1 decision record and
> mark post-build status where it has changed. Where a row still describes the
> pre-build state, §1.1 and the post-build verdicts are authoritative.

---

## 1. Summary

| Area | V2 state (post-build) | Verdict |
|---|---|---|
| Public marketing | Separate routed pages: Landing, Features, How it works, About, Impact, Contact, FAQ, 404, Offline; per-page metadata and sitemap | **Parity/stronger** for the original set; the Impact page publishes live database aggregates that ops can withdraw, and the founder biography is no longer public |
| Auth | Login, signup, verify, reset; shared auth layout; legal links; signup records terms and privacy at the current version | **Parity**; `ConsentGate` handles re-consent after a version change |
| Student journey | Home, Academia, Materials, Ask, CBT, Skills, African Languages Lab, Language profile, My learning, Lesson, Practice, Verification, Assessment, Attempt review, Practical task, Transcript, Opportunities, Applications, Work, Earnings, Talent, Campus, Notifications, Settings, Onboarding | **Parity/stronger** for the whole set, hub and language profile included |
| Skills | Verification/evidence journey, practice, the language profile and the ALL hub with server-side filters | **Stronger** in verification/evidence; the ALL catalogue is seeded and filtered by the API, structured tasks score deterministically and `/skills/languages` separates claims from proof |
| Academia | Dashboard, materials, Ask, CBT, course and topic detail, CBT history | **Parity/stronger**; uploads/analysis deferred |
| Opportunities/work/money | Managed model, eligibility blockers, applications, invitations, ledger, payout batches | **Stronger** than V1's status-only marketplace |
| Talent/transcript | Evidence-only, scoped revocable shares, consent history, per-skill evidence, academic context and languages | **Stronger** privacy and a complete evidence trail on both the transcript and the talent view |
| Employer | No self-service | **Dropped by design** at launch; managed work instead. The permission-gated `/v1/talent/directory` contract (language, language level, academic level, visibility status, background) is now used by the admin **Talent directory** screen; no employer self-service is planned |
| Admin | Overview, Waitlist, Campus, Audit, Imports, Users, Opportunities, Projects, Review, Money, Content, Public site, Announcements (with newsletter subscribers), Platform, Security, 404 | **Stronger** in audit/money/quality; bulk actions, the aggregate overview, the application lifecycle, comms administration and the impact publish control are built |
| Utility | Real 404, error boundary, offline screen, route focus/title | **Parity/stronger** |
| Theme | Light/dark with Nelavista blue and white | **Parity**; both surfaces implemented, manual visual pass recommended |
| Public legal/contact | Privacy, terms and contributor terms in final product copy; real support email | **Parity**; legal copy is not a draft |

**Bottom line:** V2 covers the original V1 journey and exceeds it in verification,
managed work, money controls and admin audit. Of the V1 additions landed between
2026-10-30 and 2026-11-04, the ALL catalogue, the language profile, structured
deterministic scoring, the Impact page + landing band and the FUTA taxonomy are now
in V2. The dedicated hub/catalogue filters, the per-skill scored-practice
prerequisite, the transcript/talent evidence rows, the talent directory filters
and the mobile lockstep are ported too (§1.2, `docs/build/REMAINING_WORK.md` §I).
What remains is real business content, approved pricing, social profile URLs,
team/campus photography and the manual launch checks. The impact figures are
live from the product database and can be withdrawn from the admin Public site
screen.

### 1.1 What is still limited

- **Closed API work:** in-place signed-in password change; full course/topic
  detail; CBT history with answer review; student cohort-invite list; admin campus
  read. All are implemented and used by the UI.
- **Content:** real social profile URLs, testimonials, team/campus photography,
  employer positioning, and the material upload/analysis replacement copy. Proof
  metrics now come from live database aggregates, not from marketing copy. Pricing
  is published as commercial positions, not invented amounts.
- **Verification:** admin 2FA enrolment recovery-code handoff is fixed and the
  whole first-login sequence is now covered in the API and admin tests; one manual
  browser pass and the V2 domain switch remain. The local seed lock was traced to
  duplicate API/worker processes, not seed logic.
- **Images:** the editorial set is integrated with WebP derivatives; real
  photography is still pending.
- **Brand video:** the MP4 now runs full-width before the public footer with a
  reduced-motion still fallback.
- **V1 delta (2026-11-04):** ported on 2026-11-08 (§1.2). The only parts still
  owed are external: real assets and the device/store checks, not application
  scope.

### 1.2 V1 additions after the parity review (2026-11-04)

The V1 `main` branch received new work after the 2026-11-01 parity close. The
source of truth for the delta is the V1 code on `main`, not this table:

| V1 addition | What V1 now has | V2 state | Verdict | Action |
|---|---|---|---|---|
| African Languages Lab (ALL) content | 9 ALL categories (`SkillCategory.program = 'all'`), 94 published skills (including the `african-language-data-beginner` entry path), 10 multi-skill career tracks, lessons, practice tasks and assessments | V2 seeds the catalogue, tracks and learning content, exposes the tracks through `/skills/career-tracks` and the hub, and keeps the seed idempotent | **Parity** | Track progress and V1's project-template detail remain future content work |
| Language profile | `/skills/languages`: self-reported languages, dialect, proficiency, `can_speak/read/write/transcribe/translate`; `user.language_background`; verified capabilities derived from verified language-specific skills | V2 `user_languages` carries dialect + the five self-reported flags; `/skills/languages` edits them and shows capabilities derived from verified language-specific skills as a separate, read-only column. No `language_background` free-text field. | **Parity** | Keep the derivation at read time so a profile edit can never verify anything. A free-text background field can be added if the talent read needs it. |
| Structured scored tasks | `Challenge.task_spec_json` for transcription, translation, labeling and recording; deterministic scoring (WER, chrF, label accuracy, recording requirements, repeat consistency); `ChallengeSubmission.score`/`result_json` | V2 task specs live in `TaskTemplate.input_schema` / `config.task_spec`; `app/services/skills/language_tasks.py` scores WER, chrF, label accuracy, repeat consistency and recording requirements; practice stores `score`/`result`; assessments score each gold task against its own spec and award points at the configured pass score (70 by default). Expected answers stay server-side and are stripped from practice briefs and sitting payloads; the structured assessment gate requires one scored practice attempt per published structured practice task. | **Parity** | Keep scoring deterministic and the practice gate server-side |
| Assessment gate | A skill with an assessment is verified only after every lesson is complete, every scored practice task is attempted and the assessment reaches its pass mark; assessment prerequisites are enforced server-side | Structured V2 assessments require one scored practice attempt for every published structured practice task for the skill before a sitting starts; pass/fail remains deterministic and evidence-backed | **Parity** for structured tasks | Keep the gate server-side; the per-skill prerequisite is not applied to legacy non-structured templates |
| ALL hub and catalogue filters | `/skills/african-languages` hub with language/level filters, recommended skills and track progress; catalogue filters for language, level, tag and programme | `/skills/african-languages` lists tracks and skills with search/language/level filters; `/skills` filters by search, programme, language and level locally; the API filters by `q`, `program`, `category`, `language`, `tag` and `level`, and `/skills/career-tracks` returns each track's ordered skills | **Parity** (track progress is not stored) | Keep track progress out until a product decision says a track is a learning path |
| Transcript and talent evidence | Per-skill verification records on the transcript; evidence records, academic background and languages on the Talent profile; evidence visibility still respects the `show_skill_transcript` privacy toggle | V2 transcript records scored practice and assessment evidence and now renders a "By skill" table with the latest evidence row; Talent shows per-skill evidence rows plus languages and academic context, all still scoped by the share's `academic`/`availability`/`transcript` grants | **Parity** | Keep share scopes authoritative |
| Employer talent search filters | Language, level, verification/assessment status, practical-done and academic-background filters on `/employer/discover` (employers and admins) | `/v1/talent/directory` filters by language, language level, academic level, visibility status and background, and the admin **Talent directory** screen uses it. Verification and practical-done filters stay out of scope while employer self-service is dropped | **Parity** for the approved surface | Keep employer self-service dropped; add evidence-status filters only if that decision changes |
| Impact page | Public `/impact` with reach numbers, "what we've built", CTA; landing track-record band and footer link | `/impact` publishes live aggregates from `GET /platform/impact` (accounts, published skills, universities, courses, verifications, assessments, practical tasks, approved work, open opportunities and paid earnings by currency). Ops previews them and can hide publication from admin **Public site**. Footer link present. | **Parity/stronger (verified)** | Do not copy V1's hardcoded 2,500+/500+ numbers. Review the live figures before launch. |
| FUTA official taxonomy | Verified FUTA schools/departments and 35 Surveying & GeoInformatics courses, with provenance (`Course.source = 'futa_official'`) and a cleanup script for unlisted departments | V2 now seeds the verified structure and SVG rows, adds `semester`, `course_type`, `description` and `source`, and preserves them through V1 export/import | **Partial** | Add further department course lists only after their official FUTA pages are verified; do not infer unlisted courses |
| AI grading hardening | `wrap_untrusted` escapes student-supplied `<student_content>` delimiters, so a submission cannot close the untrusted block early | V2 Ask escapes retrieved material and the student question inside `<student_content>` boundaries with a separate system instruction; V2 practice and assessment grading are deterministic and have no AI prompt path | **Parity** | Reuse the boundary helper for any future AI feedback path; do not introduce model calls into deterministic practice validation |
| Test-suite speed | Test-only SQLite pragmas (`synchronous=OFF`, `journal_mode=MEMORY`) shorten V1 suite setup | V2 has its own test fixtures; no user-facing change | **No action** | Keep the optimisation in V1; do not copy test pragmas into production configuration. |

**V1 delta verdict (2026-11-08):** the delta is ported. ALL content, the language
profile, structured scoring and the assessment gate, the hub and catalogue
filters, the evidence rows and the admin talent filters are in V2 on web, mobile
and API; Impact, FUTA and the prompt hardening were already in place. The only
open items are the external ones (real assets, store screenshots, device smoke
run) and track progress, which needs a product decision rather than code.

---

### 1.3 V1 additions after 2026-11-08

V1 shipped Discover, Gigs, Talent requests (employer intake) and multi-university
campus maps on `main` after this inventory was taken; all four are ported to
`develop` (2026-12-15). On 2026-12-15 V1 also added **funding on Discover** (PR #44),
which is **not yet ported**. Status and migrations are tracked in
**`docs/v2-ui/V1-DELTA-AUDIT.md`**. Note for §7: the
"gig marketplace" drop was a payment marketplace; the ported Gigs listing links out
to partner platforms that pay the student directly, so it is not that marketplace.

## 2. Public surface parity (post-build)

| V1 | V2 (post-build) | Verdict | Action |
|---|---|---|---|
| `/` landing with hero, pillars, skills, journey, academics, opportunities, campus, founder, CTA | `/` routed landing with a working-record argument | **Parity/stronger** | Keep separate routes; do not copy V1's long page |
| No standalone Features page; landing `/#platform` | `/features` with capability rows | **Stronger** | Keep |
| No standalone How it works; landing journey strip | `/how-it-works` with the Learn → Prove → Work → Earn chain | **Stronger** | Keep |
| `/about` one-paragraph stub | `/about` with mission, principles and honest scope | **Parity/stronger** | Add real team/campus imagery only when supplied |
| No contact page; footer mailto | `/contact` with `support@nelavista.com` and topics | **Stronger** | Add response expectation when supplied |
| No FAQ | `/faq` with eligibility, verification, payouts, privacy | **Stronger** | Keep |
| No pricing page; “free for students” only | `/pricing` with launch, scoped-quote and pilot positions; no invented amounts | **Stronger** | Replace positions with approved amounts when supplied |
| `/privacy-policy` | `/legal/privacy` final product copy for V2 data flows | **Parity** | Keep the version in sync with `/platform/config` |
| `/terms-of-service` | `/legal/terms` final product copy for V2 | **Parity** | Keep the version in sync with `/platform/config` |
| Contributor terms only in platform settings | `/legal/contributor-terms` public final copy | **Parity/stronger** | Keep quality, payment and licence terms aligned with the API |
| `/impact` track-record page (new 2026-11-01) with 2,500+ students reached, 500+ trained in AI, live university/skill counts; landing band and footer link | `/impact` with live counts from the product database and an admin publish control; the landing band derives its account count from the same data | **Parity/stronger (verified)** | Keep the figures computed from current rows; do not import V1's hardcoded numbers |
| No newsletter | Footer opt-in, neutral confirmation, token-based unsubscribe at `/newsletter/unsubscribe` and an admin subscriber list | **New (built)** | Double opt-in is still open; a submitted address is subscribed immediately |
| No public announcement banner | Audience-filtered notices above the workspace shell, dismissible per id, and on the mobile Home feed | **New (built)** | Keep the banner silent when the read fails: a notice is news, not a dependency |
| No blog | None | **Not required** | Do not add |
| Employer signup/dashboard/discover | None | **Dropped by design** | Managed work through ops; employer self-service later |
| Footer social links (placeholder `example.com`) | Facebook, WhatsApp and Telegram share intents in a wave layout; no invented profile URLs | **Parity/stronger** | Add real profile URLs only when supplied |
| Theme toggle | Light/dark on brand blue/white | **Parity** | Manual visual pass recommended |
| PWA manifest, no offline | Real PWA shell and offline route | **Stronger** | Keep; add update/install UX |
| No V1 robots/sitemap/OG | Per-page title/description/canonical/OG; expanded sitemap | **Stronger** | Keep route and meta maps in sync |

### Public parity verdict (post-build)

V1's public site is a polished landing page plus thin About/legal pages, and now
an Impact page with fixed reach figures. V2 has the separate marketing routes,
the three legal documents, a real 404 and an offline screen, plus per-page
metadata and a fuller sitemap. V2's Impact page publishes figures computed from
current rows, and the landing band uses the live account count instead of V1's
hardcoded number. The founder biography and portrait were removed from the public
surface. The remaining public work is approved pricing, testimonials, social URLs
and team/campus photography.

---

## 3. Auth parity

| V1 | V2 | Verdict | Action |
|---|---|---|---|
| Login with username or email + password | Login with email + password; staff 2FA | **Parity** | Redesign; keep 2FA challenge |
| Google sign-in when configured | `POST /auth/google` exists, no button | **Gap** | Add only if the flow and consent are designed; otherwise defer |
| Signup username/email/password | Signup name/email/username/password; links to legal pages; records terms and privacy at the current version | **Parity/stronger** | Keep versions in sync with `/platform/config` |
| Email verification result + resend | `/auth/verify` + resend | **Parity** | Redesign; handle expired/invalid states |
| Forgot password | `/auth/reset` request state | **Parity** | Redesign; keep anti-enumeration copy |
| Reset password | `/auth/reset` token state | **Parity** | Redesign; keep single-use token behavior |
| Signup accepted terms with no links | Legal links; signup records `terms_of_service` and `privacy_policy` at `TERMS_VERSION`; consent history and re-consent gate are visible | **Parity/stronger** | Keep versions in sync with `/platform/config` |
| No change-password in V1? | V1 has `/account/change-password` | **Parity** | `POST /auth/password/change` renews this session and revokes other refresh tokens |
| Auth pages prevent zoom (`maximum-scale=1.0`) | V2 viewport allows zoom | **Stronger** | Keep |

### Auth parity verdict (post-build)

V2 auth is functionally close to V1 and stronger on 2FA. Login, signup, verify
and reset are redesigned, password fields have a show/hide control, signup links
to the legal pages and records both consents. Re-consent is handled by
`ConsentGate`, and the in-place password change is wired.

---

## 4. Student app parity

### 4.1 Entry, identity and account

| V1 | V2 | Verdict | Action |
|---|---|---|---|
| Landing redirects signed-in users to saved path | `/` redirects signed-in users to `/home`; a returning login opens the saved space | **Parity/stronger** | Keep the Home switcher visible for deliberate changes |
| `/choose-path` two-product fork | Four-space picker in onboarding and Home: `academia`, `skills`, `opportunities`, `campus` | **Stronger** | Each space has its own dashboard destination |
| Academia onboarding wizard | `/onboarding` two-step flow that collects only what the chosen space reads | **Parity/stronger** | Academia uses university/faculty/department/courses; Campus uses the university only; Skills and Opportunities finish at the choice |
| Skills onboarding modal | Folded into the four-space `/onboarding` choice | **Replaced** | No separate first-run modal |
| Profile + LASU curriculum browser | Settings profile + academic context | **Partial** | Keep academic context; decide whether to restore a curriculum reference |
| Settings (AI prefs, study prefs, notifications, theme, export, delete, password) | Split Settings: profile, security, notifications, data; consent history and push devices; theme in the shell | **Parity/stronger** | In-place password change is built |
| Separate Academia and Skills notifications | `/notifications` plus a recent list in Settings | **Parity/stronger** | Built |
| No global command/search | None | **New opportunity** | Add app search/command menu if budget allows |

### 4.2 Academia

| V1 | V2 | Verdict | Action |
|---|---|---|---|
| Dashboard: performance, AI insights, upcoming exams, continue studying, courses, recent materials | Dashboard: five questions, next action, courses, materials, CBT | **Parity/stronger** | Redesign with a next-action anchor and tables |
| Materials browse by taxonomy | Materials list + search + reader | **Parity/stronger** | Add course filter and topic grouping |
| Upload material + my uploads + moderation | No student upload; curated materials only | **Dropped/decide** | Decide: restore uploads or state curated materials + Ask as replacement |
| Course detail hub | `/academia/courses/:courseCode` with topics, materials and the student's practice record | **Parity/stronger** | Keep the course page a reading surface |
| Topic detail (explanation, videos, materials, AI) | `/academia/topics/:topicId` with the topic record, materials and practice state | **Parity** | Video and AI explanation remain outside current scope |
| Browse courses + academic search | Materials search and course filter | **Partial** | Add course/skill search/filter; consider a unified search |
| Threaded AI tutor with streaming | Ask Nelavista sessions | **Parity/stronger** | Keep threads, citations, honest decline |
| CBT practice with timer and server grading | CBT quiz/answer/results | **Parity/stronger** | Keep integrity; add question palette |
| CBT history + attempt review + AI explain | `/academia/cbt/history` shows each attempt, the selected and correct key, and the explanation; results exist | **Parity/stronger** | Keep answer review scoped to the signed-in student |
| Analyze Materials: PDF → notes → test | None | **Dropped/decide** | Deferred with replacement: curated materials + Ask + CBT + transcript evidence trail |
| Campus map + locations | Campus dashboard and read-only map links | **Parity** | A Campus-first student sets the university without a course enrolment; map detail stays data-driven |
| Notifications | `/notifications` and recent list in Settings | **Parity/stronger** | Built |

### 4.3 Skills

| V1 | V2 | Verdict | Action |
|---|---|---|---|
| Skills home with pipeline, stats, continue learning, earnings | Skills catalog + My Learning + Home | **Partial** | Add a “next step” anchor to Skills; avoid stat-card clutter |
| Catalog with categories | Skills catalog | **Parity** | Add search/filter and time/difficulty metadata if available; V1 now also filters by language, level, tag and programme |
| Skills search | Search, programme, language and level filters on `/skills`; the API also filters by `q`, `program`, `category`, `language`, `tag` and `level` | **Parity** | Keep the filter options pinned to what the API returns |
| African Languages Lab hub (new 2026-10-30) | `/skills/african-languages` lists the ALL tracks and skills with server-side search/language/level filters | **Parity** | Keep tracks a suggested order, never a replacement for a learning path |
| Language profile (new 2026-10-30) | `user_languages` self-reported flags and `/skills/languages`; verified capabilities derived from verified language-specific skills | **Parity** | Keep verified capabilities read-only and derived at read time |
| Structured scored tasks and assessment gate (new 2026-10-30) | Four task kinds, deterministic WER/chrF/label/recording scoring, stored practice scores, assessments scored against each gold task's own spec | **Parity** for scoring; **gap** for the per-skill scored-practice prerequisite | Keep expected answers server-side; add the practice gate only if ALL requires it |
| Per-skill evidence on transcript/talent (new 2026-10-30) | Transcript gains a "By skill" table (learned/proved/delivered counts plus the latest evidence row); Talent shows per-skill evidence rows, languages and academic context | **Parity** | Keep `show_skill_transcript` authoritative and evidence rows unmutable |
| Learning paths/tracks | Paths | **Parity** for single-skill paths; **gap** for V1's multi-skill career tracks | Keep ordered steps; decide whether V2 needs multi-skill tracks or maps them to paths |
| Skill detail | Skill detail | **Parity** | Keep |
| Course view | Path/lesson routes | **Partial** | Add course/module grouping if the API supports it |
| Lesson with multiple explanations, quiz, complete | Lesson reader + complete | **Parity** | Keep; make completion honest (not verification) |
| 30-day class, GPA, rank | No student class | **Dropped by design** | Managed cohorts replace it; explain the replacement |
| Challenges | Practice tasks | **Parity/stronger** | Keep; show rubric/feedback |
| Competitions | External opportunities | **Replaced** | Treat competitions as opportunities, not a separate product |
| Projects + four typed workspaces + AI mentor | Work assignments/submissions | **Replaced** | Managed work replaces self-directed project workspaces; decide if a portfolio remains |
| Project detail | Assignment detail | **Replaced** | Keep brief, messages, submission, feedback |
| Transcript | Transcript | **Stronger** | Keep evidence links and status |
| Opportunities list + apply | Opportunities with verdict + gaps | **Stronger** | Keep; add my applications |
| Gigs marketplace | Managed work | **Replaced** | No open gig marketplace; explain managed work |
| Earnings status-only | Ledger + earnings | **Stronger** | Keep line items and payout status |
| My Learning | My Learning | **Parity** | Keep |
| Public talent URL | Scoped, expiring share link | **Stronger** | Keep; add share management |
| Global messages | Work-scoped messages | **Partial/intentional** | Keep work-scoped; do not rebuild a social inbox |
| Skills notifications | `/notifications` and a recent list in Settings | **Parity/stronger** | Built |
| Skills profile/privacy | Settings visibility | **Parity** | Keep; explain what employers see |

### 4.4 Opportunities, work, money

| V1 | V2 | Verdict | Action |
|---|---|---|---|
| Job-board list + one-click apply | Opportunities with eligibility explanation | **Stronger** | Keep; application tracking and status are built |
| No skill-gap explanation | “Why you qualify / what is missing” | **Stronger** | Keep; make it prominent |
| No application tracking | `/opportunities/applications` | **Stronger** | Built |
| No matches view | `/opportunities/matches` ranks every match with its verdict, reasons, next steps and blocks | **Stronger** | Built on the list, the detail and its own route |
| No eligibility view | `/eligibility` plus the same panel on opportunity detail | **Stronger** | Built; each blocker names the action that clears it |
| Work not a V1 student concept | Assignments, submissions, quality | **New/stronger** | Keep |
| Cohort invite response absent | `/work` reads `GET /work/invites` and answers through `POST /work/cohorts/{id}/respond` | **Parity/stronger** | Decline is confirmed; accept re-reads assignments |
| Earnings status-only, no gateway | Ledger, payout batches, second approver | **Stronger** | Keep; add payout status detail |
| No quality record | Quality score with counts | **New/stronger** | Keep |
| No transcript for work | Work history in Talent | **New/stronger** | Keep |

### 4.5 Campus

| V1 | V2 | Verdict | Action |
|---|---|---|---|
| Campus map with locations, categories, coordinates | Campus page | **Partial** | Keep as a light utility; add map/location detail if data supports it |
| Admin campus management | `#/campus` publishes through `POST /ops/campus` and reads the live set through `GET /ops/campus`, including hidden rows | **Parity/stronger** | Keep publication state visible in the table |

### 4.6 Student app verdict (post-build)

V2 is stronger in verification, matching, managed work, quality, ledger and
talent privacy. The four spaces are a first-class product choice, with a
dashboard destination for each. The notification centre, applications,
invitations, eligibility blockers, consent history, push-device
list/removal, CBT review, course and topic detail, password change and split
settings are built. Uploads remain a later-scope item, not a missing primary
screen. The V1 delta (ALL content, language profile, structured scored tasks, the
hub, evidence rows and the talent filters) is now ported; only the external
owed items listed below stay open.

---

## 5. Admin parity

| V1 admin | V2 admin (post-build) | Verdict | Action |
|---|---|---|---|
| Dashboard with counts and newest users | Overview is the default and reads one aggregate endpoint, so each count and its timestamp come from the same query | **Parity/stronger** | Keep counts and stamps on the same read |
| Users + activity | Users | **Parity/stronger** | Keep; add activity detail if needed |
| No talent directory | **Talent directory** reads `GET /talent/directory` with language, language level, academic level, visibility-status and background filters | **Stronger** | Keep read-only; employer self-service stays dropped |
| Materials moderation, approve/reject/reindex | No material moderation; imports only | **Gap/decide** | V2 materials are curated; add ops ingestion/moderation if needed |
| Videos moderation | None | **Dropped** | V2 has no video product |
| AI flags | None | **Dropped/decide** | Decide whether Ask needs a flag/review loop |
| Community moderation | None | **Dropped** | V1 community is dead |
| Live rooms | None | **Dropped** | V1 live is dead |
| Employer verification | None | **Dropped by design** | No employer self-service |
| Academia taxonomy/course editor | No academia admin | **Gap/decide** | V2 content is seeded/imported; add taxonomy/course editing if ops needs it |
| Missing videos queue | None | **Dropped** | No video product |
| Skills categories/skills | Content | **Parity/stronger** | Keep |
| Skill editor | Content | **Parity/stronger** | Keep; add preview/versioning |
| Classes/cohorts | Projects & cohorts | **Replaced** | Keep managed cohorts |
| Tracks | Content | **Parity** | Keep |
| Opportunities + applications | Opportunities; application status is editable | **Parity/stronger** | Built |
| Competitions | External opportunities | **Replaced** | Use opportunities |
| Campus map admin | `#/campus` publishes and reads live items, including hidden rows | **Stronger** | Keep the filter and publication state visible |
| No audit UI | Audit | **Stronger** | Keep |
| No waitlist screen | `#/waitlist` | **Stronger** | Built |
| No payout item failure action | Money exposes the fail action with a required reason | **Parity/stronger** | Built |
| No platform policy | Platform | **Stronger** | Keep |
| No security/2FA | Security + forced 2FA | **Stronger** | Keep |
| No bulk actions | Review, Money and Content act on a selection; the API answers per id with applied/unchanged/failed and never hides a refusal | **Stronger** | Keep pay single-record; bulk approves and cancels only |
| Any-to-any application status | An explicit transition table with `allowed_next` in the response, `decided_at` stamped on decisions, and terminal states that cannot reopen | **Stronger** | Keep completed, rejected, withdrawn and expired terminal |
| No announcements or newsletter | Compose/publish/archive notices and the subscriber list on one admin screen, audit row per write, idempotent sends per announcement and subscriber | **New** | Keep the unsubscribe token out of every response |

### Admin parity verdict (post-build)

V2 admin is stronger than V1 in audit, money, quality, platform policy, security,
overview, waitlist and campus publishing, including live campus reads. Application
status, payout-item failure, bulk actions, the aggregate overview, the
application lifecycle and comms administration are now exposed. The remaining
gaps are the material/content-ops decision and the manual 2FA browser pass. Do
not rebuild V1's dead moderation tools.

---

## 6. Utility and system parity

| V1 | V2 (post-build) | Verdict | Action |
|---|---|---|---|
| 404/500/503 pages | Public 404, admin 404, error boundary and offline route | **Parity/stronger** | Keep; add maintenance state if deployment needs it |
| Theme toggle | Light/dark implemented on brand blue/white | **Parity** | Manual visual pass recommended |
| PWA manifest but no offline | Real PWA shell | **Stronger** | Keep; add update/install UX |
| No robots/sitemap | Robots and sitemap cover public pages; private routes disallowed | **Parity/stronger** | Keep in sync with routes |
| No OG/canonical | Per-page title, description, canonical, OG and Twitter metadata | **Stronger** | Keep the route map and meta map in sync |
| No analytics/error tracking | PostHog in the web and admin apps, gated by `VITE_POSTHOG_KEY`; API journey events and unhandled `$exception` reports gated by `POSTHOG_API_KEY`; no Sentry | **New (built)** | Set the keys per environment and confirm delivery in PostHog before launch |
| Support email/social links | `support@nelavista.com`; no placeholder social links | **Parity** | Add real social links only when supplied |
| No admin 404 | Unknown hash renders `AdminNotFound` | **Stronger** | Keep |
| No skip link/aria-current | Skip link, focus-to-main, route titles and current nav state | **Stronger** | Keep |

---

## 7. Dropped by design (with replacement)

These are intentional V2 scope decisions. They are not parity gaps as long as the
replacement is real and the product does not pretend the old feature exists.

| V1 capability | Why V2 drops it | Stronger replacement |
|---|---|---|
| Community groups, chat, events | V1 student front door is retired; V2 has no social product | None; not needed for the core journey. Do not advertise it. |
| Live video rooms | V1 front door is retired; realtime is not in V2 core | None; async work, notifications and campus utility |
| Reels / short video | Not in PRD; V1 page is orphaned | Materials + Ask + CBT |
| Employer self-service | V2 runs managed work through ops first | Managed projects, quality review, ledger and payouts; employer self-service later |
| V1 gig marketplace | No payment rail and no quality gate | Managed work + ledger + quality |
| V1 30-day class/GPA/rank | Hardcoded cohort model; V2 uses managed cohorts | Managed projects/cohorts, quality record, verification |
| Click-to-complete verification | Completion is not proof | Evidence-backed assessments and practical tasks |
| V1 job-board matching | Generic listings | Requirement → gap → eligibility explanation |
| Full campus map | Not in PRD; V2 keeps a light utility | Campus page with location data; no separate map product |
| Global social inbox | Work messaging is the need | Work-scoped assignment messages |
| V1 public talent URL | Privacy risk | Scoped, expiring, revocable share links |

### Decisions still needed

| V1 capability | Question |
|---|---|
| Student material uploads + my uploads | Deferred with an explicit replacement: curated materials, Ask, CBT and the transcript evidence trail. Confirm the replacement copy. |
| PDF → notes → test analysis | Deferred with the same replacement; do not imply uploads work. |
| Course/topic pages | In scope and built. The course page links to a separate topic route. |
| CBT history/review | In scope and built. Answers and explanations are scoped to the signed-in student. |
| AI answer flags / AI quality loop | Does Ask need a flag/review queue? |
| Admin material/video moderation | Does V2 need ops ingestion/moderation for materials? |
| LASU curriculum browser | Is academic context enough, or is the curriculum reference needed? |
| Employer self-service | Later product; managed work is the launch replacement. |
| African Languages Lab | Port the 94-skill curriculum and its assessment model into V2, or launch V2 without V1's newest catalogue? |
| Impact page metrics | Which live aggregates should stay published at launch, and does any figure need a definition change before it is shown? |
| FUTA taxonomy | Import the verified FUTA taxonomy from V1, or seed it natively in V2? If imported, add V2 `Course` semester/source fields first. |

---

## 8. Post-build checklist

### Built

- Public: `/features`, `/how-it-works`, `/about`, `/contact`, `/faq`,
  `/legal/privacy`, `/legal/terms`, `/legal/contributor-terms`, real 404,
  offline screen, per-page metadata and sitemap.
- Auth: redesigned login, signup, verify and reset; legal links and recorded
  terms/privacy consent.
- Student: notification centre, my applications, invitations, eligibility
  blockers on opportunity detail, honest push-device list/removal, consent
  history, CBT review, course and topic detail, in-place password change, split
  settings, 404/offline, light/dark brand theme.
- Browser push: Settings registers, lists and removes browser devices through
  `push-sw.js`; delivery is signed with VAPID and needs both keys configured.
- Admin: Overview (one aggregate read), Waitlist, Campus, Audit, Imports, Users,
  Talent directory, Opportunities, Projects, Review, Money, Content, Public site,
  Announcements, Platform, Security, admin 404, application status action,
  payout-item failure action and bulk actions on review, money and content.
- Public data: `/impact` reads live aggregates and the admin Public site screen
  previews and publishes or hides them.
- Instrumentation: PostHog page views and `$exception` reports in web and admin,
  plus API journey events and unhandled-error reports.
- Comms: announcement compose/publish/archive with audience filtering, the
  newsletter subscriber list, a footer opt-in, the in-app banner, the mobile feed
  card and `/newsletter/unsubscribe`.
- Brand: V1 logo/favicon copied into V2, generated PWA/apple icons, larger WebP
  boot loader and still-mark fallback, circular nav mark, brand film before the
  footer.
- UX guards: confirmation dialog for sign out, device/language removal, share
  revocation and destructive admin actions; password reveal controls.

### Still blocked or deferred

- **V1 delta (2026-11-04):** ported on 2026-11-08 — ALL curriculum, language
  profile, structured scored tasks and gate, the ALL hub and catalogue filters,
  transcript/talent evidence rows, talent directory filters and the Impact page.
  See §1.2 and `REMAINING_WORK.md` §I.
- Approved pricing amounts and real business content.
- Material upload/analysis (deferred with replacement copy).
- Google SSO (deferred).
- Offline submission sync (deferred).
- Mobile lockstep for the post-2026-11-01 web screens (found 2026-11-26): matches,
  eligibility, adaptive CBT, CBT history, course/topic detail, applications,
  cohort invitations, password change, consent history, the re-consent gate and
  date of birth have no mobile caller. Signup, reset and onboarding link out to
  the web without the written exception ADR-0012 asks for. See `AUDIT.md` §4.
- Double opt-in confirmation for new newsletter subscribers.
- Real business content, team/campus photography and the approved image set.
- Setting the PostHog keys (`VITE_POSTHOG_KEY`/`VITE_POSTHOG_HOST` for web and
  admin, `POSTHOG_API_KEY` for the API) and confirming one event and one test
  exception in the dashboard (no key is set in the current local environment).
- Setting `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY` and confirming one browser push
  subscription and delivery; unset means Settings offers no switch.

### New, not parity (built 2026-11-19)

- Platform announcement banner (backend + admin + public) — built.
- Newsletter subscription (backend + consent + admin + public) — built; double
  opt-in and an issue builder remain open.

---

## 9. What not to carry from V1

- Hardcoded “2,500+” students or any unverified social proof. V1 repeated those
  figures on `/impact`; V2 uses live aggregates instead, and V1's landing band was
  changed to the real account count on 2026-11-23.
- The hardcoded LASU map/count mismatch.
- Placeholder social links (`example.com`) or `support@localhost`.
- The retired community/live/reels front doors or their admin consoles.
- Employer self-service pages without an employer product.
- Click-to-complete as verification.
- V1 legal text that describes features V2 no longer has.
- V1's long single-page marketing layout, glass cards, gradient blobs and
  decorative motion.
- V1's `maximum-scale=1.0` viewport or any zoom prevention.
- V1's dead PWA claim; V2's PWA is real, keep it honest.

---

## 10. Parity verdict (post-build)

V2 has a **stronger core** than V1: evidence-based verification, managed work,
quality, ledger, scoped talent shares and a real admin audit trail. The perimeter
is now built: public routes, final legal pages, notification centre, applications,
consent history, push-device control, course/topic detail, CBT review, cohort
invitations and utility screens exist.

What remains is not a missing primary screen or API route for the original parity
scope. It is real business content and a small set of later-scope items (material
uploads, Google SSO, offline sync, analytics, newsletter double opt-in and issue
composition), plus the manual launch checks. The 2026-11-04 V1 delta is ported:
ALL, the language profile, structured scored tasks, the hub and filters, the
evidence rows, the Impact page and the FUTA taxonomy. The redesign should keep V2's stronger core and explicitly retire V1's
dead or unsafe surfaces.
