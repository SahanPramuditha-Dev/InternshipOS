# InternshipOS Architecture

**Architecture status:** Core internship and productivity workflows are implemented; production hardening and additional modules remain.
**Product model:** Independent personal workspaces; no employer/team shared workspace.

## Current runtime

- React 19, TypeScript strict mode, Vite 8, Tailwind CSS 4.
- React Router exposes authenticated internship, dashboard, journal, tasks, goals, calendar, skills, attendance, reports, notification, and privacy workflows. Knowledge and Achievements are explicitly marked development-only; `/design-review` is available only in development builds.
- `AppProviders` owns a shared TanStack Query client. Defaults are 60-second query stale time, five-minute garbage collection, one query retry, no focus refetch, and no mutation retry.
- `AuthProvider` observes Firebase Authentication and gates private profile initialization on verified email.
- `ThemeProvider` resolves Light/Dark/System and syncs theme preference for authenticated profiles.
- Firebase modular SDK initialization is lazy. Authentication, Firestore, Functions, and Storage emulators are connected in local development when configured.
- Firebase-backed modules cover internship management, dashboard, daily journal, tasks, attendance, calendar, goals, Skills & Learning, reports, and notifications. The design-review gallery uses illustrative in-memory data and is not included in production builds.
- Firebase Functions provide account/workspace/internship deletion, scheduled overdue-task/missing-checkout/journal reminders, internship lifecycle notifications, task-reminder resolution, and the notification unread counter.

## Existing source boundaries

```text
src/
  app/                 providers and theme
  features/
    account/           current-schema export, reports, and deletion client
    auth/              auth actions, provider, profile
    development/       explicitly marked placeholder routes
    design-review/     development-only illustrative gallery
    internship/        internship persistence and workday calculation
    notifications/     paginated center, preferences, reminders, unread summary, lifecycle records
    productivity/      dashboard, journal, tasks, attendance, calendar, goals, and skills
    reports/           data-backed summaries and export/print views
    workspace/         internship UI and shared workspace context
  lib/firebase/        lazy Firebase client
  pages/               not-found page
functions/src/         trusted account operations and notification automation
```

Notification records are rooted under `users/{uid}`. Trusted Firestore triggers create internship lifecycle notifications and maintain a transactional unread counter with event-ID idempotency. Scheduled Functions create overdue-task, missing-attendance-checkout, and daily-journal reminders; task reminders are resolved when the task is completed, cancelled, or deleted. Client Rules deny notification creation and counter writes, and allow only owner state changes for read/archive timestamps. An opted-in, verified user can receive lifecycle email through Firebase Trigger Email when both email-delivery flags are explicitly enabled and the extension is configured. Email delivery remains disabled by default and SMTP delivery has not been verified. Browser push and notification digests are not implemented.

`WorkspacePage.tsx` currently combines shell, profile and internship queries, forms, status transitions, export, and deletion UI. Avoid expanding it with additional modules. Introduce feature routes and service/domain boundaries as workflows ship rather than undertaking an unrelated rewrite.

## Target feature flow

```mermaid
flowchart LR
  Browser[React routes and accessible UI] --> Feature[Feature page and hooks]
  Feature --> Domain[Typed validation and domain rules]
  Feature --> Query[TanStack Query memory cache]
  Domain --> Service[Feature service]
  Service --> Firebase[Firebase Web SDK]
  Firebase --> Auth[Firebase Authentication]
  Firebase --> Rules[Firestore Security Rules]
  Rules --> Store[Cloud Firestore]
  Feature --> Drafts[UID-scoped IndexedDB journal drafts]
  Trusted[Cloud Functions] --> Admin[Firebase Admin SDK]
  Admin --> Store
  Admin --> Auth
```

## Responsibilities

- **Pages/layout:** route composition, navigation, responsive state, focus management.
- **Shared UI:** semantic controls, theme-aware variants, loading/empty/error/sync state.
- **Feature hooks:** compose query/mutation lifecycle and targeted invalidation.
- **Domain modules:** pure date/time calculations, interval validation, workflow state transitions, and derived metrics.
- **Feature services:** runtime validation and bounded reads/writes; no UI behavior.
- **Firebase client:** lazy SDK setup and emulator wiring.
- **Security Rules:** authoritative user ownership and document shape/state validation.
- **Cloud Functions:** trusted account operations and notification automation; validate caller identity and input at the boundary.
- **TanStack Query:** transient request state only. It is not a durable offline store.
- **IndexedDB:** only explicit, UID-scoped unsynchronized journal drafts. Do not duplicate the whole Firestore cache there.

## Routing and module growth

Keep the authenticated workspace shell shared while routes grow. Add a route only with a real data-backed workflow and its loading, empty, validation, network, offline, and conflict states. Lazy-load large modules and charts. Unimplemented destinations remain absent.

Proposed feature boundaries:

```text
src/features/
  auth/
  account/
  internship/
  dashboard/
  journal/
  tasks/
  attendance/
  skills/
  goals/
  knowledge/
  meetings/
  portfolio/
  reports/
  search/
  settings/
src/components/{layout,shared,ui}/
src/domain/
src/lib/{firebase,query,storage}/
```

No broad state library is required yet. Add Zustand only if real cross-route ephemeral state cannot remain local to the shell. Add Radix primitives, React Hook Form, Zod, Recharts, Tiptap, Motion, and storage tooling only with the feature that uses them.

## Data flow and consistency

- All private Firestore records are under `users/{uid}` and, where appropriate, under an internship ID.
- Use UID, internship ID, date/range, filters, sort, and cursor in query keys.
- Use one-time reads for ordinary navigation; listeners only for visible, actively changing records.
- Paginate growing collections; dashboard aggregations use bounded periods and source records.
- Use transactions for lifecycle/revision checks, batch only bounded independent writes, and avoid client-maintained analytics counters.
- Activity time, attendance time, and task time remain distinct. Task actual time derives from linked activity intervals.
- Every persistent workflow must define export and account-deletion behavior before it is considered complete.

## Operational architecture decisions

- Cloudflare Workers Static Assets is the recommended frontend host; Firebase remains the authentication/data backend.
- Firebase Functions v2 callables and scheduled triggers run in `us-central1` on Node.js 22. Deployment requires a billing-enabled Firebase plan.
- CI is configured, but hosted CI execution, production deployment, App Check enforcement, monitoring, budget alerts, and backup automation have not been verified.
- Storage Rules and optional private evidence attachments are implemented; production bucket configuration, deployment, and deletion verification remain release gates.
- See [DEPLOYMENT.md](./DEPLOYMENT.md), [SECURITY.md](./SECURITY.md), and [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md).
