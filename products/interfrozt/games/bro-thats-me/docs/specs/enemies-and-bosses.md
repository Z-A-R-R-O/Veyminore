# Enemies, traps and bosses

Revision 0.2 · 2026-12-05. User-selected direction is recorded in [design decisions](../DESIGN-BASELINE.md); numerical defaults and unconfirmed details are prototype hypotheses, not verified behavior.

Players have one life; enemies use multi-hit toughness. Simple deterministic state machine: spawn warning → patrol/chase → telegraph → attack → recover → eliminated. Normal contact causes knockback; fatal attacks clearly marked. Same collision rules, capped impulses, hazards may eliminate enemies. No costly general pathfinding initially; follow nearest reachable target with stable ID tie break. Enemy allegiances/inter-enemy combat not finalized; prototype enemies target living players, can be displaced by other entities or traps.

| ID | Enemy | Normal punches to defeat (candidate) | Behavior |
|---|---|---:|---|
| E01 | Smol | 2 | Basic chase/patrol; turns at ledge |
| E02 | Zoomie | 2 | Telegraph horizontal dash, bounded recovery |
| E03 | Chonker | 5 | Slow heavy swing with lethal telegraph |
| E04 | Angry Bro | 3 | Quick close-range attack |
| E05 | Hopper | 3 | Periodic jump |
| E06 | Boom Boi | 3 | Warned cartoon blast |
| E07 | Yeeter | 4 | Strong capped launch |
| E08 | Copycat | 3 | Delayed simple movement imitation |
| E09 | Ghost enemy | 3 | Pass walls, telegraphed attack |
| E10 | Big Boss | 15 | Patterned slam/dash/recovery, boss-only health display |

E01/E02 first sandbox/network; E03 integrated stretch. All hit counts provisional; powers may deal more enemy hit units; normal punches never accumulate player damage. Show enemy damage by expression, hit flashes or small pips; no player HP bars. Spawn at validated visible sockets, never inside players or hazard. Budget by difficulty/living count and cooldown, cap active objects. Enemy death credited once to last eligible causal actor or environment, not forged client report. Protect-object HP may exist as objective durability, not player health. Traps: warned floor lava, falling blocks, cartoon bomb zones, moving walls; use bounded region/activation/expiry. No lethal untelegraphed spawn. Boss later after core loop evidence.

Acceptance: same hit count across clients, enemy fall credited once, enemy attack telegraph visible, no attacks from dead entity, spawn cap and cleanup at match end.

## BTM-010 implementation

| Type | Collider | Toughness | Patrol / chase | Warning / attack / recovery |
|---|---|---:|---|---|
| E01 Smol | 36 × 44 | 2 | 58 / 104 units/s | 320 / 90 / 750 ms, 31-unit reach beyond contact |
| E02 Zoomie | 50 × 36 | 2 | 77 / 125 units/s | 650 / 320 / 1,100 ms, 360 units/s dash |

The enemy solver uses the same horizontal and vertical terrain sweeps as players. Enemy bodies are soft to ordinary locomotion and do not push or stack with players. A dash sweeps contact, stops on the first resolved living-player contact, and strikes at most once. Attacks apply 135 horizontal and 48 upward units/s under the shared combat caps. They never directly eliminate players or consume Not Today. AI scans local footholds within 240 units and uses the stable seat order for distance ties. Enemies turn at unsafe ledges and remain subject to physical knockback, gravity, gaps and lava.

Normal Punch deals one toughness and Mega Punch deals two. Punch damage interrupts an enemy's action and a surviving hit triggers 230 ms recovery. Contacts are sampled before resolution and applied in stable attacker order. A defeat records the effective last strike, or credits a later hazard fall to the last hitter within three seconds. Otherwise the actor is environment. The match retains a defeat counter and the 12 latest detailed death records. Lobby, wipe and reset do not retain active enemies.

E03 remains deferred. See the [verification record](../verification/2026-12-06-btm-010.md).
