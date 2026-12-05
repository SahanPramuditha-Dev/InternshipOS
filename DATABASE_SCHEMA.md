# InternshipOS Database Schema

**Status:** Authentication, internships, notifications, productivity records, attendance, dashboard records, Skills & Learning V1, and the internship workspace's objectives, responsibilities, contacts, milestones, schedule notes, and reviews are implemented. Cross-module reports, portfolio reuse, portable attachment export, and remaining paths below are follow-up work.

## Rules for all private records

- Root every user record beneath `users/{uid}`.
- Authorize every path against `request.auth.uid == uid` and a verified email.
- Validate allowed fields, types, lengths, immutable fields, timestamps, and state transitions in Firestore Rules.
- Keep histories in subcollections, not growing arrays.
- Store local calendar dates as `YYYY-MM-DD`; store instants as UTC timestamps and retain the IANA timezone needed to interpret entered wall time.
- Add `schemaVersion`, `createdAt`, and `updatedAt` to new records. Add `searchTitle` only where bounded title search requires it.
- Paginate records with stable cursors and include the user and filter context in query keys.

## Current collections

```text
users/{uid}
  internships/{internshipId}
    revisions/{revisionId}
    objectives/{objectiveId}
    responsibilities/{responsibilityId}
    contacts/{contactId}
    milestones/{milestoneId}
    scheduleExceptions/{exceptionId}
    reviews/{reviewId}
    dailyLogs/{businessDate}
      revisions/{revisionId}
    activities/{activityId}
      revisions/{revisionId}
    tasks/{taskId}
    attendanceDays/{businessDate}
      sessions/{sessionId}
      revisions/{revisionId}
    skills/{skillId}
      assessments/{assessmentId}
      evidence/{evidenceId}
    learningActivities/{activityId}
    learningPaths/{learningPathId}
    weeklyReviews/{weekStart}
    dailyFocus/{businessDate}
    goals/{goalId}
    events/{eventId}
    feedback/{feedbackId}
  notifications/{notificationId}
  notificationPreferences/current
  notificationState/summary
  notificationCounterEvents/{eventId}
```

### `users/{uid}`

Current fields include `uid`, `displayName`, `email`, nullable `activeInternshipId`, optional `timezone`, `preferences` (`theme`, `trustedDeviceCache`), optional `schemaVersion`/`photoURL`, and creation/update timestamps.

### `users/{uid}/internships/{internshipId}`

Current fields include company, logo URL, position, department, location, type, start/end date, the preserved original planned end date, actual completion date (distinct from the completion audit timestamp), scheduled weekdays, planned hours/day, daily start/end times, break duration, internship timezone, work arrangement, supervisor/coordinator contact maps, legacy objectives text, description, status, revision, completion time, and timestamps. Older records default missing schedule fields from the profile timezone and standard work hours until saved.

Status transitions are `notStarted -> active -> completed -> archived`, with `notStarted -> cancelled` for a planned placement that will not begin. The user profile stores the active internship pointer. The client uses Firestore transactions; Rules validate consistency and reject a second active internship.

### `revisions/{revisionId}`

Internship corrections and lifecycle transitions create immutable records with a monotonically increasing revision, actor UID, reason, before/after values, and server timestamp. Rules deny update/delete.

### Notifications

- `notifications/{notificationId}` contains server-created records with `userId`, category/type, title/message, priority, server `createdAt`, nullable `readAt`/`archivedAt`, 90-day `expiresAt`, related entity identifiers, and a same-origin `actionUrl`.
- Client creation is denied. Owners may read, update only read/archive timestamps using server timestamps, and delete their own notification records.
- `notificationPreferences/current` stores validated category/channel toggles, quiet hours, digest timing, working days, advance intervals, preferred time, master state, and update timestamp. Email opt-in is accepted; browser push remains disabled. Timezone remains on the user profile.
- `notificationState/summary` is a server-maintained unread counter and is read-only to clients.
- `notificationCounterEvents/{eventId}` is an idempotency ledger for at-least-once Firestore triggers; it is server-only and has a 90-day TTL.
- The current trusted generator creates internship-start and internship-completion notifications. The counter trigger processes created/read/archived/deleted state transitions idempotently.
- When `EMAIL_DELIVERY_ENABLED` is true and the user opted in, the trusted lifecycle trigger writes an idempotent `mail/{documentId}` record for Firebase Trigger Email. It contains `notificationUserId`, `notificationId`, verified-auth `to`, `message.subject`, `message.text`, `createdAt`, and a 30-day `expiresAt`; the extension adds delivery status. Client Rules deny access to this collection, account deletion removes matching outbox records, and Firestore TTL must be enabled for `mail.expiresAt`.
- `EMAIL_DELIVERY_ENABLED` defaults to false. Enable it only after the Trigger Email extension is installed and SMTP is configured; the matching `VITE_EMAIL_DELIVERY_ENABLED` build flag controls whether the email preference is available in the UI.
- Firestore TTL for `notifications.expiresAt` and `notificationCounterEvents.expiresAt` must be deployed/enabled. TTL deletion is asynchronous and is not guaranteed at the exact expiration instant.

## Remaining planned schema

Introduce remaining records only with their feature, Rules, tests, export, and deletion verification:

```text
users/{uid}
  internships/{internshipId}
    notes/{noteId}
    achievements/{achievementId}
    evidence/{evidenceId}
```

The `dailyLogs` document stores priorities, learning, challenges/solutions, reflection, tomorrow focus, local business date, timezone, draft/published state, and revision. `activities` are separate documents queried by `workDate`; each stores title/category/description, UTC start/end, timezone, optional single `taskId`, unplanned marker, and revision. Duration is calculated from the interval, never persisted as a second source of truth.

Attendance records belong to `attendanceDays` and sessions; they are not activity records. Attendance duration is session time less breaks. Tasks derive actual time from linked activities. Never add attendance and activity duration together as separate productivity totals.

### Dashboard records

- `objectives/{objectiveId}` stores title, description, category, priority, start/target dates, independent status/progress, and bounded references to skills, goals, tasks, and journal dates.
- `responsibilities/{responsibilityId}` stores expected work scope and outcome, start date, status, category, and bounded task references.
- `contacts/{contactId}` stores optional mentor/team contacts; the supervisor and university coordinator remain on the internship identity record.
- `milestones/{milestoneId}` stores manually added project/review milestones and an optional link to an existing goal. Existing journal, task, attendance, and feedback records are linked, not copied.
- `scheduleExceptions/{exceptionId}` stores planned holiday, leave, non-working-day, or one-off working-day notes. It does not duplicate or modify actual attendance records.
- `reviews/{reviewId}` stores dated supervisor or university check-ins, comments, next steps, and bounded goal references.
- `skills/{skillId}` stores the skill name, starting/current/target levels (0–5), optional last assessment date, revision, schema version, and timestamps. Completing a task or learning activity never changes proficiency automatically.
- Skill records also store category, description, learning status, last practice date, archive state, and linked-evidence count. `assessments/{assessmentId}` is append-only and stores prior/current/target self-assessed levels, reason, confidence, date, and optional evidence references.
- `evidence/{evidenceId}` stores metadata and links to original records rather than copying them. Private optional attachments use Firebase Storage at `users/{uid}/internships/{internshipId}/skillEvidence/{skillId}/{generatedFileName}`; Storage Rules require a verified owner, safe MIME type, and at most 10 MiB.
- `learningActivities/{activityId}` stores a learning session, skill and optional roadmap references, date, duration, resource, takeaways, application, and linked task/journal identifiers. Activities update last-practised dates but never proficiency.
- `learningPaths/{learningPathId}` stores objectives, skill links, resources, target date, milestones, completion criteria, status, and a revision. Milestones remain embedded within this bounded record.
- `goals/{goalId}` stores a title, description, optional target date, lifecycle status, and up to 20 milestones.
- `dailyFocus/{businessDate}` stores up to 10 selected task IDs for that local date. Selecting a focus task does not change its due date.
- `weeklyReviews/{weekStart}` stores accomplishments, learning, challenges, next-week improvement, and optional links to journal dates, goals, and skills. Saves use revision checks.
- `events/{eventId}` stores a title, local date, and type (`meeting`, `report`, `evaluation`, or `reminder`).
- `feedback/{feedbackId}` stores the feedback date, author, and comment. Feedback is append-only from the client.
- Dashboard list queries are bounded: up to 50 skills/goals, 100 task records, 200 activity records per queried date range, 31 date-scoped daily/attendance records, and a 35-day activity heatmap. A historical custom range and the current heatmap use separate activity queries; capped results must be labeled partial rather than represented as complete totals.
- Skills are paginated by 50; learning activities by 25, with date-filtered ranges and a 200-item cap for Calendar. Learning paths, assessments, and evidence are bounded to 50 records per query.

## Query/index policy

- Current internship listing is paginated by descending `startDate` with page size 25.
- Notification history is paginated in 25-record pages; the unread indicator listens to one summary document rather than loading the history.
- `firestore.indexes.json` contains notification, activity, check-in, skill, learning-activity, and task reminder indexes plus TTL field overrides; validate them against emulator and production queries before deployment.
- Add a composite index only alongside a real bounded query and test it in the emulator.
- Disable indexing on large unqueried narrative fields where appropriate.
- Do not query entire history for a dashboard; define a range and result cap.

## Migrations, export, and deletion

- Breaking schema changes require a tested, idempotent migration, not an unbounded login-time rewrite.
- Account exports support JSON or field-per-row CSV and select only the requested sections. Internship identity is included as context when an internship section is selected. Storage file bytes are not bundled; evidence metadata and storage paths are.
- `deleteMyInternship` requires a verified, recently authenticated owner and an exact confirmation phrase. It recursively removes one internship subtree, its related notifications and queued notification email, its Storage prefix, and clears the profile's active pointer if necessary.
- `resetMyWorkspaceData` requires a verified, recently authenticated owner and an exact confirmation phrase. It removes all internship subtrees, notifications, notification preferences, queued notification emails, and internship Storage files while preserving Firebase Auth, the user profile, legal acceptances, and server-maintained notification counters.
- `deleteMyAccount` removes UID-scoped Storage objects when a bucket is configured, then recursively deletes `users/{uid}` before Auth deletion. Verify all destructive operations with the emulator and a disposable production account before release.
- Export contains attachment metadata and storage paths, not file bytes; portable attachment export remains unimplemented.
