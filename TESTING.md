# InternshipOS Testing Strategy and Baseline

## Current test commands

```powershell
npm run typecheck
npm test
npm run build
npm run test:rules
npm run build:functions
npm run test:functions
npm run test:e2e
npm audit --omit=dev
npm --prefix functions audit
```

`npm run test:rules` uses the Firestore Emulator. `npm run test:e2e` builds the Functions package, starts Auth/Firestore/Functions emulators, then runs Playwright. The local Functions package targets Node.js 22; the audit machine used Node.js 24 and the emulator warned that it was using the host runtime. Verify the supported Node 22 runtime in CI/deployment.

## Verified baseline (2026-12-04)

| Command | Result |
|---|---|
| `npm test` | 9 tests passed across 3 files |
| `npm run build` | Typecheck and production Vite build passed; one bundle chunk exceeded the 500 kB warning threshold |
| `npm run build:functions` | TypeScript build passed |
| `npm run test:rules` | 4 Firestore Rules emulator tests passed |
| `npm run test:e2e` | 4 Playwright tests passed using Auth, Firestore, and Functions emulators |
| `npm audit --omit=dev` | 0 vulnerabilities reported |
| `npm --prefix functions audit` | 0 vulnerabilities reported |

The browser suite covers auth entry, mobile auth overflow, theme persistence/system/reduced motion, verified email and internship lifecycle, export download, account deletion, and rejection of sign-in after deletion.

## App Check follow-up verification

- `npm test`: 12 tests passed across 4 files, including production site-key validation and development-mode behavior.
- `npm run build`: TypeScript check and production Vite build passed. The existing large-chunk warning remains (~584 kB).
- `npm run test:e2e`: Functions build passed, but the emulator command could not start because port 8085 was already occupied by a Firestore emulator for this project; Playwright tests did not run in this attempt. The existing process was left untouched.
- Production Firebase Console provider registration, monitoring, and enforcement were not exercised; these remain deployment gates.

## Notification implementation verification

The notification changes add focused preference/email outbox tests and Firestore Rules tests for owner isolation, client-create denial, read/archive restrictions, email opt-in, push denial, and preference validation. The browser suite covers actual internship lifecycle notifications, mark-all and individual read state, unread counter synchronization, archive/delete behavior, preference persistence, and export.

Latest verification:

- `npm test`: 24 tests passed across 8 files.
- `npm run build`: TypeScript check and production Vite build passed; the existing large-chunk warning remains (~584 kB).
- `npm run build:functions`: TypeScript build passed.
- `npm run test:rules`: 7 Firestore Rules emulator tests passed.
- Targeted notification Playwright workflow: passed with Auth, Firestore, and Functions emulators, including the expanded lifecycle, preferences, delete, export, and account deletion checks.
- Targeted productivity Playwright workflow: passed on isolated emulator ports, covering real task, journal/activity, attendance, restore, export, and deletion flows.
- Combined suite runs are sensitive to shared emulator ports in this workspace. The notification and productivity workflows pass in isolated runs; the remaining standard-suite issue is stale/shared emulator process contention, not application assertions.

Notification-list queries are invalidated when the unread summary changes, coalescing rapid count updates to avoid stale cached history and unnecessary repeated reads. Email outbox payload construction and deduplication are unit-tested; actual SMTP delivery is not tested because the Firebase Trigger Email extension and SMTP credentials are deployment configuration. Firebase Functions email delivery is off by default in the emulator.

## Phase 0 CI and evidence verification

Repository CI was added at `.github/workflows/ci.yml` with separate application and Firebase emulator jobs:

- Application job: Node.js 24, root dependencies, Functions dependencies, typecheck, unit tests, application build, Functions build, and dependency audits.
- Emulator job: Node.js 24, Java 21, Firebase CLI, Chromium, Firestore Rules tests, and Playwright emulator tests.
- `.nvmrc` and the root `package.json` engines record Node.js 24 as the application development baseline.
- Functions continue to declare Node.js 22 as their deployment runtime; CI Functions build results must be checked against this runtime in deployment.

Latest local verification after the CI addition:

- `npm test`: 24 tests passed across 8 files.
- `npm run build`: typecheck and production build passed; the existing 583 kB chunk warning remains.
- `npm run build:functions`: passed.
- `npm run test:rules`: 7 Rules emulator tests passed.
- `npm run test:e2e`: 4 of 5 Playwright tests passed. The productivity dashboard test failed because the actual activity-chart heading was not present.

## Remaining release-hardening gaps

- Offline queue unit tests cover persistence, deduplication, and removal. App-level reconnect/retry, concurrent edits, and account-switch isolation still need integration coverage.
- Attendance service tests cover DST gap/ambiguity, midnight conversion, overnight sessions, leave/overtime persistence, and stale-revision rejection. Full Firestore transaction coverage for manual add/correction, overlap, break, and day-boundary behavior remains needed.
- Leave/overtime status persistence is covered at the service boundary, and Rules emulator tests cover owner isolation, validation, and status updates. Complete UI workflow coverage remains needed.
- Functions tests cover quiet-hours time-window behavior and task reminder resolution rules. Emulator tests still need to exercise scheduled reminder creation, quiet-hour suppression, and archival after completion/cancellation.
- No automated axe/WCAG, mobile visual-regression, keyboard-only, screen-reader, browser-console, Lighthouse, or performance-budget checks exist.
- CI workflow exists for build, unit, Rules, Functions, and browser tests, but hosted execution is not yet evidenced and automated dependency updates are not configured.
- No production Firebase integration tests or deploy/rollback rehearsal exists. Console-only App Check enforcement, TTL activation, scheduler/Pub/Sub delivery, backups, restore, and Storage cleanup require production-like evidence.

## Release-hardening verification (2026-12-05)

| Command | Result |
|---|---|
| `npm test` | 123 tests passed across 33 files |
| `npm run test:functions` | Functions TypeScript build and 5 scheduling tests passed |
| `npm run build` | Typecheck and production Vite build passed; existing >500 kB chunk warning remains |
| `npm run test:rules` | 14 Firestore/Storage Rules emulator tests passed, including leave/overtime owner boundaries, validation, and status updates |

These are local test results, not evidence of production Firebase deployment, Cloud Scheduler/Pub/Sub delivery, TTL activation, App Check enforcement, backup restoration, or Storage cleanup.

## Required gate per feature

1. Pure domain tests for calculations, dates/timezones, validation, and transitions.
2. Component tests for form validation, loading/empty/error/retry/saving states, and keyboard semantics.
3. Emulator tests for owner isolation, field validation, concurrency, immutable history, and failure/retry behavior.
4. Playwright end-to-end coverage of the user-visible workflow, including a mobile viewport and real emulator persistence.
5. Verify the workflow uses actual records, is paginated/bounded, and does not report local draft state as cloud-saved.

## Repository verification (2026-12-06)

The following checks were run against the current worktree:

| Command | Result |
|---|---|
| `npm test` | 152 tests passed across 38 files |
| `npm run build` | Typecheck and production Vite build passed; a generated chunk is 583.49 kB and still exceeds Vite's 500 kB warning threshold |
| `npm run test:functions` | Functions TypeScript build and 8 tests passed |
| `npm audit --omit=dev` | 0 vulnerabilities reported |
| `npm --prefix functions audit` | 0 vulnerabilities reported |

Rules emulator and Playwright results are intentionally recorded separately after they are run; a port already occupied by an existing local Firestore emulator must not be stopped or reused destructively.

## Phase 5 acceptance

- Run all commands above in CI with documented supported Node and Java versions.
- Add accessibility and keyboard checks, desktop/tablet/mobile layout checks, and browser console/network failure checks.
- Profile the large bundle, lazy-load large feature modules, and establish a measured performance budget.
- Test export/deletion completeness, account switching, offline recovery, conflict handling, and production Rules/App Check before release.
