# Architecture and data boundaries

Revision 0.2 · 2026-12-05. User-selected direction is recorded in [design decisions](../DESIGN-BASELINE.md); numerical defaults and unconfirmed details are prototype hypotheses, not verified behavior.

Candidate stack from AROWGO: TypeScript, React (low-frequency screens), Phaser 4 (render/input), Vite, pnpm, Node 24+, Capacitor, Vitest, Playwright; Colyseus room server and LiveKit voice candidate. Pin compatible versions after actual spikes; no AROWGO multiplayer implementation presumed. Domain must not import UI, browser, sockets, storage or provider. Server executes pure fixed-step rules; clients render and predict own movement only. No universal shared engine until actual reuse.

```
src/domain/       # movement, stacking, combat, energy, life, objectives, RNG
src/application/  # client state and commands
src/game/         # Phaser scenes, touch input, interpolation
src/network/      # transport, private projections, prediction/reconnect
src/voice/        # provider adapter
src/ui/           # lobby, HUD, results, profile later
src/storage/      # local settings; profile adapter later
server/rooms/     # authority, lobby/match lifecycle, scheduler
server/security/  # token, rate limits, validation
content/maps/    # canonical block maps
content/powers/  # versioned catalog and validators
content/events/  # disasters/challenges/enemies/objectives
tests/          # unit, integration, multiplayer, e2e
```

Candidate fixed server tick 30 Hz, patches 15–20 Hz, rendering 60 FPS; validate on phones. Use monotonic server tick, injected deterministic seed, separate RNG streams, stable event IDs. Inputs seq/epoch + move(-1/0/1), jumpEdge, useEdge with slot nonce if appropriate; no client coordinates/clock authority. Coalesce obsolete movement; preserve edges, cap catch-up. Server owns collision, energy, death, power resolution, event schedules, results. Predict local movement/reconcile ack; interpolate others; never predict secret opponents' powers or irreversible outcomes.

## State ownership and projections
| Type | Key fields / scope |
|---|---|
| Room | roomId, phase, host, difficulty, mode, ready/connected roster, countdown, protocolVersion |
| Match | matchId, objectiveId, mapId, rules/content versions, tick, endTick, status; secret seed internal |
| Player public | playerId, color, x/y/vx/vy, facing, lifeState, stun/effect cues, team |
| Player owner-only | energy, slot(powerId, nonce, issue/expiry ticks), own input ack, private feedback |
| Enemy | id/type, hit units, pose, state, telegraph, target |
| Block | id, state, warning/activation/restore tick |
| Disaster/challenge | id, sequence, affected region, participant IDs, deadline/progress, consequence/result |
| Stats | server event ledger, bounded per-match counters; future receipt ID |

Never replicate entire internal state and hide fields only in UI. Per-recipient projection or targeted messages; late join/reconnect only own slot. Public effect events reveal activation only. No voice data in game state. Rule/protocol/content versions distinct, pin per match. Record seed internally for debug replay, not client before match ends. Persist preferences only in prototype; active rooms ephemeral, crash ends match honestly (abort, no loss/XP). Future account/XP ledger separate durable service with exact-once receipt, no client trust. Data minimization, retention, no secrets in bundles. See [multiplayer](multiplayer-and-rooms.md).
