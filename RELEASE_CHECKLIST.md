# InternshipOS Release Checklist

**Release decision: NO-GO.** Items are not complete unless backed by current evidence.

## Product and data

- [ ] All required modules have real persistent workflows; no preview or sample data is reachable in production.
- [ ] Dashboard values derive from bounded source records and disclose their range/calculation.
- [ ] Journal, task, attendance, and activity records remain distinct and link correctly.
- [ ] Timezone, overnight, break, date-only, DST ambiguity, and overlap rules have tests.
- [ ] Search, calendar, notifications, reports, and exports represent only actual data.
- [ ] Notification lifecycle is verified end-to-end for each shipped source module; unread counts, deduplication, archive/delete, pagination, expiry, preferences, and account isolation pass emulator/browser tests.
- [ ] Scheduled reminders honor timezone, quiet hours, workdays, completion/cancellation, and deduplication; email/push only appear enabled after trusted delivery configuration and explicit user consent.
- [ ] No visible control suggests an unavailable workflow is functional.

## Security and privacy

- [ ] Firestore Rules and emulator tests cover every collection, owner boundary, schema, revision, and destructive path.
- [ ] App Check is configured and enforced after monitoring in production.
- [ ] Auth/account switching and multi-tab session behavior are tested; private query/draft data is not shown to another account.
- [ ] Account deletion handles Firestore and any later Storage objects, retries safely, and is verified against disposable accounts.
- [ ] Export includes all supported data and reports partial failures.
- [ ] No service-account key or private secret is shipped; production settings are separated from development.
- [ ] Privacy notice, data retention, workplace-confidentiality guidance, and user support/incident process are ready.
- [ ] Legal routes contain approved, effective documents with verified operator contact details; draft text is not published as final.
- [ ] Registration records append-only Terms/Privacy versions and timestamps; optional marketing/push consent is separate and unselected.
- [ ] Export includes legal acceptance history; deletion and recovery behavior is verified for each deployed data provider.
- [ ] Recheck current Sri Lankan PDPA commencement orders after the Personal Data Protection (Amendment) Act No. 22 of 2025; the DPA's operational-dates notice reports staged commencement (including later commencement for Part IV) and may be superseded: [DPA notice](https://www.dpa.gov.lk/est.php).
- [ ] Qualified Sri Lankan counsel has reviewed the legal documents, data flows, international transfers, retention schedule, and applicable rights before public release.

## Reliability and cost

- [ ] Offline drafts survive reload, retry, conflict resolution, and account switching without silent overwrite.
- [ ] Firestore query sizes, pagination, listeners, indexes, read/write rates, and dashboard aggregation are measured.
- [ ] Firebase billing plan and budgets/alerts are approved; expected Functions costs are documented.
- [ ] Backup/restore policy is configured and a restore rehearsal passes.
- [ ] Error monitoring, quota/abuse alerting, and operational ownership are configured.

## Quality and accessibility

- [ ] CI runs typecheck, unit, component, Rules, Functions, and Playwright suites on supported runtimes.
- [ ] Desktop, tablet, and mobile layouts pass with no horizontal overflow.
- [ ] Keyboard-only and screen-reader-critical workflows pass; automated accessibility checks have no unresolved high-impact issues.
- [ ] Light/Dark/System, reduced motion, focus states, contrast, dialogs, and error announcements pass.
- [ ] Browser console/network failure, retry, offline, and synchronization states are verified.
- [ ] Bundle warning is profiled and performance budgets are met on target devices.
- [ ] A4 print/report layout and CSV formula-injection tests pass.

## Deployment and operations

- [ ] Production Firebase project and authorized domains are verified.
- [ ] Firestore Rules/indexes and Functions deploy from reviewed source; no local emulator config is used in production.
- [ ] Hosting environment variables and SPA fallback are verified.
- [ ] App Check enforcement and rollback steps are documented.
- [ ] Account deletion/export and backup restoration are tested with a disposable production-like user.
- [ ] Release notes, support path, rollback plan, and incident contact are approved.

## Evidence

Record commit/release ID, test run URLs, Firebase project alias, App Check state, budget approval, accessibility/performance results, deployment operator, and rollback verification here before changing the decision to GO.
