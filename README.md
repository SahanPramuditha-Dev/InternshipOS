# InternshipOS

InternshipOS is a personal internship workspace for managing day-to-day work and tracking internship progress. It uses React, TypeScript, Vite, Firebase Authentication, Cloud Firestore, Firebase Storage, and Cloud Functions.

## Features

- Email/password and Google sign-in, email verification, profile setup, and timezone preferences.
- Internship setup, lifecycle management, history, and workspace records.
- Firebase-backed dashboard, daily journal, tasks, attendance, calendar, goals and milestones, and Skills & Learning.
- Reports, notification preferences and history, privacy controls, and account data export.
- Confirmed account, internship, and workspace deletion through callable Cloud Functions.
- Optional private evidence attachments in Firebase Storage.

Knowledge Vault and Achievements are development placeholders, not production workflows. Email delivery and production Firebase integrations require the deployment configuration described in [DEPLOYMENT.md](./DEPLOYMENT.md). The project is not yet production-ready; see [RELEASE_CHECKLIST.md](./RELEASE_CHECKLIST.md).

## Requirements

- Node.js 24 for the frontend and local development.
- Node.js 22 for deploying Firebase Functions.
- npm, Java 21 for Firebase Emulator Suite tests, and Firebase CLI for emulator/deployment commands.
- A Firebase project for hosted use. Local emulator workflows use the `demo-internshipos` project ID.

## Setup

```powershell
npm ci
npm ci --prefix functions
Copy-Item .env.example .env.local
```

Set the public Firebase Web App values in `.env.local`. The Firebase client shows a setup state until the required values are present. Firebase Web App settings are public identifiers, not privileged credentials. Never place service-account keys, SMTP credentials, or other private secrets in Vite environment variables.

```dotenv
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_APP_ID=
VITE_FIREBASE_MEASUREMENT_ID=
VITE_FIREBASE_APPCHECK_SITE_KEY=
VITE_USE_FIREBASE_EMULATORS=false
VITE_EMAIL_DELIVERY_ENABLED=false
```

For emulator-backed development, set `VITE_USE_FIREBASE_EMULATORS=true` in `.env.local`, then start the services in one terminal and the app in another:

```powershell
npm run emulators
npm run dev
```

The emulator suite requires Java and the Firebase CLI. Playwright also requires Chromium; install it with `npx playwright install chromium` if it is not already available.

Email delivery is disabled by default. To enable it, configure the Firebase Trigger Email extension and server-side SMTP settings, set `EMAIL_DELIVERY_ENABLED` in the Functions environment, and build the frontend with `VITE_EMAIL_DELIVERY_ENABLED=true`. See [functions/.env.example](./functions/.env.example) and [DEPLOYMENT.md](./DEPLOYMENT.md); do not commit local environment files.

## Commands

```powershell
npm run dev
npm run typecheck
npm test
npm run build
npm run build:functions
npm run test:functions
npm run test:rules
npm run test:e2e
```

`npm run test:rules` runs Firestore and Storage Rules tests in emulators. `npm run test:e2e` builds the Functions package, starts Auth/Firestore/Storage/Functions emulators, and runs Playwright. Avoid running multiple emulator suites concurrently on the same ports.

## Documentation

- [Architecture](./ARCHITECTURE.md)
- [Database schema](./DATABASE_SCHEMA.md)
- [Security baseline](./SECURITY.md)
- [Testing strategy and results](./TESTING.md)
- [Deployment guide](./DEPLOYMENT.md)
- [Release checklist](./RELEASE_CHECKLIST.md)
- [Implementation audit](./IMPLEMENTATION_AUDIT.md)
- [Implementation roadmap](./IMPLEMENTATION_ROADMAP.md)
- [Technical specification](./docs/technical-specification.md)
- [UI/UX design system](./docs/ui-ux-design-system.md)
- [Architecture decisions](./docs/decisions/)

## Deployment

Cloudflare Workers Static Assets is the recommended frontend host; `wrangler.jsonc` serves the production `dist/` build with SPA routing. Firebase configuration also defines Hosting, Firestore, Storage, Functions, and emulator settings. Verify the Firebase project and deployment plan before deploying; never deploy against a project selected only by local Firebase configuration.
