# ADR 0001 — Workspace and candidate stack

Status: Provisional · 2026-12-05 · Owner/reviewer unassigned.

## Problem
Existing AROWGO uses React/Phaser/Vite/Capacitor; a separate engine would increase maintenance.

## Proposed decision and consequences
Propose sibling game workspace with same toolchain pattern. Colyseus and LiveKit candidate only. No shared package until actual reuse.

## Verification and reconsideration
BTM-001/003/004: compatible pinned versions, clean build, transport and physical voice tests. Alternate engines/providers if spike fails.

No test or approval is claimed. See [register](README.md).
