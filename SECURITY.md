# InternshipOS Security Baseline

**Review date:** 2026-12-06
**Security review result:** No confirmed exploitable vulnerability was identified during the repository review. This is not a penetration test or a production Firebase configuration review.

## Findings

| # | Severity | File | Lines | Finding | Confidence | Status |
|---|----------|------|-------|---------|------------|--------|
| 1 | ⚪ LOW | `src/lib/firebase/client.ts` | 33-77 | The original review found no App Check client initialization. This was an abuse-hardening gap, not an authorization bypass. | 10/10 | Client initialization is now present. Production key configuration and Firebase Console enforcement remain unverified. |

Storage Rules and optional private evidence attachments are implemented. The rules restrict uploads to verified owners, approved paths and content types, and a 10 MiB size limit. Emulator tests cover owner isolation and validation. Production bucket configuration, rule deployment, and deletion verification remain release gates.

## Current security controls

- Firebase client configuration is sourced from `VITE_FIREBASE_*`. The local `.env.local` is excluded by `.gitignore`; Firebase Web App configuration is a public client identifier, not an Admin credential.
- Email verification is required before private profile initialization and Firestore access.
- Firestore Rules scope records under the authenticated UID and validate profile/internship writes and lifecycle invariants. Client deletion of profiles and internship records is denied.
- Internship create/edit/status changes use Firestore transactions and immutable correction/lifecycle revisions.
- Notification creation is denied to clients; trusted Functions create internship lifecycle notifications. Owners can read their own notifications and only change read/archive timestamps or delete their own records.
- Email outbox records are created only by trusted Functions, using the verified Firebase Auth email and an idempotent notification key. Firestore Rules provide no client access to `mail`; the extension's SMTP credentials remain in its server-side Secret Manager configuration. Email delivery is disabled by default and account deletion removes the user's outbox records.
- Notification preferences are owner-scoped and schema-validated. Email opt-in is available only in builds explicitly configured for the email extension; browser push remains disabled. The unread count is a read-only server-maintained summary; a transaction and event-ID ledger make counter changes idempotent under trigger retries.
- Account, workspace, and internship deletion are callable Functions. They require a verified user, recent authentication, and exact confirmation; use a UID-scoped lease; remove the corresponding Firestore records, Storage objects, and related email outbox records; and preserve the Auth account only for workspace reset.
- Client account deletion reauthenticates using the active password or Google provider. Account export is scoped to the current signed-in UID and includes the implemented workspace collections.
- `.env.local` is ignored and not tracked. Firebase Web App settings and Firebase project IDs are public identifiers, not service-account credentials. Private keys and SMTP credentials must remain outside source control.
- The local `.firebaserc` is ignored because it selects a local Firebase project and could otherwise direct an operator to an unintended deployment target.

## Hardening and residual concerns

1. **App Check:** the client initializes the reCAPTCHA Enterprise provider for production builds and fails clearly if the public site key is absent. Emulator/development use remains separate. Register the provider in Firebase Console, monitor legitimate traffic, then enable enforcement for Firestore and callable Functions. App Check is supplemental; Rules remain the authorization boundary.
2. **Deletion session binding:** the UI reauthenticates whichever Firebase user is active at submit time, rather than locking the account identity captured when the dialog opened. The server deletes the callable caller UID, so no cross-account deletion path was found; disable account switching while the dialog is open and verify the UID before reauthentication/call.
3. **Deletion retries:** the UID lock mitigates concurrent invocations, but no idempotency key or exhaustive transient-failure test exists. Validate repeated calls, lock expiry, Auth deletion failure, and partial Firestore deletion in emulator tests.
4. **Account-switch cleanup:** `WorkspacePage` clears React Query on its sign-out path, but sign-out/account switch across tabs and stale visible data need dedicated tests. No cross-account leak was confirmed.
5. **Storage:** configure the production bucket and deploy the reviewed Rules. Verify private attachment access and cleanup for internship deletion, workspace reset, and account deletion against disposable data.
6. **Production environment:** no production deployment, App Check enforcement, monitoring, budget alerts, or deployed configuration was verified. Set `VITE_FIREBASE_APPCHECK_SITE_KEY` in the production environment. A working-tree scan does not establish that every historical commit or external Firebase project is free of secrets; review history and rotate any credential if one is discovered.

## Missing security tests

- Callable rejection for unauthenticated, unverified, stale-auth, and invalid-confirmation callers.
- Wrong password, Google mismatch, concurrent deletion, lock expiration/ownership, retry after partial deletion, and Auth deletion transient failure.
- Verify exactly the caller's user tree is removed and another user's records remain.
- Auth account switch during profile initialization, deletion dialog, export, and multi-tab sign-out.
- Rules tests for unverified profile writes, profile deletion, cross-UID nested collection paths, malformed/oversized records, revision tampering, invalid active-pointer transitions, and future collections.
- App Check enforcement in a production-like environment.
- Notification event retries, unread counter concurrency/reordering, expired-document TTL, and generated lifecycle notification isolation in Functions emulator tests.

## Secure development/release requirements

- Do not put service-account keys or privileged credentials in Vite variables or source.
- Keep Firestore Rules restrictive; never use UI visibility as authorization.
- Add every collection to Rules, owner-isolation tests, export, and deletion verification in the same feature change.
- Do not encourage storage of workplace secrets or restricted company information.
- Review dependency updates and run both root and Functions audits.
- Before enabling additional integrations such as push notifications or AI APIs, document privacy, cost, data-retention, and failure behavior.
