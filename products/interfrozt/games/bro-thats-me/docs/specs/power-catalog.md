# Power catalog authoring and expansion

Revision 0.2 · 2026-12-05. User-selected direction is recorded in [design decisions](../DESIGN-BASELINE.md); numerical defaults and unconfirmed details are prototype hypotheses, not verified behavior.

Goal: 1,000+ distinct powers in eventual version, not launch commitment. Start 8 initial powers + revival proof P09. Do not auto-generate a thousand untested combinations. Design categories: impulse/combat, mobility, transformation, targeting/control, environmental, summons, support, deception, team-wide, chain reactions. Reuse bounded effect primitives and parameters. A semantic difference must change a meaningful decision, target pattern or consequence, not merely icon/color/name.

## Authoring workflow
1. Write power ID/name, one-line player instruction, normal use, clever waste, unavoidable consequence, manual failure, forced fallback and permitted modes.
2. Choose reusable primitive + targeting policy; add new primitive only for materially new mechanic. Define energy (prototype free), duration, max targets, max impulse, spawn cap, allowed maps, visual/audio cues, expiry/death cleanup and conflicts.
3. Validate schema, unique ID/semantic key, bounded numeric fields, compatible target availability, no script injection. Require enough eligible safe powers for four unique draws.
4. Unit/property tests for manual use, no target, forced use under stun/zero energy, death, reconnect, repeat nonce, target tie, overlap and end cleanup. Pairwise risk-based compatibility tests and seeded fuzz tests, not exhaustive 1,000² manual combinations.
5. Human review: comprehension within a few seconds, at least one meaningful use, distinguishable effect, skill/waste strategy, no unavoidable wipe. Verify performance and accessibility.
6. Promote reviewed JSON from candidates to canonical versioned catalog; retain change history. Disable broken IDs by server allowlist; existing matches retain pinned version or end honestly on incompatible emergency patch.

Sample design card (not executable): P02 Group Hug; GLOBAL; all living eligible friends; pull toward owner using bounded impulse; manual/forced same effect; cannot waste by isolating; safe positioning is strategy; reject no-target assignment; fallback self hop if targets disappear; cap attraction, no wall teleport, no recursive triggering. Tests: four distinct assignments, secret projection, manual use vs expiry, gap adjacency, no indefinite locks.

Expansion batches should be small; acceptance requires actual verification and catalog coverage report. No Brodex or player power unlock list.


## BTM-024 implemented catalog

[Catalog definitions](../../src/domain/power-catalog.ts) bind stable IDs and semantic keys to named effects. [Power tuning](../../src/domain/powers.ts) contains the experimental parameters. Times are converted to ticks on the 120 Hz sandbox clock.

| Power | Policy and eligibility | Provisional effect |
|---|---|---|
| P01 Mega Punch | FREE, any living owner | Instant forward sweep using the punch solver. 88 units beyond contact distance, 25-unit strike half-height, 360 horizontal and 145 upward impulse. Friendly double stun applies. Empty swings spend the slot |
| P02 Group Hug | GLOBAL, cooperative owners with an eligible living teammate at assignment | All living teammates are pulled with a normalized vector, up to 230 horizontal and 125 vertical units/s. Loss of every eligible teammate triggers a 125 units/s owner hop |
| P03 Rocket Bro | SELF, any living owner | 380 horizontal units/s in the current facing direction and 95 upward. The existing swept movement solver and fatal hazards still apply |
| P04 Banana Bro | FREE, any living owner | Radius 7, initial speed 290 horizontal and 115 upward, 1,050 units/s² gravity and 700 max fall speed. Six-second lifetime, four active peels with oldest recycling, and 250 ms owner grace. One contact consumes the peel. Slip lasts 550 ms with 18% traction and 155 horizontal impulse, followed by 800 ms additional slip immunity |

Power impulses share the combat caps of 385 horizontal and 180 upward units/s. Group Hug is unavailable in sparring. A four-player sparring batch therefore defers with this catalog. TARGET is tested at the policy boundary with explicit manual selection, deterministic first eligible forced target and the bounded fallback-hop contract. The playable catalog contains P01–P04. See [BTM-024 verification](../verification/2026-12-05-btm-024.md).

## BTM-009 implemented expansion

P01, P03 and P04 are eligible in both modes for every living player. P02 still requires a living cooperative teammate. P06–P08 are available in both modes for every living player. P05 is available in both modes when two safe reciprocal placements exist. Retained disconnected living participants remain in the batch. Ghosts do not participate. Four-player versus has at least six eligible definitions even with no safe swap. A genuinely insufficient pool still defers atomically.

| ID and policy | Target and use | Provisional effect, fallback and presentation |
|---|---|---|
| P05 Wrong Place · TARGET | A random other living teammate in co-op or opponent in versus. Both locations must rest on current solid terrain and clear both lava and third-party bodies. Facing has no effect. No valid manual target retains the slot | Atomically exchange positions. Zero swapped velocity and knockback, clear jump buffers and support links, and let riders reattach through collision next tick. Forced expiry without a safe pair hops the owner at up to 125 units/s. Violet swap trail |
| P06 Chill Bro · FREE | Nearby living players other than the owner in a 112-unit radius. Isolate to spend it harmlessly | Lock voluntary movement, jump and new manual USE for 750 ms, followed by 1.5 seconds of freeze immunity. Gravity, collision, external impulses, attacks already in flight and forced expiry continue. Icy overlay |
| P07 Not Today · SELF | Owner arms or refreshes one charge. Time activation to absorb the next punch | Lasts up to five seconds. Absorbs one normal or Mega Punch contact, including knockback, recoil, and both friendly-fire penalties for that contact. No reflection, terrain immunity or stacking. Gold bubble |
| P08 Everybody Jump! · GLOBAL | All grounded living players, including the owner and grounded riders. Arrange footing before activation | Upward launch at 280 units/s, coalesced for overlapping P08 resolutions. No airborne double jump. If nobody qualifies, consume with a visible cue and no displacement. Upward chevrons and a personal power label distinct from the map challenge |

Unresolved assignments and target eligibility stay server-only. Death clears status and slots. Shield and freeze use authoritative expiry ticks. Blackout conceals the world and power art. The previous BTM-024 versus limitation described above is historical. [Verification](../verification/2026-12-06-btm-009.md)

BTM-010 extends the [enemy eligibility matrix](powerups.md#btm-010-enemy-eligibility). Mega Punch can defeat a two-toughness enemy, Chill Bro can interrupt an enemy attack, and Wrong Place rejects enemy-occupied destinations. The other powers keep player-only targeting.
