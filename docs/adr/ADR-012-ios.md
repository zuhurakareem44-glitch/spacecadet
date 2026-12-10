# ADR-012 — iOS roadmap

- **Status:** Deferred by SPEC
- **Date opened:** 2026-12-10
- **SPEC ref:** §2.2, §21, §14.7

## Decision (from SPEC)

Android (Expo/React Native) is the initial mobile deliverable; iOS is not a launch
blocker. The codebase must not unnecessarily prevent later iOS support: shared
TypeScript domain/client packages, platform-agnostic API contract, no Android-only
assumptions in shared code.
