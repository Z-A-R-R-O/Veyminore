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
