# Global disasters and chaos director

Revision 0.2 · 2026-12-05. User-selected direction is recorded in [design decisions](../DESIGN-BASELINE.md); numerical defaults and unconfirmed details are prototype hypotheses, not verified behavior.

Four interacting tracks: match objective, personal power cycle, global/map disasters, and squad challenges; enemy/trap threat budget runs alongside. Server-controlled seeded RNG per match; use distinct streams or logged draws. Difficulty selected in lobby and escalates by elapsed fraction. Every global event emits warning ID, affected blocks/region where relevant, start/end ticks, and result; HUD contextual warning visible to all. No silent replacement of announced danger. Recover briefly between peaks; avoid guaranteed wipe. Prototype one map disaster plus compatible challenge and power effects only; explicit compatibility matrix for overlaps.

| Tier (candidate) | Power interval | Expiry | Disaster interval | Warning | Enemy cap |
|---|---:|---:|---:|---:|---:|
| Chill Bro | 25s | 18s | 35s | 5s | 4 |
| Normal Bro | 20s | 14s | 25s | 4s | 8 |
| We're Cooked | 15s | 10s | 18s | 3s | 12 |
| Who Made This?! | 10s | 7s | 12s | 2s | 16 |

Prototype Normal first, then verify selectable Chill/Cooked; Nightmare later. Never reduce warning below proven reaction/network budget. Scale with living count and objective; no impossible geometry. Threat cap and cooldown enforced independently. At match end cancel all scheduled effects.

## Event catalog (candidate IDs)
| ID | Event | Behavior / constraints | Phase |
|---|---|---|---|
| C01 | Lights Out | Only white player eyes/red enemy eyes, HUD stays; physics unchanged, 6s | Prototype |
| C02 | Floor Betrayal | Warn marked blocks; open gaps for 5s; restore only if clearance safe | Prototype |
| C03 | Floor Lottery | Random eligible blocks turn lethal lava after warning; preserve reachable safe surface | Prototype |
| C04 | Enemy Invasion | Capped wave at marked sockets | Prototype |
| C05 | Everybody Jump | S01 synchronized jump to defuse bomb | Prototype |
| C06 | Nobody Move | S02 stillness challenge | Prototype |
| C07 | Group Hug | S03 gather challenge | Stretch |
| C08 | We're So Back | Rare co-op revive ghosts at safe sockets, only before wipe | Revival proof |
| C09 | Ice Age | Low friction, braking still possible | Later |
| C10 | Gravity Error | Invert gravity on validated enclosed maps | Later |
| C11 | Earthquake | Authored platform motion; reduced motion | Later |
| C12 | Super Slap | Increased punch impulse with cap | Later |
| C13 | Big Boi | Transform one living player with clearance | Later |
| C14 | Tiny Bros | Shrink all, speed cap | Later |
| C15 | Opposite Day | Reverse horizontal input with cue | Later |
| C16 | Jump Panic | Forced jumps; no S01 credit | Later |
| C17 | Slow-Mo | Scale gameplay motion, not voice/network clock | Later |
| C18 | Speedrun | Speed increase, swept collision | Later |
| C19 | Moving Walls | Safe corridor preserved | Later |
| C20 | Clumsy Hands | Capped recoil | Later |
| C21 | Clone Attack | Decoy enemies | Later |
| C22 | Bomb Rain | Marked cartoon blast regions | Later |
| C23 | Personal Space | Capped repulsion | Later |
| C24 | Best Friends | Capped pair attraction | Later |
| C25 | Platform Roulette | Authored platform movement or removal | Later |
| C26 | Mercy Bro | Temporarily remove active threats | Later |
| C27 | Rising Water | Seek reachable elevated surface | Later |
| C28 | Get Down Bro | Descending ceiling with safe gaps | Later |
| C29 | Double Trouble | Explicit compatible pair only | Later |

## Compatibility and fairness
Lights Out may overlap ordinary power use and normal enemies but not a newly invisible lethal gap/lava or crush. Existing hazard boundaries are learned before darkness; use audio cue and optional accessibility alternative agreed in lobby. S01 not during forced jump or no-jump state; wait for reachable jump opportunity. S02 not with unavoidable movement unless challenge tolerates external movement. Gaps/lava cannot remove all safe routes, safe spawn or objective object. Warn before trap activation, leave sufficient reaction time even on higher difficulty. Challenge failure may schedule another disaster only within compatibility/budget; no infinite chaining. Max one follow-on per failure initially; no recursion. Rare revival C08 eligible only if living and ghosts exist. No revival after terminal wipe.

Test seeded repeatability, warning-to-effect synchronization, restore clearance, no invisible lethal spawn, all events expire and reset, compatibility filters, safe fallback when no event eligible. Failure does not guarantee catastrophe; consequences documented in [squad challenges](squad-challenges.md).

## BTM-025 local implementation

[Chaos state](../../src/domain/chaos.ts) and [terrain](../../src/domain/terrain.ts) govern warning, active, recovery, completion and cancellation on the 120 Hz simulation clock. The local event stream has its own seeded RNG. The normal interval is 25 s, with 4 s warning, 6 s blackout, 5 s gap and 5 s lava. Recovery displays for 2 s. Development drills use a 1.6 s warning. Numeric parameters are provisional.

| Event | Arena compatibility | P01–P04 |
|---|---|---|
| C01 Lights Out | Exclusive. The fixed, known lava strip and original gap persist. Extra openings and active mutable lava cannot appear during blackout | All allowed. Bodies and world effects are hidden. Private power instructions remain visible |
| C02 Floor Betrayal | Exclusive. Opens one tagged floor block and restores it only with clearance | All allowed. Movement, punches, and peels use the current collider geometry |
| C03 Floor Lottery | Exclusive. One tagged tile is lethal for the active window. Left and right inner refuge remain safe | All allowed. Lava contact is recorded with the event serial and tile |
| C05/S01 Everybody Jump | Exclusive. Cooperative, grounded opportunities checked at announcement. Scripted local drill | All allowed. Only accepted manual grounded jump edges contribute |

The mutable tiles are west at x64–136 and east at x818–890, on the existing floor at y448. Swept jump tests exercise the east far lip and the west lip-to-platform route. Collision, strike occlusion, peel motion and visuals all derive from one block-state projection. A restoring opening stays physically open until no living collider overlaps the insert. A peel occupying the insert is cleared. After 3 s without clearance, the opening remains for that session. Further terrain disasters and Lights Out are ineligible with an abandoned opening.

The free-play scheduler draws C01–C03. Everybody Jump uses local scripted drills because free play provides one active control source. This preserves the synchronization contract without repeatedly asking a single touch player to control all four characters inside 500 ms. See [verification](../verification/2026-12-05-btm-025.md).

## BTM-007 private-room implementation

The same seeded C01–C03 scheduler starts in PLAYING and uses the Normal 25 s interval, 4 s warning, 6 s blackout, 5 s opening, 5 s lava and 3 s maximum occupied restoration wait. The phase clock comes from the server's 120 Hz simulation. Warnings and active boundaries, the bounded tail of phase/completion/cancellation records, block identities and explicit terrain states travel in the shared snapshot. A monotonic terrain revision changes on block state, blackout and lobby-floor changes. Clients reject a lower revision or older clock and use the latest matching world and owner snapshot for rendering and movement prediction. Interpolation history restarts when the arena revision changes.

During blackout, active living players render through the white-eye layer. Effects concealed by the server at their execution tick never paint as ordinary world cues. The reconnect canvas stays covered until it has an authoritative world with its matching owner data. Active terrain, life, and a player's current private slot are recovered from that connection. The existing abandoned-gap compatibility rule remains in force. Lobby and loading remain safe. See [network verification](../verification/2026-12-06-btm-007.md).

## BTM-008 private-room director

Private matches freeze the host's selection on start. The difficulty table above applies to the first power and disaster and to subsequently issued power intervals and expiries. An elapsed sandbox clock takes the event interval to 88% at 60 seconds and 76% at 120 seconds. It caps there. Warning, recovery, and already-issued deadlines retain their values. The clock can be replaced by objective progression in BTM-026. The former local sandbox and network proof retain their original director.

The exclusive event slot now considers C01–C06. It prefers an alternative to the last event when possible and retries in one second when no event is eligible. C05 and C06 require two or more connected living co-op players. C06 additionally checks grounded players and current knockback. The previous terrain safety and abandonment rules still apply. One compatible follow-on Lights Out may be linked to the originating challenge serial. Terminal outcomes clear pending effects.

C04 requires an enemy integration reporting the current live count. Four authored refuge sockets are checked against living-player overlap and lava. The requested wave is bounded by available safe sockets, the configured cap minus live enemies, living players plus one, and two plus escalation tier. Activation revalidates the warned sockets. The consumer claims a request once at the active start tick by serial and reports completion by serial. Lost availability cancels the request, with an eight-second active deadline when there is no early acknowledgement. The production room has no enemy consumer and C04 stays ineligible until BTM-010.

## BTM-009 power compatibility

C01–C06 keep the same scheduling and safety constraints with all eight power IDs. Wrong Place validates the authoritative open/lava/solid geometry even during blackout. Swap and P08 displacement reset Nobody Move without individual blame and cancel when the remaining time cannot fit a new hold. Shield covers punch contacts only. Freeze preserves collision, gravity and external forces. The blackout layer conceals the new status art and trails.

## BTM-010 live Enemy Invasion

Ordinary private matches can select C04. The director validates the four authored refuge sockets against terrain, lava, living players and enemies. At activation it rechecks the announced sites, reduces the wave or cancels, and never substitutes an unmarked socket. The limits remain the smallest of safe sockets, remaining difficulty capacity (4/8/12), living players plus one, and two plus escalation tier.

The domain claims each request serial once and alternates Smol and Zoomie by entity ID. Deployment acknowledges after the 300 ms entry grace inside the existing eight-second active deadline. C04 then recovers while survivors continue to count against the budget. Lobby simulation does not enable the consumer. Enemy colliders defer restoration under the same three-second abandonment rule as players.

Blackout displays red enemy eyes and suspends enemy attacks, including existing windups. S01 and S02 also suppress enemy attacks from warning through the active phase. Enemies do not participate. Displacement generated by the enemy solver is classified as external movement for S02.
