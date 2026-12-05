# InternshipOS Deployment Guide

**Status:** Deployment targets are recommendations only. No production Firebase or hosting deployment was verified during the audit.

## Environments

Maintain distinct Firebase development/emulator and production projects. Do not copy production data into emulator tests. Keep `.env.local` local and use the hosting provider's environment-variable store for public `VITE_FIREBASE_*` configuration. Firebase Web App settings are public; service-account credentials and private keys must never be embedded in the frontend.

Root app requirements: Node.js 24 LTS (per README), npm, Java for Firebase Emulator Suite, and Firebase CLI. Functions package targets Node.js 22. CI must validate the exact runtimes rather than relying on a host-version fallback.

## Local setup

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
```

For emulator-backed development, set `VITE_USE_FIREBASE_EMULATORS=true` in the local environment and run:

```powershell
npm run emulators
```

Browser tests start their own Auth, Firestore, and Functions emulators. Avoid running multiple emulator suites against the same configured ports concurrently.

## Frontend hosting

Recommended static hosting is Cloudflare Workers Builds with Workers Static Assets:

- Connect the GitHub repository to a Worker. Keep the Worker name synchronized with the `name` in [wrangler.jsonc](./wrangler.jsonc).
- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`
- The Wrangler config serves `dist/` and falls back to `index.html` for SPA routes.
- Set the production `VITE_FIREBASE_*` client values and `VITE_FIREBASE_APPCHECK_SITE_KEY` in Workers Builds variables. These are public client values; never put service-account credentials, reCAPTCHA secrets, or other private keys in Vite variables.
- `.nvmrc` selects Node.js 24 for the build.
- Enable `workers.dev` for a public preview, or add a custom domain after the production-readiness checks.
- Configure CSP and other response headers after reviewing the inline theme bootstrap in `index.html`; avoid broadly weakening policy for convenience.

Firebase Hosting is an alternative, but hosting configuration is not currently present in `firebase.json`.

## Firebase deployment

Review the target project, plan, environment, budgets, and rollout before any deploy. Do not deploy from a workspace without verifying the active Firebase project.

```powershell
$verifiedProjectId = "replace-with-the-reviewed-project-id"
firebase deploy --only firestore:rules,firestore:indexes --project $verifiedProjectId
firebase deploy --only functions --project $verifiedProjectId
```

`deleteMyAccount`, `deleteMyInternship`, and `resetMyWorkspaceData` are Functions v2 callables in `us-central1` with Node.js 22. Deployment requires a billing-enabled Firebase plan. These callables are not deployed by this repository audit. Configure budget alerts and review expected invocation, Firestore recursive-delete, Storage deletion, logging, and egress costs before activation. Deploy only the reviewed functions when appropriate:

```powershell
firebase deploy --only functions:deleteMyAccount,functions:deleteMyInternship,functions:resetMyWorkspaceData --project $verifiedProjectId
```

The client deliberately does not fall back to direct Firestore deletion when a callable is unavailable. Reset preserves the Firebase Auth account and profile; account deletion removes both. Validate both behaviors against emulators and a disposable account before production use.

Before production:

- Create/select separate production and development Firebase projects.
- Enable only needed Auth providers and configure authorized domains.
- Register the Fraud Defense (reCAPTCHA Enterprise) App Check provider for the production web app. The production client requires its site key; the Firebase Console enforcement mode is a separate project setting.
- Review Rules and indexes against production data/query patterns.
- Deploy notification Rules/indexes and Functions triggers together. Enable Firestore TTL on notification (90 days), counter-event (90 days), and email outbox (30 days) `expiresAt` fields; verify TTL activation in the target project.
- Email delivery uses the Firebase Trigger Email extension. Install it in the target Firebase project, configure its SMTP connection URI and approved sender/reply-to addresses in the extension setup, and leave the monitored collection path as `mail`. SMTP credentials belong in the extension's Secret Manager configuration; never put them in the web app or repository. Firestore Rules intentionally deny client access to `mail`.
- Keep `EMAIL_DELIVERY_ENABLED` (Functions parameter) and `VITE_EMAIL_DELIVERY_ENABLED` (Hosting build environment) false until the extension is installed and a test delivery succeeds; then set both to `true` together. The Functions default is false. Emails are sent only for opted-in categories to the user's verified Firebase Auth email. The extension records delivery status and handles delivery retries; verify its status/error monitoring in the target project.
- In-app scheduled reminders are implemented for overdue tasks, active attendance sessions without checkout, and missing daily journal entries. They use UTC Cloud Scheduler schedules, honor each user's configured quiet-hours window in the profile timezone, and rely on deterministic IDs for deduplication. Task reminders are archived when a task is completed, cancelled, or deleted. Confirm deployed Cloud Scheduler/Pub/Sub resources and end-to-end execution in the target project; source configuration alone is not deployment evidence.
- Email lifecycle delivery is currently generated only for actual internship start/completion events. Quiet hours and digests do not defer those event-driven lifecycle updates; digest delivery, FCM web-push configuration, and push-token lifecycle are not implemented.
- Start App Check in monitor mode, validate legitimate traffic, then enforce it for Firestore and callable Functions. The app initializes the provider in production; monitoring and enforcement must be completed in Firebase Console.
- Add Storage Rules only when a real upload workflow is built and reviewed.
- Deploy callable functions and verify recent auth, confirmation, retry, and deletion against a disposable test account.
- Verify email opt-in, a successful extension delivery, retry/failure status, and that account deletion removes the user's extension mail records before enabling email for users.
- Configure error reporting, quota alerts, operational ownership, backup/recovery, and rollback.

## Backup, rollback, and data safety

- Current user-triggered JSON export is not an automatic backup and contains only implemented profile/internship/revision records.
- No scheduled Firestore export/backup is configured. Define retention, encryption, restore ownership, cost, and a restore drill before claiming recoverability.
- Security Rules and Functions can be redeployed from source. Treat schema changes as additive where possible and test any migration with a copy/emulator before production.
- Never run destructive migrations or test account deletion against production accounts.

## Deployment readiness

The application is not ready for public deployment. See [RELEASE_CHECKLIST.md](./RELEASE_CHECKLIST.md); required blockers include completing core modules, App Check, CI, security/accessibility/performance checks, export/deletion coverage as schema grows, and production operations.
