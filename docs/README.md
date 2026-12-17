# Docs index

**Release order (2026-12-15):** the mobile app launches first, on the V2 API,
while `nelavista.com` is still V1; the V2 website replaces V1 later. **All open
coding work** is in `docs/build/REMAINING_WORK.md` §M (audit of `main` and
`develop`, 2026-12-17).

For the V2 launch, read these first:

1. **`RUN-LOCALLY.md`** (repo root) - run V2 on Windows in about 15 minutes.
2. **`docs/v2-ui/AUDIT.md`** - what V2 actually has, what is missing, and what is stale.
3. **`docs/v2-ui/ROUTE-MAP.md`** - the approved public, auth, student, admin and utility routes.
4. **`docs/v2-ui/DESIGN-DIRECTION.md`** - the approved brand blue and white visual system and component direction.
5. **`docs/runbooks/v2-launch-checklist.md`** - the deployment and cutover plan.
6. **`docs/runbooks/domain-switch.md`** - the domain move and rollback in detail.

## V2 UI work

Gate 1 (route map) and Gate 2 (design direction) were approved on 2026-10-27.
The newsletter opt-in and unsubscribe, the platform announcement banner and the
admin announcement screen are built (2026-11-19); double opt-in and a separate
issue builder remain open. Live impact metrics, the admin Public site publish
control and PostHog analytics/error tracking landed on 2026-11-23; browser push
landed on 2026-11-21; the founder biography and portrait were removed from the
public surface. The 2026-11-26 re-audit re-ran the web, admin and API checks,
corrected stale V1-delta status in the architecture docs, and fixed a slow
lazy-route test budget. The redesign described in
`docs/design/AUDIT-AND-PLAN.md` is implemented; that document is now historical.

**Post-build V1 delta (2026-11-04):** V1 `main` added the African Languages Lab,
language profile, structured scored tasks, `/impact` and the FUTA taxonomy after
the V2 parity review. All of it is now ported except career-track progress; the
status lives in `docs/v2-ui/PARITY.md` 1.2 and `docs/build/REMAINING_WORK.md` §I.
Do not claim full V1 parity, and do not merge `develop` to `main` at launch, while
any item there is neither ported nor explicitly dropped.

- **`docs/v2-ui/AUDIT.md`** - current-state audit, launch blockers, docs audit.
- **`docs/v2-ui/PARITY.md`** - V1 to V2 capability mapping, including deliberate drops.
- **`docs/v2-ui/ROUTE-MAP.md`** - Gate 1 route contract.
- **`docs/v2-ui/DESIGN-DIRECTION.md`** - Gate 2 visual direction.
- **`docs/v2-ui/IMAGE-PROMPTS.md`** - image manifest, exact filenames and art direction.
- **`docs/design/ui-ux-framework.md`** - the project UI/UX guard. Read it before changing a screen. It is updated after Gate 2 approval where it conflicts with the approved direction.
- **`docs/design/UI-REFERENCE.md`** - the reusable design reference for AI agents (hierarchy, composition, type, shape, motion, accessibility, anti-patterns). Read it before designing or restyling a surface.
- **`docs/design/UI-PRINCIPLES.md`** - the surface rules mobile 1.0 follows (tone over borders, one primary action, pills, floating tab bar) and their token mapping.
- **`docs/v2-ui/V1-DELTA-AUDIT.md`** - V1 work shipped on `main` after the parity freeze (2026-11-08) and its V2 port status.
- **`docs/design/AUDIT-AND-PLAN.md`** - *historical:* the 2026-11-26 audit and redesign plan, now implemented. Current status is `docs/v2-ui/AUDIT.md`.

## Reference (only when a step sends you there)

- **`docs/runbooks/rollback.md`** - put V1 back if the cutover goes wrong.
- **`docs/runbooks/restore-from-backup.md`** - Render Postgres restore drill.
- **`docs/runbooks/rotate-secrets.md`** - key rotation (how to), with **`docs/SECRETS_ROTATION.md`** - the checklist of every credential that was in git history.
- **`docs/runbooks/deploy-to-prod.md`** - production deploy detail.
- **`docs/runbooks/deploy-to-dev.md`** - the `deploy-dev.yml` flow (no DEV preview is used for launch).
- **`docs/runbooks/local-setup.md`** and **`docs/runbooks/mobile-local-setup.md`** - local setup in depth (start with `RUN-LOCALLY.md`).
- **`docs/runbooks/v1-relocation.md`** - how V1 moved to `v1.nelavista.com`.
- **`docs/runbooks/load-test.md`** - load test (not a launch step).
- **`docs/runbooks/materials-to-cloudinary.md`** - material migration (not a launch step).
- **`docs/architecture/01-target-structure.md`** - the target repo structure.
- **`docs/architecture/02-environments.md`** - env vars and environments.
- **`docs/architecture/03-versioning-and-domains.md`** - why V1 lives on `v1`.
- **`docs/architecture/04-v1-to-v2-migration.md`** - V1 to V2 data migration design.
- **`docs/architecture/05-domain-map.md`** - domain ownership.
- **`docs/architecture/06-roadmap.md`** - milestones and current delivery status.
- **`docs/architecture/07-risk-register.md`** - risks and mitigations.
- **`docs/architecture/api-conventions.md`** - API conventions.
- **`docs/adr/`** - the accepted decisions behind the architecture.
- **`docs/product/Nelavista_V2_PRD.pdf`** - the product requirements.

## Build and delivery history

- **`docs/build/nelavista-02-v2-build-prompt.md`** - the build work order.
- **`docs/build/phase-0-plan.md`** - completed Phase 0 gap analysis and plan.
- **`docs/build/phase-1-10-plan.md`** - per-phase delivery narrative.
- **`docs/build/REMAINING_WORK.md`** - build tracker. It is not the UI readiness list; use `docs/v2-ui/AUDIT.md` for that.

## Mobile app (launches first)

- **`docs/mobile/BUILD-ORDER.md`** - mobile 1.0 for Android and iOS: what is in it, where each feature came from (V1, V2), and the build order from accounts to store rollout.
- **`docs/store/mobile-store-readiness.md`** - store listing, data safety, review notes, pre-submission checklist.
- **`docs/runbooks/mobile-release.md`** - every release after 1.0: OTA vs store build, tags, rollout, rollback.

The mobile app launches before the V2 website (decided 2026-12-15; this reverses the
earlier "web first" amendment to ADR-0012). It needs the V2 API deployed, so
steps 2-4 of the launch checklist come first (not step 1, the merge into `main`). The DEV preview, load-test
measurement and Cloudinary material migration are not launch steps.

## Historical, not instructions

`docs/architecture/00-audit.md` is the V1 code audit. It is useful context for
understanding what V1 actually is, but it is not V2 status. If a historical page
disagrees with `docs/v2-ui/AUDIT.md` or the launch plan, the current V2 documents
win.

`docs/MIGRATION_MAP.md` and `docs/TEMPLATE_CLASSIFICATION.md` were removed because
they described the rejected "keep Flask" path and a completed template cleanup.
Git history keeps them if someone needs the old detail.
