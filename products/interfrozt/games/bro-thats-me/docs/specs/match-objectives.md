# Random match objectives and repeat play

Revision 0.2 · 2026-12-05. User-selected direction is recorded in [design decisions](../DESIGN-BASELINE.md); numerical defaults and unconfirmed details are prototype hypotheses, not verified behavior.

One independent match per randomly selected compatible objective/map, never an ordered campaign. Host selects co-op/versus and difficulty; RNG picks eligible objective after readiness. No repeat when alternatives exist (proposal); record seed server-side. Brief goal card gives win condition, timer and challenge tips. No change of objective mid-match except explicit future mode contract. Minimum two players; match size locked at start. No late joins except reconnect.

| ID | Objective | Team | Win / loss / timeout | Candidate duration | Phase |
|---|---|---|---|---|---|
| M01 | Survive the Chaos | Co-op | At least one alive when time expires; wipe loses | 120s | Prototype |
| M02 | Last Bro Standing | FFA | Last living player wins; simultaneous final deaths or multiple living at cap = draw (proposal) | cap 180s | Prototype |
| M03 | Protect the Chicken | Co-op | Protect objective object until timer; object destroyed or wipe loses | 120s | Stretch |
| M04 | Get Out | Co-op | At least one living player reaches opened exit; wipe/timeout loses | ≤180s | Later |
| M05 | Collect the Stuff | Co-op | Shared quota reached; wipe/timeout loses | 90s | Later |
| M06 | Who's This Big Guy?! | Co-op | Defeat boss with surviving player; wipe/timeout loses | ≤300s | Later |
| M07 | Enemy Hunter | FFA | Most enemy eliminations at timer; tie draw; ghost scores stop | 120s | Later |
| M08 | Not My Problem | FFA | Last survivor of cartoon hot-potato game | ≤120s | Later |
| M09 | King of the Hill | FFA | Most control ticks, tie draw | 120s | Later |
| M10 | Bro Thief | FFA | Hold objective longest, tie draw | 120s | Later |
| M11 | 2v2 Chaos | Teams | Objective-specific team win, only four players | ≤180s | Later |
| M12 | Catch Me If You Can | Asymmetric | Chaser catches or runner survives, clear role at start | ≤120s | Later |

Each objective defines eligible powers, threats, revival and challenge participation. Co-op challenge applies to all living players at announcement; if a player dies before success, fail or recalc by explicit challenge contract. FFA challenges can be collective survival prompts, but do not enable ghost interference; PvP penalties cannot unfairly award a winner after match terminal. Revivals disabled for Last Bro Standing. In co-op wipe takes precedence over objective victory in same fatal tick (proposal); no draws counted as losses. Track aborted/disconnected outcomes separately.

## Repeat loop
Results immediately after terminal state; concise actual awards, objective result and timeline. Same lobby persists. Automatic countdown (candidate 10s), ready/leave/break options. Begin when at least two connected staying players ready and intermission blockers cleared; all ready can shorten countdown. No forced start for unready players; after bounded idle timeout offer leave/wait, not silent removal. Re-select objective and map with fresh match ID and seed. Guest sessions remain room scoped. Optional mixed mode selection and aggregate party scoreboard are future proposals, not locked. No campaign progress, no power carryover.

Acceptance: same room plays three different independent matches, mode and win criteria visible, co-op wipe immediate, FFA winner/draw deterministic, ready state and result receipts idempotent, no rematch if below two.
