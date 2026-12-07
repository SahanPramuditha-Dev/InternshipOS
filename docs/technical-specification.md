# InternshipOS Technical Specification

**Status:** Architecture baseline for implementation  
**Product name:** The specification uses both “InternshipFlow” and “InternshipOS.” The current working name is InternshipOS; confirm branding before public release.  
**Scope:** Personal internship workspaces. This is not an employer, HR, or shared-team system.

## 1. Confirmed direction and implementation defaults

The following are explicit project requirements: React, Vite, TypeScript, Firebase Authentication, Cloud Firestore, a responsive interface, Light/Dark/System appearance, user-level data isolation, one active internship per user, preserved internship history, offline journal drafts, conflict detection, cost-conscious operation, data export and account deletion, emulator-backed security tests, and optional AI only in Version 2.0.

The following are recommended defaults where the requirements do not specify exact behavior:

- Default to Light; follow the operating-system preference only after the user selects System.
- Use Firebase session persistence by default; a future “remember me” choice may opt into longer persistence on a trusted device.
- Use the user's IANA timezone for date display and attendance; store date-only values as `YYYY-MM-DD` and instants as UTC timestamps.
- Define dashboard internship progress using scheduled workdays elapsed, separately from days attended. Do not count holidays unless the user records them.
- Interpret task status “Review” as “ready for my own review,” not an approval workflow.
- Do not automatically purge records on a timer. Soft-deleted records remain in a user-controlled Trash until permanently removed; archived internships remain available.
- Keep cloud file uploads, external full-text search, and paid AI APIs out of the free-first baseline.
- Generate user-requested JSON and CSV exports in the browser. Do not claim that exports are cloud backups.

These defaults are implementation decisions, not additional user-approved product requirements.

## 2. Version scope

### Version 1.0 — Essential internship workspace

- Authentication and user profile
- Internship lifecycle and history
- Dashboard and basic analytics
- Daily work log with multiple timed activities, daily reflection, drafts, and debounced autosave
- Tasks with source tracking, instructions, evidence links, list and Kanban views
- Attendance with timezone-aware shifts, leave/holiday records, working-hour calculations, and correction history
- Skills and learning tracker
- Daily and weekly self-review
- User-authored meeting activities and evidence links
- JSON/CSV export and account deletion

### Version 1.5 — Development workspace

- Goals and milestones
- Knowledge Vault
- Achievement portfolio
- Supervisor feedback and follow-through
- Recurring tasks, subtasks, and task dependencies
- Global title/tag search and in-app deadline reminders
- Advanced analytics, reports, and additional exports
- Configurable report date ranges and templates

### Version 2.0 — Career intelligence

- Optional AI writing and summaries
- Experience-to-CV and interview preparation
- Career-development insights

AI output is always a draft or suggestion. It never writes an official record without explicit user review and approval.

## 2.1 Core workday workflow

- **Start:** check in, review tasks, and set the day's priorities.
- **During work:** capture timed activities (including unplanned work and meetings), link an activity to at most one task, and update task status.
- **End of day:** check out, review pending work, record learning/challenges/reflection, and set tomorrow's focus.
- **End of week:** complete a self-review, review skill progress and supervisor feedback, and choose next week's focus.

Quick capture must be available without requiring a fully completed daily reflection. A day summary is derived from recorded activities and user-authored reflection; missing activity time is never invented.

## 3. Application architecture

### Technology

- React and TypeScript, built with Vite
- React Router with lazy-loaded feature routes
- Tailwind CSS and accessible shadcn/ui-style primitives
- Firebase Authentication and Cloud Firestore Web SDK
- Cloudflare Pages as the recommended static host; Firebase remains the auth/data provider
- Firebase Analytics is not initialized by default; enable it only after consent, privacy disclosure, and measurement requirements are agreed
- TanStack Query for in-memory query state, deduplication, and invalidation
- Zustand only for transient cross-route UI state when needed
- Zod for runtime validation at form/service boundaries
- A timezone-aware date/time library (recommended: Temporal polyfill) for wall-time conversion and daylight-saving transitions
- Lucide icons; Recharts only when analytics charts are introduced
- Tiptap for daily reflection and rich-text notes when those phases begin
- Vitest and React Testing Library for unit/component tests; Firebase Emulator Suite for integration and rules tests; Playwright for browser workflows

Dependencies are introduced with the phase that uses them. Three.js, FullCalendar, storage uploads, and AI provider SDKs are not required for the foundation.

The static frontend is deployed independently from Firestore Rules. Cloudflare Pages is the recommended free-first host; review its current terms and limits before release. Firebase Hosting remains an alternative, not a required Firebase service.

### Separation of responsibilities

- **Pages and components:** rendering, accessibility, and user interaction
- **Feature hooks:** compose query/mutation state for a feature
- **Domain modules:** date, duration, status-transition, and calculation rules
- **Services:** application operations and validation; no UI concerns
- **Firebase adapters:** authentication and Firestore reads/writes
- **Security Rules:** authoritative authorization and document validation

Suggested source layout:

```text
src/
  app/                 # router, providers, route guards
  components/
    layout/
    ui/
    shared/
  features/
    auth/
    dashboard/
    internship/
    daily-log/
    tasks/
    attendance/
    skills/
    goals/
    knowledge/
    career/
    reports/
    settings/
  lib/
    firebase/
    query/
  domain/              # shared types and pure business rules
  styles/
```

### Navigation

Desktop uses a collapsible workspace sidebar; mobile uses Home, Work Log, Tasks, Progress, and More. Unimplemented destinations are not shown as working features. Routes require an authenticated, verified account before loading private data.

## 4. Firestore data model

Every private document is scoped beneath the authenticated UID. Keep documents compact and avoid embedding growing histories in arrays.

```text
users/{uid}
  internships/{internshipId}
    revisions/{revisionId}
    dailyLogs/{businessDate}
      revisions/{revisionId}
    activities/{activityId}
      revisions/{revisionId}
    tasks/{taskId}
    attendanceDays/{businessDate}
      sessions/{sessionId}
      revisions/{revisionId}
    skills/{skillId}
      progress/{eventId}
    weeklyReviews/{weekStart}
    taskSeries/{seriesId}
    reportTemplates/{templateId}
    goals/{goalId}
    notes/{noteId}
    achievements/{achievementId}
    feedback/{feedbackId}
    evidence/{evidenceId}
```

`dailyLogs` and `activities` are separate sibling collections: one log holds a day's priorities and reflection; its activities are queried by `workDate`. This avoids rewriting a large journal document for each timeline edit and makes task-linked activity queries possible.

### Profile: `users/{uid}`

`uid`, `displayName`, `email`, optional `photoURL`, `activeInternshipId` (nullable), `timezone`, `preferences` (`theme`: Light/Dark/System and trusted-device cache consent), optional `deletionState`, `schemaVersion`, `createdAt`, and `updatedAt`.

The profile is the source of the active internship pointer. Do not copy personal profile fields into every child record unless a query requires a bounded snapshot.

### Team workspaces: `teams/{teamId}`

Team collaboration is separate from the personal internship tree. A team stores its name, owner UID, creator, lifecycle status, and timestamps. `members/{uid}` is the authoritative membership and role record; `users/{uid}/teamMemberships/{teamId}` is a bounded discovery index. Projects and their shared tasks live below the team, not below any member's account. V1 roles are owner, admin, member, and viewer. Active team members can read projects in every status. Owners/admins manage project status; task edits and work logs are allowed only while a project is active, and viewers are read-only. Shared tasks support fixed To do, In progress, In review, and Done statuses, priority, optional due date, and an optional active team-member assignee.

Creating a team writes its team document, owner member document, and discovery index atomically. Firebase callable Functions issue hashed, expiring, single-use email invitations, accept them only for the invited verified email address, manage roles/removals, and transfer ownership. Invitation messages are queued in `mail/{mailId}` and delivered by a Firestore-triggered Firebase Function using Resend. Configure `RESEND_API_KEY` as a Firebase Functions secret, `APP_BASE_URL` as the canonical application origin, and `EMAIL_FROM` with a sender on the verified `notify.internshipos.sahanpramuditha.com` domain. Do not expose the Resend key in client code or commit it. This path does not require the Firebase Mail Extension. Task comments are immutable member-authored records; task activity is written by Functions triggers. Team members can explicitly add a work log to a shared task with a work date, optional duration, and summary. These entries are team-visible and immutable after creation. Personal journals, activities, attendance, supervisors, reports, and internship-scoped tasks remain private and are neither copied nor shared automatically. Account deletion blocks active team owners until ownership is transferred and removes membership indexes for other members.

### Internship: `users/{uid}/internships/{internshipId}`

Company and optional HTTPS logo URL; department; position; type; description; date-only start and expected end; scheduled weekdays and working hours; work arrangement; optional supervisor and university coordinator details; objectives and expectations; lifecycle status; timestamps; and a revision number. Every correction requires a reason and appends an immutable before/after audit record atomically with the update.

Lifecycle is `notStarted → active → completed → archived`. Archiving is allowed only after completion. Historical internship documents are never deleted during ordinary use.

- Creating a future internship creates a `notStarted` record.
- Starting it atomically sets its status to `active` and the profile pointer.
- Completing it atomically sets `completed`, records completion time, and clears the pointer.
- Archiving changes only a completed record to `archived`.
- Rules reject a second active record, even if a client bypasses the UI.

### Daily logs and activities

Every record has a stable document ID, `createdAt`, `updatedAt`, and `schemaVersion`; title-bearing records also maintain a normalized `searchTitle`. Records that can be removed use `deletedAt` rather than silently disappearing.

- **Daily log:** stable local `businessDate`, timezone, day priorities, accomplishments, learning, challenges, solutions, reflection, tomorrow focus, draft/published state, and revision. Create immutable snapshots on publish or an explicit version checkpoint; restoring a version creates a new revision and never rewrites history. Routine autosaves do not create a full snapshot on every write.
- **Activity:** `workDate`, normalized `searchTitle`, title, category/type, description, start/end UTC instants, timezone, optional single `taskId`, and an unplanned-work marker. A meeting is an activity type with optional participants, discussion points, decisions, action items, and follow-up date. Duration is derived from the interval, not separately added to task or attendance totals. Meaningful edits may append immutable revisions; autosaves update the working version without snapshotting every keystroke.
- **Weekly review:** week-start date, self-evaluation, accomplishments, skill reflections, next-week focus, and source record IDs.
- **Task:** normalized `searchTitle`, title, description, category, priority, start/due dates, status, source (`supervisor`, `teamMember`, `self`, or `other`), optional assigner, instructions, expected outcome, evidence references, notes, optional `parentTaskId`, bounded blocker IDs, and revision. Estimated time is stored; actual task time is derived from linked activity intervals rather than a second manually maintained total. Subtasks are limited to one level; dependency changes must pass cycle detection. Dependencies are planning warnings and do not prevent task completion.
- **Attendance day:** local business date, timezone, day type (`work`, `leave`, `holiday`, `absence`, or `nonWorkingDay`), optional leave type/note, revision, and a nullable `activeSessionId` transaction pointer. A `sessions` subcollection supports one or more shifts and overnight work. Each session stores UTC check-in/out instants, a nullable `activeBreakId`, and a `breaksCount` capped at 20; bounded `breaks` subcollections store UTC start/end instants. Check-in/out and break transitions update their pointer documents atomically. Corrections append immutable revisions with before/after values, reason, actor UID, and timestamp.
- **Skill:** name, category, current and target levels (1–5), resources, activities, evidence references, notes. Progress changes append to `progress/{eventId}`.
- **Goal:** title, description, period, deadline, status, progress, and linked skill/task/journal IDs.
- **Knowledge note:** title, body or code content, category, tags, favorite state, and related record IDs.
- **Achievement and supervisor feedback:** source record references, context/date, user-authored evidence, strengths, improvement actions, follow-up, and status. Generated suggestions are not evidence.
- **Evidence:** user-authored title and type plus an external URL or project/commit reference. File uploads are excluded from the free-first release.
- **Task series:** optional recurrence rule and template data in the internship timezone, with a finite end date or occurrence count. Generate only a bounded upcoming horizon when the planner opens; deterministic instance IDs make retries idempotent and avoid a scheduled backend job.
- **Report template:** user-selected sections and date-range defaults. Reports are generated on demand from authoritative records, not stored as trusted summaries.

Daily summaries are computed from the actual activity list: time by category, task links, unplanned activity, and reflection. They do not invent narrative or persist client-maintained totals. Optional AI-written narrative summaries remain Version 2.0 drafts requiring approval.

Keep relationships as IDs and avoid denormalized arrays that can grow without limit. Add reverse indexes only for demonstrated queries. Large text fields should have indexing disabled unless queried.

## 5. Query and cost strategy

- Paginate daily logs, activities, tasks, notes, and history with Firestore cursors; use a consistent page size (default 25).
- Scope attendance queries to a selected month and dashboard activity to a defined recent window.
- Use one-time reads for ordinary navigation. Use real-time listeners only for visible, actively changing records; unsubscribe on route exit.
- Include UID, internship ID, filter, sort, and cursor in query keys. Invalidate only affected feature queries after writes.
- Do not install a persistent TanStack Query cache. Query state is memory-only; Firestore owns its own offline cache.
- Firestore Web SDK document reads do not offer ordinary field projection. Keep documents small; create compact summaries only if measurements show a real need.
- Do not trust client-maintained analytics counters. Compute basic analytics from bounded queries; consider trusted rollups only after observing cost and consistency needs.
- Global search uses bounded prefix queries on normalized titles and tags, with a short debounce, minimum query length, and result cap per module. Full-text search inside long reflection/note bodies is module-local; a third-party full-text index is deferred unless its cost/privacy trade-off is accepted.
- Use batched writes for independent bounded operations and transactions for invariants. Avoid large batches and duplicate timestamp writes.

## 6. Caching, offline drafts, and conflict handling

### Cache ownership

- **Firestore SDK:** remote synchronization and optional persistent offline document cache.
- **TanStack Query:** in-memory request state, deduplication, stale time, and targeted invalidation.
- **IndexedDB:** journal drafts not yet safely committed to Firestore.
- **Zustand:** ephemeral UI state only; never the durable owner of user records.

Do not persist TanStack Query data separately, which would create another durable copy.

Firestore document changes are additive where practical. Every record carries a schema version; breaking changes require a tested, idempotent migration plan rather than an unbounded client-side rewrite on login.

### Device privacy

Use memory-only Firestore cache by default. A “Trust this device” opt-in may enable persistent Firestore cache at application startup. The choice must be known before Firestore initialization. Explain that cached private information may remain on a shared device after sign-out.

On sign-out or account switch, clear React Query and user-scoped UI state, stop listeners, and block rendering until the next user's identity is confirmed. Do not promise that remote security rules erase local cached data. Do not switch accounts while writes are pending without a clear flush/discard warning. Persistent-cache clearing is attempted only when safe and before Firestore reinitialization.

### Daily-log synchronization

1. Keep the daily reflection and pending activity changes in memory and persist a local draft in IndexedDB with each document's base revision.
2. After about 1.5 seconds of inactivity, compare content with the last acknowledged revision; do not write unchanged content.
3. When online, write revision-checked changes with stable activity IDs and show `Saving`, `Saved`, or an actionable error. Check conflicts independently for the daily log and each activity document.
4. When offline, retain the draft locally and show `Offline draft`; do not claim it is cloud-saved.
5. On reconnect, compare each changed document's base revision with its cloud revision. If they differ, retain both versions and ask the user to resolve the conflict; never silently overwrite. The user can restore a saved daily-log or activity checkpoint.

Firestore connectivity metadata and pending-write metadata are authoritative; `navigator.onLine` is only a hint. Other offline editing and queued mutations are enabled only after their conflict behavior is tested.

### Time accounting invariants

- Attendance measures presence/shift time after breaks; activities describe how work time was spent. Never add activity time to attendance time as if it were additional work.
- Each activity has at most one task link. A task's actual time is the sum of its non-overlapping linked activity intervals; there is no second actual-time counter.
- Activities may be outside a recorded attendance session (for example, remote work). Flag the discrepancy, but keep the two measurements separate.
- Reject or explicitly resolve overlapping activity intervals and activities that overlap recorded breaks. Unlogged time is allowed and is not inferred as a task.
- Daily summaries allocate an overnight activity/shift to the local business date on which it began. Its duration is still calculated from UTC instants.

## 7. Security, privacy, deletion, and recovery

- Require authentication and verified email for private reads/writes.
- Use `users/{uid}` ownership checks at every path; validate allowed keys, types, lengths, immutable fields, and legal state transitions.
- Enforce active internship consistency with a transaction and `getAfter` rules validation.
- Use App Check as an additional abuse control, never as a replacement for Rules. Validate in development, monitor before enforcing in production.
- Firebase web configuration is public. Do not ship service-account keys or privileged credentials.
- Store no company secrets, passwords, customer details, or restricted workplace data; repeat this guidance in the journal workflow.
- V1 evidence is metadata and user-entered external references only; the app does not proxy or expose private files. If uploads are later approved, require private UID-scoped Storage paths, Storage Rules for ownership/type/size, deletion-manifest coverage, and a separate billing/security review before enabling them.
- Rules validate each activity document but cannot reliably enforce non-overlapping intervals across an unbounded collection. The app validates overlaps for normal use; these personal logs are not authoritative payroll or attendance evidence. If cross-record enforcement becomes a trust requirement, add a trusted backend before making that claim.

### Deletion and retention

- Soft-deleted journal/task/note records remain in a user-controlled Trash until the user permanently removes them; there is no timed auto-purge in the free-first baseline.
- Account deletion requires recent authentication and an explicit confirmation; offer export before deletion.
- **Approved implementation:** use the `deleteMyAccount` callable Cloud Function. It verifies a recently authenticated, email-verified caller and exact confirmation, acquires a short-lived deletion lease, recursively removes `users/{uid}` (including nested collections), removes matching email outbox records if configured, and deletes the Firebase Authentication user last. Retry after partial completion is safe; never report success unless the callable confirms completion.
- This trusted-backend approach requires a billing-enabled Firebase plan when deployed. Local development and tests use the Functions Emulator. Any newly added private collection remains covered by recursive deletion and must be included in export completeness and deletion tests.

### Export and backup

Provide user-triggered JSON export as the canonical recovery format and CSV for suitable tabular records. Include schema version and export time; sanitize CSV cells against formula injection. Generate from paginated records, show partial-failure errors, and remind users that downloaded exports contain private information.

Exports are not automatic backups. Automatic Firebase exports/storage backups are outside the no-mandatory-paid-services baseline; do not promise recovery beyond user exports and Firebase's own service guarantees.

## 8. Dates, durations, and attendance calculations

- Store internship start/end as date-only strings; store check-in/out and edit times as UTC instants.
- Use the user's selected IANA timezone for display and attendance-day boundaries.
- Convert entered local wall times through a timezone-aware library; require a clear resolution for daylight-saving gaps or ambiguous repeated times.
- Internship elapsed progress counts scheduled weekdays from start through today, bounded by the planned date range. Show attended days separately from elapsed scheduled days.
- Permit an attendance session to cross midnight and group it under the local date of check-in. A workday may include more than one session.
- Attendance duration is the sum of shift intervals minus recorded breaks. Store weekends/holidays/leave explicitly; do not infer public holidays from a third-party calendar.
- Activity duration is `endAt - startAt`; reject end-before-start, overlapping activities, and intervals overlapping breaks. Show activity time separately from attendance time and task time.
- Manual correction requires a reason and immutable audit revision. Do not overwrite the original values.

## 9. UX, quality, and release criteria

- Responsive desktop/tablet/mobile layouts; keyboard-accessible controls and WCAG 2.2 AA target.
- Consistent design tokens, useful empty/loading/error states, retry paths, destructive confirmations, and visible offline/save/sync status.
- No placeholder control may imply an unimplemented feature works.
- Core workflows work without AI, file uploads, or WebGL.
- Target dashboard initial load under approximately 3 seconds on a reasonable connection; paginate long records and inspect slow-mobile performance.
- Verify authorization, concurrent internship transitions, account deletion resumption, export completeness, autosave conflicts, mobile layouts, and accessibility before release.
- Monitor Firebase quotas and App Check. Do not enable billing without explicit budget review.
