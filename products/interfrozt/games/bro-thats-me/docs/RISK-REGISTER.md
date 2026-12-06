# Risk register — revision 0.2

All risks provisional, unresolved, owners unassigned. Escalate high risks before next phase.

| ID | Risk | Severity | Mitigation / evidence |
|---|---|---|---|
| R1 | Realtime desync, especially stacks and simultaneous jumps | High | Authoritative stack carry and two-client jumps verified locally. The measured relay trace converged through 200 ms RTT with jitter. BTM-007 verifies terrain revision and activation agreement through the byte-stream relay. BTM-008 relay checks quantify S01 timing through 200 ms RTT. Native packet loss and device behavior remain open |
| R2 | Android mic/WebView failure | High | Capacitor 8.6.0 debug APK build and permission inspection passed. Android two- and four-device gate remains open T23 |
| R3 | Random combinations cause unavoidable one-life death | High | Telegraphs, validated maps, compatibility matrix, human fairness T10/T11/T26 |
| R4 | Friendly stun/griefing | High | Energy, lock immunity, bounded impulse, private mute/leave T04 |
| R5 | Forced power exploitable or impossible target | High | Explicit wasting/fallback, nonce dedupe, eligible pool T06/T08/T09 |
| R6 | Secret powers leak through shared state | High | Initial, periodic and reconnect messages inspected on independent clients. Production room and spectator paths remain open |
| R7 | Voice privacy/child safety | High | Explicit opt-in, scoped backend grants and cleanup implemented. Cloud revocation, provider retention/regions and age review remain open T23 |
| R8 | Hosting/voice cost and latency | High | Measure actual concurrent rooms and participant minutes T25 |
| R9 | Brand/asset infringement | High | Original assets, rights/title clearance T29 |
| R10 | Controls or loop not fun; rematch drops | High | Local proof first, independent squads, no premature expansion T26 |
| R11 | 1,000-power content explosion | High | Curated primitives, semantic IDs, incremental verification T30 |
| R12 | Match end/revive races or softlock | High | Terminal precedence, exact-once results T16/T17/T21 |
| R13 | Ads disrupt friend room or mislead | High | Intermission only, frequency caps, no forced start, policy gate T28 |
| R14 | XP farming/duplicate award | Medium | Server receipts/idempotency, no prototype economy T27 |
| R15 | Low-end device heat/input | Medium | Simple art, caps, physical test T22 |
| R16 | AI scope creep / AROWGO regression | Medium | Isolated workspace, small tasks, actual checks |
| R17 | Crash/disconnect loses match | Medium | BTM-006 verifies lobby migration and active-room reconnect. Crash recovery, production drain and rollback remain open T18/T25 |

BTM-009 expands the versus power pool while retaining batch deferral and authoritative fallback. [ADR 0013](decisions/0013-conditional-expanded-powers.md) keeps native TCP loss, physical Android mic capture and permission, two- and four-phone conversations, LiveKit Cloud revocation, physical-device performance and human playtests open. Swap placement and freeze interactions still require human fairness and readability review. C04 remains dependent on live enemies in BTM-010.

BTM-010 exercises the authoritative enemy consumer under [ADR 0014](decisions/0014-conditional-authoritative-enemies.md). Native TCP loss, physical Android microphone permission and capture, two- and four-phone conversations, LiveKit Cloud revocation, physical-device performance and human squad playtests remain open. Human review should assess enemy readability, soft contact and wave density.
