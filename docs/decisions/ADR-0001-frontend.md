# ADR-0001: React and TypeScript frontend

- **Status:** Accepted (explicitly requested)
- **Date:** 2026-12-04

## Context

The earlier starter used vanilla JavaScript. The approved system direction specifies a modular, multi-module React/TypeScript application and testing with modern React tooling.

## Decision

Use React, TypeScript, and Vite. Organize by feature; keep business rules in pure domain modules and Firebase operations in services/adapters. Use React Router for routes, Tailwind and accessible shadcn/ui-style primitives for UI, TanStack Query for in-memory server-query state, and Zustand only if shared transient UI state is needed.

## Consequences

- Replace rather than extend the vanilla entry points; do not maintain two frontends.
- React/TypeScript add build tooling and dependencies, but make the feature boundaries and UI tests more maintainable.
- Add optional libraries only when a phase uses them; do not add Three.js or AI SDKs to the foundation.
