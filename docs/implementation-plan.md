# InternshipOS Implementation Plan

> Superseded for current sequencing by the root-level [IMPLEMENTATION_ROADMAP.md](../IMPLEMENTATION_ROADMAP.md). This earlier plan is retained as historical phase-gate documentation; use the current roadmap and audit for release status.

Implementation proceeds one phase at a time. Every phase has a test gate; later phases do not start until the current gate passes. Unit, integration, and security tests are added with the feature, not deferred to release week.

## Phase 1 — Foundation and decisions

**Status:** Complete — gate passed 2026-12-04

### Tasks

1. Record the approved stack and recommended defaults in `docs/technical-specification.md`.
2. Replace the vanilla starter with React, TypeScript, Vite, and feature-oriented source structure.
3. Establish design tokens, responsive shell, route entry, and setup/error states.
4. Configure Firebase from local Vite environment variables; never commit project credentials.
5. Initialize Firestore with memory-only cache by default; document the trusted-device persistence boundary.
6. Configure typecheck, build, unit-test, Emulator Suite, and Playwright commands.
7. Preserve and run existing Firestore rules tests; expand emulator configuration for Auth before Phase 2.

### Gate

- `npm run typecheck`, `npm run test`, and `npm run build` pass.
- Rules tests pass in the Firestore emulator.
- App runs without Firebase credentials and clearly reports setup is required.
- No private workspace data is rendered without authentication.

**Gate result:** Typecheck, Vitest, production build, Firestore Rules tests, Auth/Firestore emulator startup, and desktop/mobile Playwright smoke tests passed. Dependency audit reported zero vulnerabilities.

## Phase 2 — Authentication and internship workspace

**Status:** Complete — gate passed 2026-12-04
**Progress:** Email/password and Google sign-in, email verification, profile/timezone settings, paginated internships, audited corrections, atomic lifecycle transitions, account JSON export, and confirmed, recently reauthenticated account deletion are implemented. The callable deletion flow and authentication rejection after deletion pass the emulator-backed browser test. Broader release security and accessibility reviews remain in Phase 6.

### Tasks

1. Implement email/password registration, verification, login, reset, Google sign-in, logout, and verified-session route guards.
2. Create and validate the user profile; add preference and timezone defaults.
3. Implement internship create/edit for schedule, work arrangement, supervisor/coordinator details, objectives, date validation, and paginated history.
4. Implement transactional start/complete/archive operations, immutable correction revisions, and strict rules for every transition.
5. Build dashboard scheduled-workday elapsed and active-internship summaries, distinct from attendance.
6. Add Auth + Firestore emulator integration tests and Playwright auth/lifecycle flows.
7. Add account export and resumable account deletion behind confirmation/reauthentication; verify recursive cleanup with the currently implemented internship and revision records.

### Gate

- Two emulator users cannot read or mutate each other's profile or internship records.
- Concurrent attempts cannot create two active internships.
- Internship corrections require an audit reason; prior values remain recoverable.
- Completion preserves history; another internship can subsequently start.
- Unverified email users cannot access private records.
- Auth and lifecycle browser flows pass.
- Account export includes the profile, internships, and correction revisions currently implemented.
- Account deletion requires a verified, recently reauthenticated session and exact confirmation; the Functions Emulator browser test verifies the user is signed out and cannot sign in again after deletion.

### Account deletion deployment notes

- `deleteMyAccount` runs in `us-central1` on Node.js 22 and uses the Admin SDK to recursively delete `users/{uid}` before deleting the Firebase Authentication user.
- The callable checks verified email, an `auth_time` within five minutes, and exact `DELETE` confirmation. The client also reauthenticates with the user's available password or Google provider.
- A retry is safe after partial deletion; a temporary Firestore lease prevents concurrent requests. If deletion fails, the UI reports that some data may already have been removed and the user can reauthenticate and retry.
- Deploying Cloud Functions requires a billing-enabled Firebase plan. Local development and end-to-end tests use the Functions Emulator.

## Phase 3 — Version 1.0 productivity

### Tasks

1. Build the daily work log: one daily reflection/priorities record, multiple timed activity records, quick capture, and deterministic summaries.
2. Add activity types for task work, learning, meetings, and unplanned work. Support optional task links and meeting decisions/action items.
3. Add local daily-log/activity drafts, debounced writes, immutable checkpoints, retry status, and revision conflict resolution.
4. Add task source, assigner, instructions, expected outcome, evidence links, status transitions, list/Kanban views, and filters.
5. Derive task actual time from linked activity intervals; never add activity time to attendance totals.
6. Add timezone-aware attendance days and sessions, overnight shifts, breaks, leave/holiday/absence records, and immutable correction revisions.
7. Add skill tracker, progress events, daily reflection, weekly self-review, and dashboard summaries from bounded queries.
8. Add JSON/CSV export, restore guidance, and formula-injection protection.
9. Add unit, emulator integration, mobile, accessibility, and Playwright coverage per feature.

### Gate

- Offline daily logs and activities survive reload and sync without silent overwrite.
- Task source/evidence is retained, and task time equals the sum of linked activity durations.
- Attendance duration equals shift time minus breaks; an overnight session is counted once on its local start date.
- Activity time, attendance time, and task time are displayed separately and are never double-counted.
- Task, attendance, and skill records are isolated, paginated, validated, and exportable.
- Attendance corrections preserve the prior values and reason.
- Dashboard numbers match their source records.

## Phase 4 — Version 1.5 development workspace

### Tasks

1. Add goals/milestones and links to skills, tasks, and daily logs.
2. Add Knowledge Vault with tags, favorites, and module-level search.
3. Add user-authored achievements and supervisor feedback with follow-through.
4. Add recurring task templates, one-level subtasks, and cycle-checked dependencies.
5. Add global title/tag prefix search with bounded fan-out and in-app deadline reminders.
6. Add configurable weekly/monthly report ranges/templates and appropriate CSV/PDF/XLSX exports.
7. Add indexes only for queries used by these modules; review Firestore read costs.

### Gate

- Reports derive from source records and identify missing/incomplete source data.
- Search and pagination do not download full historical collections.
- Exported data matches filtered records and handles failure visibly.

## Phase 5 — Version 2.0 career intelligence

### Tasks

1. Decide and document a privacy-reviewed AI provider/backend and cost limit.
2. Add an isolated AI service; do not expose provider secrets in browser code.
3. Generate drafts only from selected, recorded evidence.
4. Clearly label generated suggestions and require review before saving.
5. Test that AI failures do not block core workflows and do not create official records.

### Gate

- AI suggestions are attributable to source records and never auto-persist.
- Provider keys remain server-side; usage limits and failure states are tested.

## Phase 6 — Quality, deployment, and operations

### Tasks

1. Complete end-to-end security-rule and account-deletion audits.
2. Run Playwright desktop/mobile workflows, axe accessibility checks, and Lighthouse performance audits.
3. Validate trusted-device cache opt-in, logout/account-switch behavior, and pending-write warnings.
4. Review indexes, pagination, listener lifetime, Firebase quotas, and cost assumptions.
5. Configure App Check monitoring then production enforcement; document deployment and rollback.
6. Finalize privacy guidance, data-export instructions, retention behavior, and operational documentation.

### Gate

- Release checklist passes on supported browsers and mobile breakpoints.
- No unresolved high-severity security or data-loss issues.
- Production configuration contains no privileged secrets; budget and quota monitoring are documented.
