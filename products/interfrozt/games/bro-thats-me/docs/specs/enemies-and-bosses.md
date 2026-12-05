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
