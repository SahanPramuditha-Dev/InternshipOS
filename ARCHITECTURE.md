# InternshipOS Architecture

**Architecture status:** Foundation implemented; feature architecture is planned and should be introduced incrementally with shipped modules.  
**Product model:** Independent personal workspaces; no employer/team shared workspace.

## Current runtime

- React 19, TypeScript strict mode, Vite 8, Tailwind CSS 4.
- React Router exposes `/` for the workspace, `/notifications` and `/settings/notifications` for authenticated notification workflows, and a development-only `/design-review` route.
- `AppProviders` owns a shared TanStack Query client. Defaults are 60-second query stale time, five-minute garbage collection, one query retry, no focus refetch, and no mutation retry.
- `AuthProvider` observes Firebase Authentication and gates private profile initialization on verified email.
- `ThemeProvider` resolves Light/Dark/System and syncs theme preference for authenticated profiles.
- Firebase modular SDK initialization is lazy. Authentication, Firestore, and Functions emulators are connected in local development when configured.
- The production workspace is an internship management page. The visual dashboard/journal/tasks/attendance gallery is development-only and does not persist data.
- Firebase Functions contain the account-deletion callable and notification lifecycle/unread-counter triggers.

## Existing source boundaries

```text
src/
  app/                 providers and theme
  features/
    account/           current-schema export and deletion client
    auth/              auth actions, provider, profile
    design-review/     development-only illustrative gallery
    internship/        internship persistence and workday calculation
    notifications/     paginated center, preferences, unread summary, in-app lifecycle records
    workspace/         current shell and internship UI
  lib/firebase/        lazy Firebase client
  pages/               not-found page
functions/src/         trusted account-deletion operation
```

Notification records are rooted under `users/{uid}`. Trusted Firestore triggers create notifications for internship start/completion and maintain a transactional unread counter with event-ID idempotency. Client Rules deny notification creation and counter writes, and allow only owner state changes for read/archive timestamps. An opted-in, verified user can receive lifecycle email through Firebase Trigger Email when both email-delivery flags are explicitly enabled and the extension is configured; it is disabled by default and has not been tested against SMTP. Scheduled reminders and push delivery are not active; task, attendance, journal, meeting, and goal event generators must be added with their source modules.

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
- **Cloud Functions:** trusted operations such as account deletion; validate caller identity and input at the boundary.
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

- Cloudflare Pages is the recommended static frontend host; Firebase remains the authentication/data backend.
- `deleteMyAccount` is a Firebase Functions v2 callable in `us-central1`, Node.js 22. Deployment requires a billing-enabled Firebase plan.
- There is no production deployment, CI workflow, App Check enforcement, Storage workflow, monitoring, or backup automation configured at audit time.
- See [DEPLOYMENT.md](./DEPLOYMENT.md), [SECURITY.md](./SECURITY.md), and [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md).
