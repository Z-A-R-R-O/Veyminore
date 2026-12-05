# Prototype plan — build the fun before the product

Revision 0.2 · Prototype exit gates remain open. This is a reversible learning build, not production. The complete game vision is in the masterplan; do not implement it wholesale.

## A. Local mechanics sandbox (first)
One fixed-screen authored block map, four placeholder rounded squares (one controllable, test dummies/local debug controls), left/right/up/USE on touch and keyboard. One life, energy punch, double stun, knockback, stacking and gap/lava elimination. Two basic multi-hit enemies; debug deterministic event buttons to trigger private power, forced expiry, Lights Out, gap, lava, Everybody Jump and Nobody Move. Test with scripted input; local dummies are not online multiplayer. No login, XP, ads or store. Exit gate: responsive movement/jump and combat, no clipping/stunlock, power resolution exactly once, telegraphed hazard, one-heart death and ghost transition. Record screen video only with appropriate consent.

## B. Network and voice risk proof
Two independent browser clients with authoritative server, then 2–4 clients, server clock, collision/stacking and private unique assignments. Test actual wire secrecy, forced expiry, challenge timing, reconnect. Separate native microphone spike on two physical Android devices, then four; mic denial/mute/leave and no-mic cue. Do not call browser emulation physical verification. Exit gate: compatible locked stack, synchronized outcomes, usable network performance, genuine phone audio and explicit limitations. No content expansion until risk gates pass or ADR justifies change.

## C. Integrated friend prototype
One map; co-op Survival and versus Last Bro Standing; Protect Chicken stretch. Eight distinct powers P01–P08 + P09 revival proof. Six events C01–C06, plus C08 rare revival proof; S01/S02 challenges, S03 stretch. Two enemy types required, third stretch. One-life ghost, rare individual/global co-op revival, wipe terminal, automatic rematch, mode/difficulty selection (Normal first then Chill/Cooked test), private voice. Basic results and actual counters only, no durable XP. Invite actual friend groups.

## Playtest protocol
Target ≥5 independent squads, 2–4 players, at least one no-mic group. Observe one basic match and several randomized matches, record objective comprehension, time to first useful action, incorrect control presses, power resolution comprehension, unfair death causes, rematch choices and unsolicited laughter/frustration. Ask why they stopped. Record denominator and limitations. No leading coaching or recording private audio without separate consent. Candidate exit criteria: all groups understand goal and USE after brief reveal; no severe desync/softlock/mic leak; voluntary rematches occur and participants can identify meaningful skill; repeated grief or unavoidable death triggers redesign. Quantitative retention targets set after baseline, not invented.

## Explicitly deferred
No 1,000-power catalog implementation, full maps/modes, cosmetics shop, XP/account persistence, public matchmaking, ads, ranked modes or replay recording. Prototype is not a release. See BTM-001 in the verification index and follow [backlog](execution-backlog.md) and [verification](verification/README.md).
