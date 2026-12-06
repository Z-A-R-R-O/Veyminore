# Execution backlog — revision 0.2

BTM-001, BTM-002, BTM-005, BTM-024 and BTM-025 have local verification evidence. Further tasks are pending. Existing BTM IDs retained where possible but scope revised; historical v0.1 remains in its original archive. Owners unassigned. Dependencies refer to BTM suffixes. P0 local/risk proof, P1 integrated prototype, P2 beta, P3 production, P4 expansion.

| ID | Phase | Deliverable / acceptance | Depends |
|---|---|---|---|
| BTM-001 | P0 | Isolated workspace scaffold; fixed side-view local room; verified build/test scripts. Complete. [Evidence](verification/2026-12-05-btm-001.md) | — |
| BTM-002 | P0 | Pure movement/stack/push/block/jump; seeded fixed tick and test schema. Complete. [Evidence](verification/2026-12-05-btm-002.md) | 001 |
| BTM-005 | P0 | Local one-heart combat, energy, double stun, gap/lava, ghosts; deterministic tests. Complete. [Evidence](verification/2026-12-05-btm-005.md) | 002 |
| BTM-024 | P0 | Local power slots, manual and forced expiry, wasting policies, P01–P04. Complete. [Evidence](verification/2026-12-05-btm-024.md) | 005 |
| BTM-025 | P0 | Local disaster/challenge proof: blackout, lava, gap, synchronized jump. Complete. [Evidence](verification/2026-12-05-btm-025.md) | 024 |
| BTM-003 | P0 | Authoritative two-client spike; movement, clock, stacking, reconnect, secret projection. Core proof verified. TCP packet-loss validation remains open. [Results](verification/2026-12-05-btm-003.md) | 002,005,024 |
| BTM-004 | P0 | LiveKit sandbox checkpoint. Physical two- and four-device gate pending. [Results](verification/2026-12-05-btm-004.md) | 003 |
| BTM-006 | P1 | Private room and playable lobby checkpoint under [ADR 0010](decisions/0010-conditional-private-room-prototype.md). [Verification](verification/2026-12-05-btm-006.md) | 003 |
| BTM-007 | P1 | C01–C03 private-room checkpoint under [ADR 0011](decisions/0011-conditional-networked-map-disasters.md). [Verification](verification/2026-12-06-btm-007.md) | 025,003,006 |
| BTM-008 | P1 | Difficulty director and S01/S02 checkpoint under [ADR 0012](decisions/0012-conditional-chaos-director.md). C04 live wave verified in BTM-010. [Verification](verification/2026-12-06-btm-008.md) | 007 |
| BTM-009 | P1 | P01–P08 implemented under ADR 0013. [Verification](verification/2026-12-06-btm-009.md) | 024,003 |
| BTM-010 | P1 | E01/E02 and live C04 under ADR 0014. [Verification](verification/2026-12-06-btm-010.md) | 005,007 |
| BTM-011 | P1 | One validated block map A01; versioned JSON, event/objective compatibility | 002,007 |
| BTM-012 | P1 | Binary life, playable ghosts, rare P09/C08 revival, immediate wipe | 005,009,011 |
| BTM-026 | P1 | M01 survival and M02 last standing outcomes; random objective routing, M03 stretch | 010,012 |
| BTM-013 | P1 | Private voice integration, mute, tokens, no-mic cue, lifecycle | 004,006 |
| BTM-014 | P1 | Landscape four buttons, own power HUD/timers/energy, SFX, accessibility | 006,009 |
| BTM-015 | P1 | Server results, actual awards, ready/leave countdown and instant rematch | 026,014 |
| BTM-016 | P1 | 2–4 physical clients, real voice, network adversity, full repeated-match evidence | 008–015,026 |
| BTM-017 | P2 | Staging TLS/health/limits, privacy and monitoring | 016 |
| BTM-018 | P2 | ≥5 independent friend squads, creator tests with consent, analyze fun/fairness | 017 |
| BTM-019 | P2 | Fix severe bugs; measure capacity, voice cost, physical performance | 018 |
| BTM-027 | P3 | XP/statistics receipt ledger, profile/account privacy, cosmetic-only progression | 019, ADR |
| BTM-023 | P3 | Bro Break intermission ad experiment, caps, consent, policy, no forced start | 019, ADR |
| BTM-020 | P3 | Title/IP/assets, store/audience/security/privacy/accessibility review | 019; 023/027 if enabled |
| BTM-021 | P3 | Signed release, staged rollout, support, rollback, approval | 020 |
| BTM-022 | P4 | Curated power batches toward 1,000+, new maps/disasters/enemies/objectives | 018, catalog gate |
| BTM-028 | P4 | Public matchmaking and moderation/safety, load and regional scaling | 021, ADR |

P0 gate: local sandbox first, then working network and mic risk proof. P1 gate: actual 2–4 devices repeat both objectives, private timed powers, one-heart mechanics, disaster/challenge and revival proof, voice and rematch. P2 gate: qualitative fun/fairness and measured reliability/cost. P3 requires real approval; optional XP/ads may be deferred if explicitly excluded. P4 expansion is not a launch requirement. No dates or completion claims.
