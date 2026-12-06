# Squad challenges — cooperation inside the match

Revision 0.2 · 2026-12-05. User-selected direction is recorded in [design decisions](../DESIGN-BASELINE.md); numerical defaults and unconfirmed details are prototype hypotheses, not verified behavior.

A challenge is a temporary global rule, not a separate minigame. Announce name, instruction, eligible participants, deadline and progress. All living players at announcement form participant set; eliminate/disconnect during challenge follows challenge-specific policy. Prototype fail if required participant dies; on disconnect cancel without punitive consequence after grace if impossible, rather than silently passing. Ghosts do not count. Voice helps but countdown and pings support muted users. No new controls.

| ID | Challenge | Success contract (candidate) | Failure options |
|---|---|---|---|
| S01 | Everybody Jump | During 5s window, accepted manual grounded jump edges by all required living players within same 500ms server-observed window. Allow retries until deadline, show x/N | Cartoon bomb burst: marked area knockback; individual failed player lock or compatible follow-on |
| S02 | Nobody Move | All required players provide neutral movement/jump input and remain within tolerance for continuous 3s within 6s deadline; external displacement not automatically blamed | brief individual USE lock or map event |
| S03 | Group Hug | All required players enter bounded gather region for 1s before deadline | capped collective push or follow-on |
| S04 | Color Panic | Reach assigned shape/color tile, both cues | individual hazard warning then penalty |
| S05 | High Ground | All living players reach marked reachable platform | enemy wave |
| S06 | Trust Stack | Stack required living players for short hold, reachable geometry | capped group push |
| S07 | Everybody USE | Accepted manual activations in window; only if all have valid assigned power and enough time | random compatible consequence |
| S08 | Personal Space | Maintain minimum separation for duration | pull event |
| S09 | Two Sides | Assigned groups reach separate reachable regions | map event |
| S10 | Don't Touch Red | Avoid marked blocks throughout interval | individual penalty |

S01/S02 prototype, S03 stretch. S01 counts actual accepted manual jump, not held keys, auto-jump powers, packet duplicates or client timestamps. Window measured on server ticks; tune with 50–200ms RTT/jitter, do not trust backdated client time. HUD shows group readiness, not blame spam. Bomb is fictional visual/knockback game object only.

## ABSOLUTE CHAOS failure policy
Every challenge has a tested consequence pool, seeded server chooses one: individual penalty, collective penalty, compatible additional disaster; beneficial surprise is a candidate rare outcome. Exact vs partial disclosure is open; prototype show possible consequences, clearly warn before lethal hazard. Never impose unavoidable fatal penalty on already stunned players or infinite event chains. Credit success/failure once with reason, participant snapshot, eligible count. Match terminal cancels challenge without additional penalty. Versus modes only use compatible shared challenges; no ghost deciding winner.

Acceptance: duplicate jumps not counted, staggered jump fails, synchronized jump succeeds, network jitter tested, forced jumps excluded, participant death/leave handled, penalty bounded, challenge canceled on wipe, same result on all clients.

## BTM-025 local S01 proof

The warning captures eligible living players before the cue. The five-second active interval uses a 60-tick synchronization window. An accepted edge must come from an eligible grounded input and produce upward movement in the shared solver. Other upward impulses, buffered airborne presses, coyote jumps, held inputs and ghosts give no credit. A player can rejoin the window on a later qualifying jump. The HUD counts only edges in the current window while active, then reports 4/4 for a successful four-player drill.

A participant's death fails the challenge. A wipe cancels it before penalties. The proof uses a seeded 750 ms USE lock for one missed living participant, an inward 100-unit/s bump restricted to clear inner-floor refuges, or one 4 s telegraph for follow-on Lights Out. Participants near an unsafe edge get visual feedback without the bump. If follow-on is incompatible or has no budget, the result falls back to a local USE lock or safe bump. Lights Out has no challenge to trigger another chain. The warning displays all three possibilities.

The drills inject repeatable player intents. Matching clients, latency and disconnects remain later verification.

## BTM-008 private squads

Everybody Jump retains its five-second deadline and 60-tick server-observed window. Nobody Move grants success after 360 continuous ticks within a 720-tick deadline. The server checks neutral submitted movement/jump input, grounded state, negligible knockback and a four-world-unit displacement radius from the current hold's starting position. A failed sample resets the shared hold. Submitted voluntary action can make a player eligible for the individual consequence. Forced displacement resets without assigning individual blame. If a late external reset leaves insufficient time for a full hold, the server cancels without a penalty.

An interruption preserves participant identity and the original deadline. Missing participants clear shared progress. A reserved member can return in time to try again. If still absent at the deadline, the server cancels without a penalty. Intentional leave or expired membership cancels when observed. Actual in-match death fails the challenge, with cooperative wipe taking precedence. The shared HUD shows aggregate progress and possible consequences, including with voice turned off. [Verification](../verification/2026-12-06-btm-008.md)

P08 Everybody Jump! is a personal power. It applies movement after the solver has reported accepted manual jump edges, so it grants no S01 credit. P08 and successful Wrong Place swaps reset the S02 stillness interval for affected participants. If no full hold fits after that external displacement, the challenge cancels without a failure consequence.
