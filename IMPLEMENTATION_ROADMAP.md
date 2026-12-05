# InternshipOS Implementation Roadmap

This roadmap supersedes the earlier sequencing in [docs/implementation-plan.md](./docs/implementation-plan.md). That file remains as a record of the prior phase gates. A module is complete only when its UI, domain rules, persistence, authorization, validation, failure states, and relevant automated tests are verified.

## Current release decision

**Release status: blocked.** Phase 0 audit artifacts are established, but operational gaps remain. Authentication and internship workflows exist, but the complete product requirements are not implemented. See [IMPLEMENTATION_AUDIT.md](./IMPLEMENTATION_AUDIT.md) and the phase gates below.

| Phase | Scope | Status |
|---|---|---|
| 0 | Repository audit, architecture/data/security baselines, environments, reusable foundation | Source audit, CI workflow, and local configuration baselines are present; hosted CI and production environment separation remain unverified |
| 1 | Authentication, profile, internship lifecycle, actual dashboard data | Partial: authentication and internship lifecycle exist; dashboard is incomplete; security hardening/tests remain |
| 2 | Daily Journal, Tasks, Attendance, Activity Timeline, Calendar | V1 workflows are implemented with persistent records and focused tests; deeper offline conflict handling, calendar recurrence/conflict warnings, and drag rescheduling remain |
| 3 | Skills/Learning, Goals, Knowledge Vault, Meetings/Feedback, Achievement Portfolio | In progress: Skills & Learning V1 and Goals & Milestones V1 use existing internship-scoped records; goal editing, status filters, milestone completion, and paginated loading are implemented. Private skill evidence attachments are scoped by UID, account export includes metadata, and deletion removes UID-scoped Storage objects. Knowledge Vault, Meetings/Feedback, portfolio, portable file export, and broader integrations remain |
| 4 | Reports/Analytics, Search, Quick Capture, Command Palette, Notifications, richer exports | Partial: record-based reports and notification center/preferences/reminders exist; global search, Quick Capture, command palette, push, digests, and richer exports remain |
| 5 | Offline sync, performance/cost, security/accessibility, CI, deployment, monitoring, release validation | In progress: task summary overdue count now uses a server-side aggregate instead of reading every matching task document |

## Phase 0 - Audit and foundation

### Completed audit work

- Inspected current source, documentation, Firebase structure, emulator setup, and the development-only visual preview.
- Recorded current architecture, database shape, security-review results, baseline tests, and known release blockers in the requested root-level documents.
- Verified the design preview is not a production feature and contains illustrative in-memory records.

### Remaining work and gate

- [x] Add production App Check client initialization with required site-key validation; keep emulator/development separate.
- [ ] Register App Check in Firebase Console, monitor traffic, and enable enforcement for Firestore and callable Functions.
- [x] Add CI for typecheck, unit, Rules, Functions, and browser tests.
- [ ] Establish production/development Firebase project separation and documented budget approval.
- [ ] Break large workspace/preview responsibilities into feature routes and shared shell only as the real modules are added.
- [ ] Establish shared runtime schemas and form patterns as the first persistent feature ships.
- [ ] Keep this audit current; do not commit or deploy local Firebase configuration.

**Gate:** reproducible local/CI tests, explicit environment separation, documented data model and security boundaries, no production secrets, and a reviewed App Check/billing plan.

## Phase 1 - Authentication and internship workspace

### Existing implementation

- Email/password and Google authentication, verification, password reset, session persistence, profile/timezone, theme preference, internship create/edit/history, correction revisions, and lifecycle transitions.
- Account JSON export and callable account deletion.

### Remaining work and gate

- [ ] Complete security-review hardening and missing Auth/account-switch/deletion tests.
- [ ] Verify concurrent one-active-internship attempts in the emulator.
- [ ] Replace the current internship-summary landing page with a real dashboard only as its source modules are delivered.
- [ ] Complete dashboard source links and actual-record calculations; no illustrative production metrics.
- [ ] Verify account export against every current record and keep it current as collections are added.
- [ ] Define account-switch behavior for open destructive dialogs and pending local data.

**Gate:** verified private-session behavior, user isolation, lifecycle invariants under concurrent writes, tested export/deletion, and dashboard values traceable to persisted records.

## Phase 2 - Core daily operations

Sequence by shared data dependencies:

1. **Daily Journal and Activity Timeline:** daily log, multiple UTC-timed activities, timezone context, unplanned work, task link field, daily reflection, meetings/action items, bounded date queries, soft delete/recovery, revisions.
2. **Local drafts and conflict protocol:** UID-scoped IndexedDB drafts, debounced changes, explicit local-vs-cloud status, base revisions, retry, conflict comparison and resolution. Never mark a local draft as cloud-saved.
3. **Tasks:** persistent task CRUD, source/assigner/instructions/outcome/evidence metadata, priority/status/deadlines, history, filters, and task links from activities.
4. **Attendance:** separate day/session model with check-in/out, breaks, overnight shifts, leave/holiday/absence, local-time/DST handling, correction reasons and immutable revisions.
5. **Calendar:** month/week/day/agenda views, scoped task/attendance/event/milestone queries, derived internship workdays, accessible category filters, and owner-scoped independent event CRUD. Reminder delivery, recurrence, drag rescheduling, conflict detection, and paginated agenda remain follow-up work.

**Gate:** emulator-backed authorization and CRUD; offline draft/reload recovery; conflict tests; overlap and timezone tests; task time derived only from linked activities; attendance time calculated separately from activity time; responsive and keyboard workflows.

## Phase 3 - Learning and development

- **Skills & Learning V1:** manage existing internship-scoped skills, categories, five-level self-assessments and append-only assessment history, paginated learning activities and paths, milestones, linked evidence, and optional private Storage attachments. Skills connect to Calendar learning activity entries; learning activities can link to task and journal identifiers. Updates remain explicit self-assessments and never derive proficiency from hours or activity counts. An Auth/Firestore/Storage-emulator Playwright workflow now verifies skill creation, learning without proficiency inflation, private evidence upload/download, assessment history, and export metadata.
- **Remaining Skills work:** include uploaded file bytes in a portable export; validate all cross-module links against source ownership; and integrate with Knowledge Vault, achievements, reports, and Career Development when those modules ship.
- **Goals & Milestones V1:** create/edit/archive existing internship-scoped goals, set target dates, manage and complete milestones, and browse with search/status filters using bounded paginated Firestore reads. Existing task, journal, weekly reflection, and Calendar integrations continue to reference original goal records.
- **Remaining Goals work:** add reminder delivery, project/evidence-specific links, goal analytics, and broader achievement/report integrations.
- Knowledge Vault with plain-text/code notes first, tag/category search, trash, and related record links.
- Meetings and supervisor feedback with decisions, action items, follow-ups, strengths, improvement actions, and history.
- Achievement/portfolio records based on user-authored evidence and links.

**Gate:** private validated records, bounded queries, source links that remain valid or show unavailable state, correction/recovery, export, and feature-focused emulator and browser tests.

## Phase 4 - Insights and productivity

- Reports from bounded source records, explicit ranges/timezone/calculation notes, missing-source warnings, print/A4 CSS, and JSON/CSV plus justified PDF/XLSX exports.
- Charts only for real records, lazy-loaded and paired with accessible text summaries.
- Bounded title/tag search and useful module-local body search.
- Quick Capture and `Ctrl/Cmd+K` command palette with commands only for shipped workflows.
- In-app notification center/preferences now persist actual internship lifecycle events; build task/attendance/journal/meeting/goal generators with those modules.
- Scheduled reminders, browser push, digests, notification retention activation, and grouping/rate-limit policies remain incomplete. The Firebase Trigger Email outbox integration is implemented but disabled by default; configure the extension, SMTP, and both deployment flags and verify delivery before presenting email as active.

**Gate:** every metric reproducible from source records, no full-history download, search/index cost reviewed, exports validated, keyboard and screen-reader behavior tested.

## Phase 5 - Reliability and release

- App Check rollout, Rules and callable abuse controls, account deletion including any later Storage objects, export completeness, account-switch/cache cleanup.
- Defined Firestore/IndexedDB cache ownership, synchronization retries, conflict handling, network recovery, and pending-write safeguards.
- Profile Firestore reads/writes before optimizing further; prioritize bounded/paginated reads and aggregate counts, and add required indexes and regression tests with each query change. Do not introduce duplicate counters until their write amplification and consistency costs are measured.
- CI, production build analysis, accessibility checks, keyboard-only testing, supported viewport/browser matrix, Lighthouse/performance budgets, and error monitoring.
- Production Firebase project, rules/indexes/functions deployment, billing budget, backup/recovery plan, privacy disclosures, rollback, incident contacts, and release checklist.
- PWA only after private-data caching policy and offline guarantees are verified.

**Gate:** every release-checklist item is evidenced; no high-severity security or data-loss issues; deploy/rollback and recovery are rehearsed; no placeholder workflow is presented as functional.

## Cross-cutting rules

- Preserve the approved React/TypeScript/Vite/Tailwind/Firebase stack; add dependencies only when a shipped feature needs them.
- Firebase Rules are authoritative for client access. Trusted Functions are reserved for operations that require privileged orchestration.
- New private collections must update `DATABASE_SCHEMA.md`, Rules tests, account export, deletion verification, and query/index documentation together.
- Do not add file uploads until Storage Rules, emulator tests, download authorization, content/type/size validation, and deletion cleanup are in scope.
- Each phase closes with the test evidence and remaining gaps recorded in its documents. Do not describe the application as production-ready before Phase 5 passes.
