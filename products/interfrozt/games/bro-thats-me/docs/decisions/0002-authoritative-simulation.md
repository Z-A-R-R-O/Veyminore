# ADR 0002 — Authoritative simulation

Status: Provisional · 2026-12-05 · Owner/reviewer unassigned.

## Problem
Client-owned physics would diverge and allow forged combat.

## Proposed decision and consequences
Use pure TypeScript domain, fixed tick, server authority; clients send intents, predict local movement, interpolate remote entities. No rollback physics library in MVP.

## Verification and reconsideration
BTM-002/003/005: deterministic trace, network tests and synchronized hit/death outcomes; tune tick/patch rate.

No test or approval is claimed. See [register](README.md).

## BTM-003 sandbox proof — 2026-12-05

Colyseus core and WebSocket transport host the existing TypeScript domain. A 30 Hz dispatcher uses a separate monotonic accumulator to run 120 Hz domain steps. The room clock is shared with framework callbacks and produced undercounted elapsed time at the checkpoint. At 15 Hz the server emits explicitly projected shared snapshots and separate owner messages. Client prediction is limited to movement and reconciles against acknowledgements. Remote rendering uses a roughly 100 ms interpolation buffer. Room-scoped reconnect credentials restore the avatar and issue a new epoch.

Colyseus is verified in the browser stack. Native Capacitor validation and production sizing remain open. [BTM-003 results](../verification/2026-12-05-btm-003.md)
