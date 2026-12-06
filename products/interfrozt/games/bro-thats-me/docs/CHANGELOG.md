# Changelog

## BTM-010 checkpoint — 2026-12-06

Added authoritative Smol and Zoomie, multi-hit combat, terrain deaths, bounded spawn waves and live C04 in private matches. [Verification](verification/2026-12-06-btm-010.md)

## BTM-009 checkpoint — 2026-12-06

Added Wrong Place, Chill Bro, Not Today and Everybody Jump! with safe swaps, bounded statuses and no synthetic squad jump credit. Four-player versus now has a viable unique batch. [Verification](verification/2026-12-06-btm-009.md)

## BTM-008 checkpoint — 2026-12-06

Private matches lock difficulty and escalate the existing event schedule. Added shared Everybody Jump and Nobody Move cues, bounded challenge failure and cancellation, and the C04 spawn-request contract. [Verification](verification/2026-12-06-btm-008.md)

## BTM-007 checkpoint — 2026-12-06

Exposed authoritative C01–C03 event timing, terrain revisions and transitions in private multiplayer rooms. Aligned prediction and rendering with the latest terrain and kept reconnect views covered until the first complete authoritative snapshot. [Verification](verification/2026-12-06-btm-007.md)

## BTM-006 checkpoint — 2026-12-05

Added invite-only rooms, host settings and migration, a playable safe lobby, ready countdown and one authoritative match transition. Existing reconnect and optional room-scoped voice extend to private rooms. [Verification](verification/2026-12-05-btm-006.md)

## BTM-004 checkpoint — 2026-12-05

Added optional squad voice, connection-scoped LiveKit authorization, mic consent, playback controls, lifecycle cleanup and an Android preparation script. Added a shared jump cue for players without a mic. Physical audio remains pending. [Verification](verification/2026-12-05-btm-004.md)

## BTM-003 — 2026-12-05

Added the optional authoritative Colyseus sandbox, with bounded input, movement prediction and reconciliation, remote interpolation, private power messages, and a 20-second reconnect reservation. Fixed server timekeeping and verified independent clients, synchronized jumps, wire privacy and delay/jitter conditions. TCP packet-loss testing remains open. [Verification](verification/2026-12-05-btm-003.md)

## BTM-025 — 2026-12-05

Added Lights Out, safely restorable floor gaps, telegraphed lava, and the local Everybody Jump challenge. Terrain rendering, movement, strike occlusion and peel collision share the simulation's block state. Added a seeded room schedule, bounded challenge failure consequences, shared HUD and scripted input drills. See [verification](verification/2026-12-05-btm-025.md).

## BTM-024 — 2026-12-05

Added four seeded, compulsory local powers with unique simultaneous assignments, private slot projection, nonce-checked USE, forced expiry and cleanup. The shared distribution clock and selected player's power card follow simulation ticks. Added activation effects, deterministic drills, and catalog, lifecycle and browser tests. See [verification](verification/2026-12-05-btm-024.md).

## BTM-005 — 2026-12-05

Activated USE as the default punch with configurable energy, windup, cooldown, knockback and friendly-fire double stun. Gap and lava contact now produce controllable ghosts with a Down pad and immediate co-op defeat on a wipe. Added impact and life-state feedback, deterministic developer drills and automated combat coverage. See [verification](verification/2026-12-05-btm-005.md).

## BTM-002 — 2026-12-05

Made The Box playable with fixed-tick movement, solid terrain and player collision, pushing, stack carry and sandbox respawn. Added keyboard, multitouch, local character switching, and cosmetic motion on the existing Phaser room. Verified domain rules and browser playability. See the [verification record](verification/2026-12-05-btm-002.md).

## BTM-001 — 2026-12-05

Integrated the 50-file v0.2 bundle. Added an isolated pnpm package, one fixed side-view local room, four original cartoon placeholders, and unit and browser checks. See the [verification record](verification/2026-12-05-btm-001.md) for results.

## 0.2 — 2026-12-05
Reconciled latest discussion against original 39-file package. Replaced sequential room campaign with independent random objectives, co-op/versus, variable duration and automatic rematch. Replaced player HP with one heart and energy punch/double stun; added stacking. Replaced pickup model with simultaneous unique owner-only timed mandatory powers and wasting/forced fallback. Added global disasters, synchronized squad challenges, varied failure consequences, rare revival and immediate wipe. Added XP/profile/statistics/cosmetics, removed Brodex, documented respectful per-game ad opportunities. Added prototype-first gates, updated architecture, privacy, backlog, tests and release. Prior ADR 0003/0005 superseded, not deleted. Numerical values and remaining choices clearly provisional. No code/tests/deployment/GitHub changes.

## 0.1 — 2026-12-05 (historical)
Original documentation baseline: sequential rooms, collectible pickups, HP and checkpoint revival. Superseded by 0.2; retain original archive for history. No runtime was created.
