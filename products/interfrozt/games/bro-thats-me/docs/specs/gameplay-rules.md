# Gameplay rules

Revision 0.2 · 2026-12-05. User-selected direction is recorded in [design decisions](../DESIGN-BASELINE.md); numerical defaults and unconfirmed details are prototype hypotheses, not verified behavior.

## Controls and simulation
Landscape fixed shared side-view logical 960×540 (candidate); x right, y down. Left thumb: separate LEFT/RIGHT buttons; both held = neutral. Right thumb: UP (jump), USE (default Punch). Hold movement, edge-trigger jump/USE, support multi-touch. Facing last horizontal input; no aim. Keyboard A/D or arrows, Space/up, J for development. Release all on blur, pointer cancel, app background or disconnect. Movement/jump not energy-limited. Candidate collider 28×36, speed 220 units/s, gravity 1100, jump −420, max fall 650, coyote 100ms, buffer 120ms. Test actual reachable gaps and multi-touch.

Players collide, push, block, and can stack on heads. Resolve terrain first, then stable player pairs, standing support and carry velocity; prevent tunneling with swept or substep collision. Only living bodies support others; ghosts no collision. Cap push/impulse; detach on support death, jump, teleport, gap or gravity changes. No clipping through geometry. Stacking must not create endless physics jitter or permanently trap players; test two/four stacks and opposing input.

### BTM-002 local tuning

The browser sandbox uses a 120 Hz simulation with a 54 × 74 collider, matching the existing character art and fitting the 66-unit floor gap. Current tuning in [movement.ts](../../src/domain/movement.ts) uses a 250 units/s run speed, 2700 ground and 2100 air acceleration, 3300 braking, 1300 gravity, 610 upward jump speed and a 740 fall-speed cap. Coyote time is 90 ms and jump buffering is 110 ms. These are experimental values. BTM-003 will evaluate the separate network tick candidate.

Player collision uses swept horizontal and vertical bounds. Passive bodies can be pushed. An opposing drive or a blocked push chain stops horizontal motion. Grounded riders follow the supporting character's resolved horizontal motion, constrained by surrounding geometry. BTM-002 originally used a debug respawn. BTM-005 switches gap falls to elimination. See [BTM-002 verification](../verification/2026-12-05-btm-002.md).

## Life and combat
Players are binary alive/ghost (one heart). No player HP, damage accumulator or healing stat. Fatal hazards and telegraphed lethal attacks eliminate instantly, except explicit single-use protection. Normal enemy contact and normal punches apply knockback; opponents do not receive friendly stun. Enemy hit counts are separate. Friendly hit does not directly kill; indirect hazard deaths possible.

| Parameter | Starting hypothesis |
|---|---:|
| Energy capacity | 100 |
| Normal punch cost (including miss) | 20 |
| Punch cooldown | 400 ms |
| Windup / active | 80 / 100 ms |
| Regeneration delay after successful accepted punch intent | 800 ms |
| Regeneration | 25/s |
| Exhaustion USE lock at zero | 1s minimum; still need sufficient energy |
| Friendly attacker USE lock | 1.5s |
| Friendly victim horizontal/jump lock | 0.8s |
| Victim stun immunity after recovery | 1s |
| Normal impulse | 260 horizontal, −100 vertical units/s |

One hit per target per swing; batch contacts from pre-hit positions, stable ID ordering, cap impulse. Cost and cooldown paid when accepted even if no target; spam attempts during cooldown do not consume more. Recoil small. Regenerate independently of movement; forced powers bypass energy and normal action locks as specified in [power contract](powerups.md). Friendly victim may USE if not otherwise locked; attacker can still move/jump. Apply friendly penalty to same team only (all co-op, team allies in versus). No repeated extension of stun lock while immunity active; limit friendly impulse during recovery. Clear all input locks and temporary effects when eliminated.

### BTM-005 local combat

The values above are the current experimental defaults in [combat.ts](../../src/domain/combat.ts). At 120 Hz, windup is rounded up to 10 ticks and the active window lasts 12 ticks. A punch fixes its direction on acceptance and uses a forward reach of 32 units beyond the player collider and a 17-unit vertical half-height. The prototype uses a 260-unit/s horizontal impulse, 100-unit/s upward impulse, 35-unit/s recoil and 500-unit/s² impulse braking. Batched impulses are capped at 385 horizontal and 180 upward. Friendly hits during stun or immunity use 35% impulse and preserve the victim's existing movement lock.

The domain resolves movement before sampling the shared positions for active swings. It applies batched hits, then fatal contacts and immediate co-op defeat on a wipe. Gap elimination requires the full body to leave the bottom of the room. Lava contact uses the marked solid floor surface. Ghost flight is 210 units/s, with normalized diagonal speed. Holding Up or Down controls flight, with Down in the former USE position. See [BTM-005 verification](../verification/2026-12-05-btm-005.md).

## Death and revival
Fall outside bounds, contact active lava/spikes, crush, or clearly telegraphed lethal attack => eliminate once. Ghost has free bounded movement, no collision or normal power assignment, cannot satisfy living objective. Co-op ghost USE can briefly distract an enemy on cooldown (prototype candidate); versus ghosts emote only, no outcome manipulation. Ghosts remain in voice. Rare eligible revival power and global event restore eliminated friends to validated safe spawn with one heart and brief protection (candidate 2s); never in a terminal match. If all co-op living players are dead after resolution of the current tick, immediate defeat; no ghost-only rescue, no checkpoint revival. Versus victory/draw by objective. Disconnect never grants a life. See [objective rules](match-objectives.md) and [power contract](powerups.md).

## Tick precedence (proposal for implementation)
1. Validate phase and inputs; expire timers/locks; apply scheduled warnings and state changes.
2. Resolve manual USE for valid input, then auto-use due slots exactly once (manual at same tick wins); resolve effects and collision/movement.
3. Resolve attacks, trap contact and eliminations; record events; commit immediate co-op wipe if no living players remain after fatal resolution; otherwise resolve eligible queued revival. No queued revival after everyone dies.
4. Evaluate challenge progress, objective/terminal state, then distribute next cycle if match still active. If co-op all dead immediately on fatal resolution, cancel pending challenge/revival/spawn. Emit snapshots/events; terminal outcome immutable. Exact same-tick precedence to be encoded in tests before network proof.

Acceptance: five accepted rapid punches empty energy; misses cost; jump remains responsive; teammate hit locks correct actions; no endless stun; stacked movement consistent; one hazard eliminates exactly once; ghosts do not win; wipe ends; result and rematch reset energy, life, effects and timers.
