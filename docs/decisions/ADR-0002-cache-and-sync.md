# ADR-0002: Cache ownership and offline synchronization

- **Status:** Recommended default for implementation
- **Date:** 2026-12-04

## Context

The requirements call for Firestore offline support, TanStack Query caching, local journal drafts, privacy on shared devices, and conflict detection. Persisting the same records independently in each layer would create inconsistent copies.

## Decision

- Firestore is the cloud source of truth and owns its SDK offline document cache.
- Firestore uses memory cache by default; persistent cache requires an explicit trusted-device choice known before Firebase initialization.
- TanStack Query is memory-only and owns request lifecycle, deduplication, stale state, and invalidation—not durable offline persistence.
- IndexedDB owns unsynchronized journal drafts only.
- Zustand owns ephemeral UI state only.
- Journal cloud writes are debounced and revision-checked. Offline drafts remain local until reconnect. A revision mismatch preserves both copies and requires user resolution.

## Consequences

- The interface distinguishes cached, saving, saved, offline-draft, and conflict states.
- Sign-out clears user-scoped query/UI state and detaches listeners, but does not claim that persistent browser cache is remotely erased.
- Account switching is blocked or warned while writes are pending.
- Other offline mutations are added only after their retry and conflict behavior has tests.

## Implementation status and rollout

As of 2026-12-05, this ADR is only partially implemented:

- TanStack Query is configured as an in-memory cache with a 60-second `staleTime` and 5-minute `gcTime`.
- Firestore is initialized with the SDK's default memory cache. Persistent Firestore caching and its trusted-device setup flow are not implemented.
- IndexedDB journal drafts, offline retry, and revision-conflict resolution are not implemented.
- The task summary now uses a server-side aggregate for overdue tasks instead of downloading every overdue task document. Its composite index and a regression test are included; production billing impact has not been measured.

Implementation order:

1. Continue replacing unbounded document reads with bounded pages or aggregate queries where the UI needs counts; add indexes and regression tests alongside each query change.
2. Measure real query patterns and billing before adding denormalized counters or other write-amplifying structures.
3. If persistent Firestore cache is needed, implement an explicit trusted-device choice before Firestore initialization and test sign-out, account switching, and shared-device behavior.
4. Add UID-scoped IndexedDB drafts with clear pending/saved/conflict states, retry after reconnect, and revision-based conflict resolution.
5. Add emulator/browser tests for offline reload, retries, pending writes, and account switching before enabling durable offline behavior in production.
