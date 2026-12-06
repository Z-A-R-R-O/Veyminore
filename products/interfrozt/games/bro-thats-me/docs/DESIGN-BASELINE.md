# Design baseline and open decisions

2026-12-05 · v0.2. Confirmed below means expressly selected or requested in design discussion, **not implemented or tested**. Latest choice overrides earlier selection (private powers overrides mixed visibility; XP/statistics replaces Brodex).

| Area | User-selected direction |
|---|---|
| Presentation | PICO PARK-type side view, smooth non-pixel 2D, rounded squares with tiny legs |
| Input | Left/right arrows on left, up arrow and USE on right; default Punch |
| Session | Among Us-style repeat matches, no campaign; random objective; variable duration |
| Players | Up to four, 2–4 design baseline; co-op and versus |
| Life | One heart, no health bar or player damage accumulation |
| Combat | Punch energy; spam drains it; teammate hit stuns attacker USE and victim movement |
| Collision | Players stack, push and block each other |
| Enemies | Multi-hit, toughness varies by type |
| Powers | All eligible players simultaneously get different random powers; replace previous; owner only sees own; compulsory use/auto activation; some wasting restrictions; 1,000+ ultimate ambition |
| World | Shared disasters, random lava blocks/gaps, traps, enemies and Lights Out eyes-only |
| Squad challenges | E.g. jump together to defuse cartoon bomb; ABSOLUTE CHAOS failure consequences vary |
| Death | Playable ghost; both individual and global rare co-op revival; immediate defeat on wipe |
| Difficulty | Host-selectable with escalating chaos |
| Rooms | Private initially, public matchmaking later; automatic next-match countdown with ready/leave |
| Voice | Live squad mic, optional with mute |
| Progression | XP, player levels and stats including won/lost; Among Us-style; remove Brodex; cosmetics retained as prior direction |
| Ads | Between-game opportunities, funny rest/break copy, do not disrupt play |
| Delivery | Prototype first, discuss and refine before full production |

## Provisional decisions (not silently approved)
| ID | Prototype assumption | Question / evidence |
|---|---|---|
| O1 | Fixed-screen single map; map pool avoids immediate repeats later | Camera/map selection not explicitly chosen in earlier questionnaire; test readability |
| O2 | Only Punch consumes energy; powers free/forced even if exhausted | Confirm power cost and action lock behavior through prototype |
| O3 | All powers single-use, effect can persist briefly, no unused power crosses a cycle | Confirm whether any future multi-charge exception is desirable |
| O4 | Jump challenge 500 ms server-observed window, visible cue | Tune under mobile RTT; no client timestamp authority |
| O5 | Ready required for next match; countdown starts on results, waits for minimum two and everyone staying ready | Confirm ready/leave/AFK timeout details |
| O6 | Co-op Survival and FFA Last Bro Standing first; Protect Chicken stretch | Final objective pool, mixed-mode and five-match scoreboard unconfirmed |
| O7 | Enemy touch knockback, telegraphed lethal attacks; versus ordinary punches knockback not lethal | Validate one-life fairness |
| O8 | No-mic pings and optional practice lobby tips | Decide final onboarding; no mandatory long tutorial |
| O9 | XP formula, cosmetic unlocks, achievement scope and account linkage deferred | No grind, purchase advantage or power access gates |
| O10 | Server picks explicit consequence or bounded surprise for challenge failure | Whether to show exact consequence before challenge remains open |
| O11 | Enemies interact with traps; friendly enemy interactions evaluated | Enemy allegiance unconfirmed |
| O12 | Ads opportunity per game with frequency cap, no actual ad in prototype | Frequency, format, readiness, consent and policy pending |

When an unresolved choice blocks a prototype slice, implement the smallest reversible hypothesis, mark it as such and record observed results. Do not ask repeatedly about settled choices. Do not claim final approval of full production design.
