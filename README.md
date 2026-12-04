# InternshipOS

InternshipOS is a private, personal internship workspace. The application is being built phase by phase using React, TypeScript, Vite, Firebase Authentication, and Cloud Firestore.

## Requirements

- Node.js 24 LTS (or a newer supported LTS)
- npm
- Java for Firebase Emulator Suite tests
- Firebase CLI for emulator and deployment commands

## Local setup

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
```

The public Firebase Web App settings belong in `.env.local` as `VITE_FIREBASE_*`. They are not privileged secrets; Firestore Rules and App Check protect backend access. Never put service-account credentials or private API keys in Vite environment variables.

The app remains in a clear setup state until all required Firebase settings are provided. The current workspace supports email/password registration and sign-in, email verification, password reset, Google sign-in, user profile/timezone settings, internship create/edit/history with atomic lifecycle transitions, account data export, and securely confirmed account deletion.

Enable Email/Password and Google providers in Firebase Authentication before using those sign-in methods. Private Firestore access requires a verified email. Account deletion uses a callable Cloud Function, requires recent reauthentication, removes the user's Firestore records and email outbox records, then deletes their Firebase Authentication account. The callable requires a billing-enabled Firebase plan when deployed; local use is available through the Functions Emulator. Deploy it with `firebase deploy --only functions`.

For local browser tests, `npm run test:e2e` builds the function and starts the Auth, Firestore, and Functions emulators automatically. For interactive development, set `VITE_USE_FIREBASE_EMULATORS=true` and run `npm run emulators` in a separate terminal. Account export currently includes the profile, internships, and internship correction history; extend it alongside future modules.

The daily work log, tasks, attendance, and remaining Version 1 modules have not been implemented yet. Do not treat the current internship setup screen as a complete internship management product.

## Commands

```powershell
npm run dev
npm run typecheck
npm test
npm run build
npm run test:rules
npm run test:e2e
npm run emulators
```

Install the Firebase CLI globally to run emulator commands:

```powershell
npm install --global firebase-tools
```

The Playwright browser may need to be installed once with `npx playwright install chromium`.

## Project audit and architecture

- [Implementation audit](./IMPLEMENTATION_AUDIT.md)
- [Implementation roadmap](./IMPLEMENTATION_ROADMAP.md)
- [Architecture](./ARCHITECTURE.md)
- [Database schema](./DATABASE_SCHEMA.md)
- [Security baseline](./SECURITY.md)
- [Testing strategy and baseline](./TESTING.md)
- [Deployment guide](./DEPLOYMENT.md)
- [Release checklist](./RELEASE_CHECKLIST.md)
- [Technical specification](./docs/technical-specification.md)
- [Earlier implementation plan](./docs/implementation-plan.md)
- [ADR-0001: React and TypeScript](./docs/decisions/ADR-0001-frontend.md)
- [ADR-0002: cache and synchronization](./docs/decisions/ADR-0002-cache-and-sync.md)

The authentication and internship foundation is implemented, but the complete system is not production-ready. Follow the current roadmap and release checklist; the older implementation plan is retained as historical sequencing.

The recommended production host is Cloudflare Pages, built from `npm run build` with `dist` as the output directory. Firebase Hosting can be used instead if preferred; the Firebase configuration in this repository is for Firestore Rules, indexes, and local emulators.
