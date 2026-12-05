# Multiplayer, private rooms and rematches

Revision 0.2 · 2026-12-05. User-selected direction is recorded in [design decisions](../DESIGN-BASELINE.md); numerical defaults and unconfirmed details are prototype hypotheses, not verified behavior.

Private 2–4 players, guest code/link (opaque room ID, six-character code candidate), room-scoped session token. Rate-limit create/join; reject full, expired, blocked, started except reconnect, incompatible protocol/content. Host chooses mode/difficulty in lobby; migrate to longest-connected remaining player on departure. Match server remains authority regardless of host. Playable lobby can exercise controls without stats/XP or lethal elimination. Public matchmaking later, separate safety/operations gate.

State machine: LOBBY → READY_COUNTDOWN → LOADING → PLAYING → RESULTS → INTERMISSION/READY_COUNTDOWN → LOADING. Terminal result immutable. Initial and rematch countdown only start next game when at least two connected staying players ready and no intermission blocker; all ready may shorten countdown. Explicit leave cancels ready, unready stays lobby; bounded timeout shows wait/leave, never silently force match. Lock roster at match start. Rematch resets map, player life/energy, effects, stats, RNG and matchId; same room/voice persists. No stages/checkpoints.

| Intent | Authority |
|---|---|
| create/join | membership, code and version validation |
| ready/leave/selectColor | phase and roster validation |
| setMode/setDifficulty | host only, lobby phase |
| input(seq, epoch, move, jumpEdge, useEdge, slotNonce?) | bounded input, ack; server resolves actions |
| voiceToken | membership, scoped short-lived token |
| breakReady | explicit ready status, never ad reward authority |

Server sends shared snapshots and owner-only state. No private power identity in shared schema, logs visible to other players, or spectator packets. Test by inspecting actual wire messages, not hiding UI. Schema bounds, sequence dedupe, rate limit, stale epochs and nonce validation. Manual/auto resolution exact once.

Candidate 30Hz tick/15–20Hz patch, remote interpolation ~100ms. Network tests 50/100/200ms RTT, 30ms jitter, 1–3% loss. Input silence >250ms releases movement, disconnected avatar vulnerable and scheduled power may still auto-resolve; reserve slot 20s candidate. Rejoin restores full authoritative state and own private slot, new epoch, no free revive or old edge replay. After grace remove participant, adjust objective/challenge policy; if fewer than two remaining in versus due to disconnect, abort unless legitimate terminal outcome already committed. Co-op may continue with surviving connected player if objective feasible; no free win from abandoning. Empty room expires. Server crash aborts active match; no fake recovery. Test reconnect during blackout, auto-use and result countdown.

Acceptance: 2/3/4 clients, fifth rejected; host migration; private assignments; identical global timer/outcome; simultaneous challenge jump under latency; disconnect/reconnect; automatic rematch no forced start; malformed inputs/room isolation; no secret cross-room leakage.
