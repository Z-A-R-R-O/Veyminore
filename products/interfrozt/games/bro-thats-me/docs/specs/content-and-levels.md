# Content and map validation (legacy filename retained)

Revision 0.2 · 2026-12-05. User-selected direction is recorded in [design decisions](../DESIGN-BASELINE.md); numerical defaults and unconfirmed details are prototype hypotheses, not verified behavior.

Maps are independent match arenas, never sequential levels. Entire shared side-view screen initially; original smooth vector geometry. Create one authored block map for prototype, then a validated pool by objective. Random selection, not random campaign generation. Select from compatible maps without immediate repeat when alternatives exist (proposal).

| Map | Layout | Supported concepts |
|---|---|---|
| The Box (A01) | Compact rectangular room, ground tiles, 2 elevated platforms, one gap | Survival, Last Bro Standing, Protect Chicken stretch |
| Trust Issues (A02) | Multiple gaps, bridge segments | Opening gaps, rescue, platforming |
| Upstairs Bro (A03) | Vertical stacked platforms | Stacking, high ground |
| No Safe Place (A04) | Grid of individually mutable tiles | Lava lottery, changing safe zones |

Map schema: stable mapId, contentVersion, dimensions, immutable bounds/kill planes, terrain collider list, mutable block IDs and allowed states (solid/warning/lava/open/restoring), spawn slots (4), revive sockets, enemy/trap sockets, objective zones/objects, compatibility tags, safe route samples, minimum jump clearance and author notes. Use checked-in JSON, versioned changes, no untrusted scripts. Separate draft candidates from approved content. Validate IDs, bounds, overlaps, legal spawn clearance, objective reachability and at least one safe route for living players for every eligible disaster. Validate gap width against measured jump range and safe landing margins. Stacking optional, not required for a solo surviving co-op objective unless specifically supported. Ensure no spawn or target inside closed block; restore after clearance or safe relocation with cue, not silent crush.

Map disasters mutate tagged blocks only. Lava visual and shape pattern precede lethal activation; open gaps visibly telegraph. Keep enough reachable safe surface for current participants. Never overlap newly lethal hazard with eyes-only blackout. Trap spawn budget and immutable refuge checks mandatory. Test deterministic replay for map+seed, multi-size players, overlapping hazards and expiry. Include objective-specific object safety and versus fairness (symmetrical starting opportunity). No exit/checkpoint revive; exit is only an objective mechanic.

Acceptance: all four spawn slots valid, no unreachable objective, each selected disaster has tested transition/restore; map reset returns canonical initial state; all players see identical mutable block states.

BTM-007 synchronizes The Box's west and east mutable blocks and terrain revision in private matches. Collision uses the same block projection as rendering. A deferred insert stays open for the current session if still occupied after the restoration deadline. See the [disaster implementation](chaos-engine.md#btm-007-private-room-implementation).
