# BRO, THAT'S ME! — Masterplan

Revision 0.2 · 2026-12-05 · **Revised design baseline.** Supersedes v0.1's sequential room campaign, player HP and pickup model. [Design decisions](docs/DESIGN-BASELINE.md) distinguish user choices from proposals. [Current game state](docs/CURRENT-GAME-STATE.md) governs implementation claims.

## 1. Product thesis
A mobile-first social party platform fighter for 2–4 friends: Among Us-inspired repeated private-room sessions, PICO PARK-inspired fixed side-view readability, original smooth non-pixel rounded-square characters with tiny legs. Every match is a new objective and a new unpredictable sequence. Friends create the comedy through real choices, timing, communication and mistakes. No campaign progression or mandatory grind. The goal is voluntary repeat play, not maximum time spent.

## 2. Non-negotiable identity
- Landscape touch controls: LEFT and RIGHT arrows on left; UP (jump) and USE on right. USE defaults to Punch, replaced by a compulsory personal power. No joystick, inventory, skip, extra ability buttons or aiming reticle.
- One heart per player: alive or eliminated. Energy is the only continuously varying player resource. Friendly punches consume energy and impose attacker USE lock and victim movement stun plus knockback; opponent attacks in versus do not trigger the friendly penalty. Living players stack, push and block each other.
- Server distributes distinct, random, private single-use powers simultaneously to living eligible players. Powers must resolve; manual use or automatic expiry. Some can be wasted cleverly; targeted/global/self effects resist empty-space dumping. Old power does not stack with new assignment. Ultimate ambition: 1,000+ genuinely distinct curated powers, not fake variants.
- Global disasters affect all players or the map. Enemies and traps spawn; random blocks turn to lava or open into gaps; Lights Out hides the playfield except eyes. Squad challenges require synchronized actions (jump together to defuse a cartoon bomb, stand still, gather). Failure uses challenge-specific individual, collective or follow-on disaster consequences; occasionally a beneficial surprise is a proposal.
- Co-op and versus; random objective per match, duration depends on objective. Host-selected difficulty plus escalating intensity. Multi-hit enemies. Ghosts remain playable; co-op rare individual and global revival; all living players eliminated means immediate defeat. No checkpoint revives.
- Private opt-in voice, no recording by default, mute and non-mic play. Persistent lobby, automatic rematch countdown with ready/leave and break. Private rooms initially, public matchmaking later.
- XP/player levels, wins/losses, lifetime stats and cosmetic progression after core prototype. No Brodex, no power unlock grind, no combat advantage from XP or purchases. Ads are an opportunity between completed games, never in active play; humorous clearly labeled breaks and frequency caps, not mandatory ad after every match.

## 3. Repeat-play loop
Open → Create/Join private room → playable lobby → choose co-op/versus and difficulty → random compatible objective + map → brief goal reveal → match (powers, disasters, threats, squad challenges) → terminal result and funny event recap → intermission / ready or leave → next independent random match in same room. No ordered stages, exits between levels or cumulative combat buffs. Objective exit is only relevant to a match such as Escape. Match duration and timer rules in [objectives](docs/specs/match-objectives.md). Optional mixed-mode setting and party scoreboard remain unconfirmed candidates, not prototype requirements.

## 4. Prototype FIRST
A: local sandbox, one fixed-screen block map, keyboard/touch, movement/stacking, one-life hazards, energy punch and double stun, basic enemy, scripted powers and events. B: authoritative two-client risk spike; then 2–4 clients, private room and secret assignments, reconnect, real phone voice. C: integrated friend-playable: Survival + Last Bro Standing; Protect the Chicken as stretch after two pass; one map; eight initial powers; three threats/enemy types (two enough for first network proof); six event concepts including three squad/map interactions; playable ghosts, rare revival proof, results and automatic rematch. Scope and pass criteria in [prototype](docs/PROTOTYPE-PLAN.md). No production accounts, persistent XP, ads, shop, public matchmaking or catalog expansion until core loop works.

## 5. Full vision
Many authored maps selected by objective, more modes/objectives, 1,000+ powers over successive content releases, many disasters and enemies, bosses, stats and XP profile, cosmetic customization and achievements (optional), creator-friendly match recaps. No promised launch count or timeline. Content expansion must use data-driven primitives with compatibility and fairness tests. No power is locked by profile level.

## 6. Engineering
Sibling of AROWGO in Veyminore; Phaser 4/React/Vite/TypeScript/Capacitor candidate baseline, pnpm workspace, pure fixed-tick server domain; Colyseus and LiveKit candidates pending actual compatibility spikes. Server owns collision, input, timers, RNG, power privacy, outcomes and future progression receipts. Clients render and predict only allowed public movement; voice separate. No premature shared package extraction. [Architecture](docs/specs/architecture-and-data.md) · [Multiplayer](docs/specs/multiplayer-and-rooms.md).

## 7. Quality, economics and delivery
Use small backlog slices, tests and actual evidence. P0 local/network/voice proof, P1 integrated prototype, P2 friend/creator beta, P3 production gates, P4 expansion. Measure voluntary rematch rate, understood objectives, unfair deaths, power comprehension, control feel and mic/no-mic coordination. No fabricated retention or viral claims. Ads and XP are post-prototype projects; store/child privacy, voice provider, title/asset rights, device and load gates required. [Backlog](docs/execution-backlog.md) · [Release](docs/RELEASE-CHECKLIST.md) · [Growth](docs/specs/growth-and-monetization.md).

## 8. Operating contract
[Docs index](docs/README.md) · [Design baseline](docs/DESIGN-BASELINE.md) · [Decisions](docs/decisions/README.md) · [Agent instructions](AGENTS.md) · [Verification](docs/verification/README.md). User choices override obsolete v0.1 assumptions; unresolved balance/product decisions remain labeled and may be tested in the prototype. The [current state](docs/CURRENT-GAME-STATE.md) tracks prototype implementation.
