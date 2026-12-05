# ADR 0002 — Authoritative simulation

Status: Provisional · 2026-12-05 · Owner/reviewer unassigned.

## Problem
Client-owned physics would diverge and allow forged combat.

## Proposed decision and consequences
Use pure TypeScript domain, fixed tick, server authority; clients send intents, predict local movement, interpolate remote entities. No rollback physics library in MVP.

## Verification and reconsideration
BTM-002/003/005: deterministic trace, network tests and synchronized hit/death outcomes; tune tick/patch rate.

No test or approval is claimed. See [register](README.md).
