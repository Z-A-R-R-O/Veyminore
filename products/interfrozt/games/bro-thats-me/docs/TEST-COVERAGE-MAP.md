# Test coverage map — revision 0.2

BTM-001 room smoke checks, BTM-002 local movement checks and BTM-005 local combat checks are recorded in [verification](verification/README.md). BTM-024 verifies T06, T08 and T09 locally and the initial T30 catalog subset. BTM-025 covers local portions of T10–T13 and provides browser evidence for the mechanics used in future T26 playtests. BTM-003 verifies the network sandbox portions listed below. Objective-driven escalation, production room behavior, physical testing and group playtests remain pending. Test IDs are acceptance contracts, not evidence. Record build/commit, environment, commands, result, failures and reviewer using verification template. Mocked voice cannot certify real audio; emulation cannot certify Android.

| ID | Tier | Required coverage |
|---|---|---|
| T01 | Unit | Passed for BTM-002 locally. Fixed tick replay, both directions, movement with jump, coyote time, jump buffer, facing and two-button neutral |
| T02 | Unit | Passed for local stack support/carry, pushing, opposing block, jump detach, terrain sweeps and gap handling. BTM-005 verified rider detachment on support elimination |
| T03 | Unit | Passed locally. Energy cost including misses, cooldown, regen, exhaustion, movement unaffected |
| T04 | Unit | Passed locally. Friendly attacker USE lock, victim move/jump stun, immunity, opponent exemption |
| T05 | Unit | Passed locally. One-heart fatal hazard, simultaneous deaths, ghost collision and action |
| T06 | Unit | Passed locally. Unique simultaneous assignment for 2/3/4; eligibility/fallback, no repeat when feasible |
| T07 | Integration | Passed for isolated owner-only snapshots, updates and reconnects on actual wires. Spectator coverage pending |
| T08 | Unit | Passed locally. Manual/forced expiry exactly once; zero energy, stun, no valid target, nonce replay |
| T09 | Unit | Passed locally. FREE/TARGET/SELF/GLOBAL wasting rules, duration, chain/impulse caps, cleanup |
| T10 | Unit | Local seeded scheduling and private-room transitions checked. BTM-008 implements bounded sandbox escalation and the C04 request contract. Objective clock and live enemies pending |
| T11 | Content | The Box mutable widths and escape routes checked locally. BTM-007 verifies authoritative lava/gap transitions and abandoned openings over sockets. Broader map/objective coverage pending |
| T12 | Integration | Eyes-only blackout, retained HUD, no new invisible hazard and private-room reconnect covered in local sockets and browser. Physical-device checks pending |
| T13 | Unit/network | S01 verified on 2–4 socket clients with baseline and relayed inputs through 200 ms RTT. Active reconnect preserves the deadline. Physical/mobile validation remains open |
| T14 | Unit | S02 collective hold, voluntary reset/failure, forced displacement cancellation, reconnect and intentional leave covered. Physical squad validation pending |
| T15 | Unit | Multi-hit enemy, attack telegraph, trap death attribution, spawn caps |
| T16 | Unit | P09/C08 rare revive safe location, no post-wipe revive, one life restored |
| T17 | Unit | M01 survival, M02 last-standing/tie/timeout, immutable terminal, no stage transition |
| T18 | Integration | Sandbox join 2/3/4, fifth rejection and reconnect/expiry passed. BTM-006 private-room host migration, ready countdown, cancellation, intentional leave and empty expiry verified. Full rematch lifecycle pending |
| T19 | Integration | Sandbox malformed/oversized payload, stale epoch, nonce replay, forged identity, flood, unauthorized reconnect and cross-room isolation checks passed. BTM-006 adds invitation replay, room-scoped credentials, version gating, host authorization and creation/lookup limits |
| T20 | Network | Baseline and 50/100/200 ms RTT with 30 ms jitter spread in the 100/200 ms cases passed for the measured relay trace. Native TCP packet loss and the full per-condition interaction matrix pending |
| T21 | E2E | Home→lobby→objective→results→rematch; no forced start, reset all match state |
| T22 | Device | Android Capacitor debug APK and manifest checked. Physical multitouch, safe areas, frame pacing, heat and permission/background behavior pending |
| T23 | Live voice | BTM-004 partial. Game wire authorization, room scoping and cleanup covered. Physical mic, mute, echo, playback, interruption and four-phone gate pending |
| T24 | Accessibility | Shared Everybody Jump cue and synchronized progress are available with mic off. Full device readability and accessibility review pending |
| T25 | Load/security | Two-peer tick timing and streamed bytes measured. Room isolation and input rate limits verified. Concurrent capacity, production TLS, CPU/memory and log audit pending |
| T26 | Playtest | Pending. Local browser scenarios establish mechanics to take into human playtests with ≥5 squads |
| T27 | Later unit | XP idempotent receipt, draw/abort accounting, cosmetic no advantage |
| T28 | Later device | Ads only intermission, no-fill/failure, cap, ready block, audio lifecycle |
| T29 | Release | Signed build, install, policy/privacy/assets, rollback/support |
| T30 | Catalog | P01–P08 verified for unique semantic keys, eligible four-player pools, seeded replay, capped effects and fallback. Exhaustive overlap testing, device performance and human review remain pending |

Initial budgets: 30Hz server with p95 tick below 33ms at chosen capacity; target 60fps on selected midrange Android, record actual p95 frame time/stalls and 15-minute thermal behavior. Measure latency and voice cost before production. Verify assertions and failures, never mark a checklist passed from design alone.


BTM-002 browser coverage includes keyboard blur, two simultaneous touch contacts, touch cancellation, fixed canvas bounds, in-browser stack carry and falling through the gap. See [results](verification/2026-12-05-btm-002.md). Emulated touch leaves T22 pending.


BTM-005 browser coverage includes keyboard Punch, held-input deduplication, three simultaneous touch inputs, gap and lava elimination, ghost up/down, stack impact, simultaneous hits and terminal co-op defeat. See [results](verification/2026-12-05-btm-005.md). Ghost movement is covered locally. Future ghost abilities remain outside this milestone.

BTM-024 browser evidence includes private local switching, touch activation, forced expiry, smart wasting and reset. See [results](verification/2026-12-05-btm-024.md).

BTM-025 regression and browser evidence is in the [verification record](verification/2026-12-05-btm-025.md).

BTM-009 extends T06–T10, T12–T14, T19, T20 and T30 locally and over private sockets where noted in the [verification record](verification/2026-12-06-btm-009.md). Human readability, native transport loss, integrated device and performance contracts remain open.

BTM-010 extends T03–T05, T08–T15, T18–T20, T24, T25 and T30 for the local contracts and shared transport noted in the [verification record](verification/2026-12-06-btm-010.md). Physical, provider, native transport and group-playtest gates remain open.
