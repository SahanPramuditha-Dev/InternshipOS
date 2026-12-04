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
