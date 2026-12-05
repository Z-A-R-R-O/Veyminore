# Player XP, profiles, statistics and cosmetics

Revision 0.2 · 2026-12-05. User-selected direction is recorded in [design decisions](../DESIGN-BASELINE.md); numerical defaults and unconfirmed details are prototype hypotheses, not verified behavior.

Post-prototype only. Among Us-style player identity: display name, avatar/color/cosmetics, level and XP progress, lifetime games played/won/lost, win rate, time played, mode breakdown. No Brodex, no discovery encyclopedia, no power collection gates. All eligible powers accessible from first match. Player level represents experience, not damage, energy, odds or matchmaking strength. Achievements/cosmetic titles are optional and must not encourage sabotage.

## XP candidate
| Event | XP hypothesis |
|---|---:|
| Eligible completed match (including loss/draw) | 50 |
| Win | 50 bonus |
| Successful squad challenge | 10 each, capped at 30 |
| Valid revive | 15 each, capped at 30 |
| Survive to victory | 20 |
| Difficulty bonus | 0–25, calibrate |

Cap total per match (candidate 200); no completion XP for abandonment, voided matches or practice. No purchases grant XP/strength advantage. Level curve provisional (e.g. 1,000 XP per level initially); tune only after data, publish clear thresholds, version formula. Award participation independent of mic use. Do not reward intentional friendly hits with XP. Player profile persistence requires separate guest/account/linking, recovery, deletion and consent design; no reuse of AROWGO wallet assumed.

## Server-issued match receipts
Unique matchId + playerId receipt, objective/mode/difficulty/rulesVersion/result/participation timestamps and bounded stats. Finalize once with idempotent transaction; duplicate reconnect/retry cannot grant again. Aggregate completed games = win + loss + draw; aborted/disconnected tracked separately (policy pending), not silently counted as loss. Win rate = wins / completed games (define zero denominator as N/A). Separate co-op and versus; team wins apply to eligible members. Lifetime playtime counts active participation, not ads/lobby. Detailed stats: enemies eliminated, punches landed/attempted, powers manual/forced, friendly hits, revives, deaths, challenges completed, disasters survived. No speech analytics or voice-based rewards. Event attribution by server; awards humorously worded, no slurs or personal humiliation.

Cosmetics: colors, hats, outfits, expressions, nameplates, death effects. Unlock through levels/achievements or separately reviewed purchases; no gameplay advantage or loot boxes in baseline. Stats privacy default private profile view; sharing deliberate. Account linking, storage authority, migration, fraud and purchase restoration require ADR before implementation. Acceptance: exact-once receipts, draw/abort arithmetic, no XP from replayed events, mode stats sum, XP formula version, profile reset/deletion and no gameplay impact.
