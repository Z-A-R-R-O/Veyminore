# Current game state — 2026-12-06

The Box is a fixed-screen local chaos sandbox. Movement, combat, powers, terrain, hazards and challenges run on the same 120 Hz simulation. One character is controlled at a time.

| Area | Current behavior |
|---|---|
| Movement and combat | Swept collision, pushing, stack carry, directional energy punches and teammate double stun |
| Personal powers | Eight compulsory powers with seeded unique batches, owner-only local projection and automatic expiry |
| Arena disasters | Free play selects Lights Out, Floor Betrayal or Floor Lottery every 25 seconds when eligible. Warnings precede darkness, collider removal and lethal lava |
| Mutable terrain | Two authored floor tiles. Floor Betrayal waits for clearance before restoring. If clearance times out, the tile stays open for the session |
| Everybody Jump | The local developer drill feeds player input into the same jump solver used by the controls. The bomb defuses when all captured living participants make qualifying jumps within 500 ms |
| One heart | Gap and lava deaths produce controllable ghosts. Co-op wipe cancels events and clears power effects |
| Developer tools | Reproducible scenarios for all four events, reset, failure consequences and interaction with personal powers |

See [controls and drills](../README.md#play-the-local-sandbox), [disaster implementation](specs/chaos-engine.md#btm-025-local-implementation), and [verification](verification/2026-12-05-btm-025.md). Four-player sparring can receive four distinct powers. Group Hug remains co-op only. The optional network sandbox runs the same game on an authoritative server for up to four independent clients. Each client controls one character and receives only its own private power slot. A 20-second reservation restores the same avatar and current slot on reconnect. The [BTM-003 verification record](verification/2026-12-05-btm-003.md) covers the verified proof and remaining TCP packet-loss, physical-device and group-playtest gaps.

The network sandbox offers opt-in squad voice when LiveKit is configured. Its mic starts off, stops on mute or leave, and requires a fresh opt-in after reconnect. The shared Everybody Jump cue works with voice off. The [BTM-004 checkpoint](verification/2026-12-05-btm-004.md) records available checks. The physical Android gate remains open.

Private rooms at `?rooms` support invite codes, 2–4 players, roster and color selection, host migration, readiness and a fresh sandbox start. The waiting room has no lethal hazards or scheduled chaos. The older `?network` proof and the local sandbox remain available. The [BTM-006 checkpoint](verification/2026-12-05-btm-006.md) records the local evidence. Physical and hosted gates remain open under [ADR 0010](decisions/0010-conditional-private-room-prototype.md).

Private matches synchronize Lights Out, Floor Betrayal and Floor Lottery through the same authoritative simulation. Clients use server terrain revisions and phase transitions for prediction and rendering. The lobby and loading retain the safe floor. Death, restoration and cancelled events remain server-owned. See the [BTM-007 verification record](verification/2026-12-06-btm-007.md) and [conditional decision](decisions/0011-conditional-networked-map-disasters.md).

BTM-008 private matches lock the host-selected Chill, Normal or Cooked difficulty. The sandbox director escalates future event frequency at 60 and 120 seconds, retains the map safety rules and schedules Everybody Jump and Nobody Move in co-op. C04 has an operator-tested spawn request and stays unavailable without real enemies. See [verification](verification/2026-12-06-btm-008.md) and [ADR 0012](decisions/0012-conditional-chaos-director.md).

BTM-009 adds Wrong Place, Chill Bro, Not Today and Everybody Jump! to the shared authoritative catalog. Private-room protocol 4 carries public freeze and shield deadlines while preserving private owner slots. [Verification](verification/2026-12-06-btm-009.md) and [ADR 0013](decisions/0013-conditional-expanded-powers.md).

BTM-010 private matches can deploy authoritative Smol and Zoomie waves through C04. The shared state carries enemy positions, toughness, telegraphs and recent defeats. Both types have two toughness, and their attacks cause knockback without changing the one-heart rule. [Verification](verification/2026-12-06-btm-010.md) and [ADR 0014](decisions/0014-conditional-authoritative-enemies.md).
