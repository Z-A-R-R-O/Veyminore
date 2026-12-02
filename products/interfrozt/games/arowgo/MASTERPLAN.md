# AROWGO — product, quality and launch master plan

Date: 2 December 2026. Status: proposed execution plan, grounded in checkout `5dbafe2`. This document defines the intended product and acceptance gates; it does not claim that planned behavior is implemented. Changes to scoring, assistance, monetization or player entitlements require an explicit product decision before implementation.

[Current implementation](docs/CURRENT-GAME-STATE.md) · [Gap register](docs/GAME-EXPERIENCE-GAPS.md) · [Backlog](docs/execution-backlog.md)

## Execution status — 2 December 2026

Daily date/local reward recovery and server account daily claims are implemented and tested in development (`a901921`). Account launch-path audit is complete; **production remains blocked**. See [account launch audit](docs/ACCOUNT-LAUNCH-AUDIT-2026-12-02.md) for 14 blocker groups and acceptance gates. Durable session bootstrap, authenticated continuity and persistence/restart behavior are now repaired with 112 targeted tests passing. Daily entitlement/spending accounting and daily backup coverage are now repaired for new reviewed imports (133 targeted tests; desktop/mobile review checks). Existing wallet shortfalls are not auto-adjusted. Next work: the supported launch account/onboarding contract (A07), while deployment, abuse protection, full-capacity provider tests and recovery gates remain open. Baseline table below retains the original planning snapshot. No production capability has been enabled.

## 1. The game we want

**A beautiful, mobile-first arrow puzzle game in which players understand the rules quickly, discover satisfying plans, and trust that their progress is safe.**

The central experience is: inspect the board, understand dependencies, choose an order, watch arrows move like snakes, learn from the outcome, and feel ownership of the solution. The game should reward thought without requiring frantic tapping. Difficulty should feel earned; failure should teach something useful.

The product promise is not “the most arrows,” “an IQ test,” or “the rarest loot.” It is an enjoyable sequence of clear, consequential puzzles with a recognizable fantasy identity.

Primary audience hypothesis: mobile puzzle players seeking short sessions and increasingly thoughtful challenges. Secondary audience: players who enjoy collection and mastery. Validate both with observed play rather than assuming demographics or retention.

## 2. Non-negotiable standards

1. Rules shown to the player match the solver, animation, save replay and reward validator.
2. Every shipped puzzle is solvable and its intended decisions are explainable.
3. Dense boards remain readable and touchable on the supported small-phone baseline.
4. A failed attempt explains the relevant rule without requiring a solution spoiler.
5. No silent progress replacement, currency addition across conflicting snapshots, or lost entitlement during migration.
6. Every paid or earned reward has an explicit source and duplicate protection.
7. Cosmetic quality never compromises arrow-head visibility, direction or mechanic recognition.
8. Reduced motion, non-color mechanic cues and accessible labels are part of acceptance.
9. Test claims name the build, environment and scope. Passing automation is not proof of enjoyment or production readiness.
10. Existing earned stars, balances and owned cosmetics are preserved when systems change.

## 3. Where we are

| Area | Verified development baseline | Remaining uncertainty |
| --- | --- | --- |
| Campaign | 220 levels, eight chapters, static content, solver and migration coverage | Human pacing, repetition, fairness and completion times |
| Mechanics | Snake exits, keys/locks, anchors, removal deadlines, ice, phase/beat/window gates, numbered switches | Combined-rule comprehension on dense boards |
| Presentation | Worlds, profiles, results, collectibles and generated assets | Consistency, restraint and low-end device performance |
| Accounts | Google/PlayFab identity, snapshot sync and separate server-wallet preview | End-to-end production acceptance and larger live-history recovery |
| Daily | Seeded puzzle, local streak and local rewards | Midnight lifecycle, reward receipt presentation, crash consistency, account rewards |
| Verification | Last recorded merge run: 962 tests in 75 files; build and targeted mobile daily check passed | Fresh complete release regression, physical phones, live deployment |

The December review was source/document analysis, not a fresh playthrough of every level. Several discovered daily issues are code-level findings awaiting focused reproduction. Some older documents retain stale counts or overly broad “Resolved” labels.

## 4. Scope discipline

Pause new campaign worlds, additional mechanics and broad cosmetic expansion until the current game passes the core experience gates. Preserve the existing 220 levels; curate them rather than treating their count as a launch requirement.

Launch scope: guest campaign, understandable mechanics, practice, reliable results and progress, coherent account/cloud behavior where enabled, a modest polished collection, and Daily Challenge only if its lifecycle and rewards pass acceptance.

Deferred: multiplayer, public rankings, social systems, another currency, additional worlds and a complete InterFrozt authoring web platform. Keep architectural seams for future tools, but do not make a studio platform a prerequisite for finishing this game.

The previous 100-skin target remains a backlog aspiration, not a reason to delay core quality. If it becomes a firm launch requirement, budget and review it as a separate content milestone.

## 5. Puzzle quality and campaign curation

### What makes a good AROWGO level

A level needs a distinct idea: a prerequisite to recognize, a meaningful ordering choice, a useful comparison between routes, or a taught mechanic applied in a new way. The player should be able to describe the insight after solving it.

Authoring record for each level:
- Stable ID, content version, seed/source and solution verification.
- Intended lesson or central decision in one sentence.
- Mechanics required and where each was previously taught.
- Opening choices, meaningful losing choices, dependency depth and density.
- Failure horizon and how the player can recognize the risk before committing.
- Structural rating with versioned calibration; human measurements kept separate.
- Human solve time, retries, help use, confusion notes and disposition: keep, tune, replace or reserve.

A numeric score alone cannot approve a level. Random-legal win probability is not human success probability. A long failure horizon is not proof that the player must plan that many moves ahead.

### Difficulty shape

Use teach → practice → combine → challenge → recovery. New-world introductions may be easier than the preceding climax. Make that intentional rather than promising uninterrupted numerical escalation.

Use crowded boards only when they add a meaningful decision. Alternate demanding puzzles with shorter insight puzzles. Avoid forty levels that differ mainly in shape and constraint placement.

Review a representative sample first: onboarding, each new mechanic, every world transition, dense mid-game boards and each finale. Expand review to neighboring levels when a sample reveals a problem. Every level eventually needs an editorial decision; full human completion coverage must be recorded honestly.

### Failure and inspection

Keep the hold preview neutral: show the selected route, blockers and immediate state changes. Do not label the winning move.

For loss, identify what became impossible and which rule caused it. Prototype an optional “What happened?” explanation using the relevant move and affected gate/deadline. Test whether players can explain the failure afterward. Do not automatically reveal an entire solution.

Undo or checkpoint recovery is a proposal, not committed scope. Evaluate its effect on challenge, reward validation and save replay before adding it.

## 6. Scoring, assistance and mastery decision

Current behavior: completion/accuracy/speed stars, free Hint and Erase, assistance-compatible stars, and a gem time boost. Preserve this until a replacement is deliberately approved.

Recommended direction for evaluation:
- Keep ordinary completion welcoming and accessible.
- Record unassisted completion separately as mastery.
- Keep speed as an optional record/challenge rather than the definition of thoughtful play.
- Mark boosted or assisted records clearly; do not rank them as equivalent to unassisted records.
- Never remove stars previously earned under earlier rules.

Before implementing, choose between retaining current three stars with separate mastery badges, or introducing a versioned new scoring model. Write migration examples for a completed level, an active attempt and a restored older save. No scoring change ships without those tests.

## 7. Visual and interaction system

The puzzle is the visual priority on the play screen. World scenes provide identity around it; they must not compete with arrows and mechanic symbols.

Create a small documented design system covering spacing, corner radii, button states, type sizes, icon sizes, shadow strength, color roles and motion durations. Use expressive display type for short titles and readable text for instructions and dense numeric information.

Screen acceptance:
- Home: obvious Continue, secondary Daily, unobtrusive profile/currencies.
- Worlds: readable level nodes, clear availability and clean chapter navigation.
- Play: largest practical board, visible direction, stable HUD, no decorative toast obscuring decisions.
- Results: outcome, earned rewards, meaningful performance and clear Next/Retry/Home actions.
- Profile: identity, understandable achievements and easy editing.
- Shop: ownership, price, currency, contents and odds are clear before purchase.
- Account: explicit signed-in identity, save ownership, sync state and recovery options.

Mechanics need shape plus number/symbol as well as color. Use shared asset sizing and padding rules. Review frames, avatars, keys, gates and feedback bubbles at their smallest actual runtime size.

Motion should clarify cause and effect: commit → snake movement → gate/key response → board settles → outcome. Prevent stacked celebrations from hiding the last move. Reduced motion keeps the same information without mandatory travel or flashes.

## 8. Daily Challenge completion

First work package:
1. Reproduce midnight rollover with a controlled clock. Bind puzzle, save key, displayed date and reward date to one explicit challenge ID.
2. Define what happens when a puzzle is started before midnight and completed afterward.
3. Separate pending reward, committed receipt and victory presentation. Render celebrations from the receipt, not from a changing “completed today” flag.
4. Use a recoverable transaction/receipt design for local reward updates. Test interruption at every write boundary, not only thrown storage errors.
5. Test replay, reload, multiple tabs, clock rollback, time-zone changes, missed days and storage failure.
6. Decide global challenge time versus local calendar time. A server-authoritative daily economy needs trusted server time.
7. Keep account-wallet daily rewards explicitly unavailable until server validation and idempotent receipts exist. Never mint a server balance from a client flag.
8. Move expensive generation away from unnecessary app startup work if profiling shows blocking; precompute approved puzzles or generate off the main thread if needed.

Exit: the same challenge cannot grant twice; a new day cannot silently reuse an old board; failure/recovery preserves existing balances; result presentation matches the actual receipt.

## 9. Account, cloud and currency completion

Document the three current authorities: guest local storage, legacy PlayFab snapshots and account-wallet ledger. Choose the supported launch journey and make mode transitions explicit. Do not leave players to infer which balance or save is authoritative.

Required scenarios:
- Guest plays, signs in and chooses an explicit association/migration path.
- Existing account opens on a second device with unrelated guest progress.
- Two devices complete levels or edit appearance concurrently.
- Network failure before request, after server commit and before client receipt.
- Sign-out, expired sessions, account switching and offline return.
- Corrupt or missing fragments, stale revisions and previous-generation recovery.
- Full 220-level history plus backups/migration records against real isolated provider objects.
- Interrupted server restart, backup restoration and reconciliation of rewards.

The production client currently blocks wallet initialization outside DEV. Resolve this only alongside a configured production service, secure session behavior, allowed origins, durable storage and tested recovery. Removing the guard alone is not production readiness.

Server balances and entitlement changes require idempotent operations. Never resolve a conflict by adding balances, taking the higher balance or silently accepting the last snapshot. Maintain recovery copies and an understandable conflict screen.

Exit: a staged production build completes the supported identity/save/reward/restore journey, with dated evidence and a rollback path. Mocked tests remain necessary but insufficient.

## 10. Economy and collection

First establish why coins, gems, chests and skins exist in the experience. Model income and spending over typical sessions and the complete campaign. Do not use extreme rarity to compensate for weak item quality.

Review common items as carefully as rare ones: visible identity, gameplay readability, meaningful ownership and a clear preview. Decide duplicate handling, compensation, odds disclosure and reward history before expanding chest tiers.

Gameplay boosters already exist. Decide their launch role explicitly; do not introduce competitive rankings that equate boosted and unboosted results. Real-money purchases require a separate approved implementation and release review, including receipt validation and refund/recovery behavior.

Collection exit: every available item renders correctly, purchase failures preserve balances, duplicate behavior is understandable, and the earning model has been playtested. Large catalog counts are not a substitute for this.

## 11. Performance, accessibility and physical devices

Select a supported device/browser matrix before setting release claims. Include a physical lower-end Android phone, a current Android phone, and iPhone/Safari if that platform is in launch scope.

Provisional engineering targets, to confirm on that matrix:
- Reliable input with no missed/double moves during animation.
- Aim for 60 FPS during ordinary board play; investigate sustained drops and long main-thread stalls.
- Measure cold/warm load, interactive readiness, peak memory and background/resume behavior under a documented network profile.
- No clipped essential controls, unreadable mechanic numbers or layout overlap at supported sizes and text settings.
- Touch targets generally at least 44 CSS pixels where practical; validate dense-board selection accuracy with people rather than claiming target size alone solves it.

Profile before optimizing. Inspect eager campaign/daily loading, Phaser cost, image decode, effects, timers and event subscriptions. Current build warnings are an investigation trigger, not proof of failure.

Test reduced motion, color-independent interpretation, keyboard flow, focus in dialogs, accessible labels and safe-area behavior. Define the supported accessibility scope honestly; do not claim full conformance without a corresponding audit.

## 12. Human evaluation and evidence

Start with 8–12 formative participants across puzzle familiarity levels. This is a usability sample, not a statistically reliable retention study. Observe without explaining the intended solution.

Record consented session notes: level/version, device, completion, time, retries, help use, mis-taps, abandonment reason and the player's explanation of the rules. Ask what felt satisfying or unfair after play, not while steering their moves.

Provisional comprehension gate: at least 8 of 10 observed new players can explain basic movement and complete the opening lesson without moderator intervention. For each new mechanic, record whether players can predict its immediate effect. Revise the lesson when confusion repeats, even if aggregate completion is high.

Use observed times to define puzzle bands instead of enforcing invented difficulty thresholds now. Separate “could not understand,” “understood but could not solve,” and “solved but tedious.”

If opt-in telemetry is added, specify minimal events and retention first: level start/end, failure reason, help use, session return and technical failures. Avoid personal content and tokens. D1/D7 retention require real returning-player cohorts; set business targets after a baseline, not fabricated benchmarks.

## 13. Delivery phases and gates

| Phase | Work | Required exit evidence |
| --- | --- | --- |
| A — Truth and stability | Reconcile docs; reproduce daily/account issues; repair reward/date lifecycle | Focused regressions, fault-injection results, accurate status inventory |
| B — Core experience | Observe players; improve lessons/failure explanations; evaluate mastery model | Comprehension notes, approved scoring decision, readable mobile play |
| C — Campaign curation | Review samples then every level; tune/replace repetitive or unfair puzzles | Per-level editorial records, automated solving and human evidence |
| D — Accounts and production | Supported account journey, full-capacity restore, durable deployment | Staging end-to-end tests, isolated live provider results, recovery drill |
| E — Presentation and performance | Design-system cleanup, restrained motion, device profiling | Physical-device matrix and screen/interaction acceptance |
| F — Closed beta | Representative players use a release candidate; triage defects | No unresolved critical data-loss/progression blockers; repeatable support/recovery |
| G — Launch | Final regression, distribution setup, rights/privacy review, monitoring | Named release owner, dated checklist, approved rollback and launch scope |

Work may overlap where independent, but a later phase cannot waive an earlier safety gate. Do not promise calendar dates until device access, testing participants and deployment responsibilities are known.

## 14. First actionable backlog

| Order | Deliverable | Definition of done |
| --- | --- | --- |
| 1 | Current-status reconciliation | Counts, test dates and implemented-versus-accepted labels agree across entry docs |
| 2 | Daily date/receipt correctness | Midnight, replay and reward-display regressions pass |
| 3 | Daily interruption recovery | Tests cover every write boundary and repeated recovery without balance change |
| 4 | Account launch-path decision | One documented supported flow, production guard/dependency checklist and explicit unsupported cases |
| 5 | Playtest build and script | Representative level selection, isolated saves, observer form and recruited participants |
| 6 | Comprehension fixes | Repeated misunderstandings addressed and retested |
| 7 | Mastery proposal approval | Assistance/speed/star behavior and migration examples agreed before code changes |
| 8 | First campaign curation pass | Findings recorded per sampled level; replacement candidates isolated until accepted |

## 15. Change and release safety

Before changing level geometry/rules, retain historical content needed to validate saves and reward proofs. Preserve IDs where continuity is intended; version changed boards and define active-attempt restart behavior. Earned currency and best historical achievements remain intact.

For each work package: reproduce the problem, define expected behavior, implement the smallest coherent change, run targeted tests, broaden only for affected systems, review the diff, document scope and commit. Use isolated storage for destructive/recovery experiments. Never test reward grants against the user's real wallet.

Release record must contain commit, build/configuration, exact checks, device/browser versions, failures/limitations, migration impact, deployment destination and rollback procedure. Distinguish “implemented,” “automated tests passed,” “provider verified,” “physical-device verified,” and “player validated.”

## 16. Decisions still requiring product agreement

- Retain three stars with a separate mastery record, or adopt a new versioned scoring model?
- Is launch primarily a calm thoughtful puzzle game or a timed challenge game? Recommendation: thoughtful core, optional speed challenges.
- Which account/cloud mode is supported at launch, and what remains guest-only?
- Are gameplay boosters part of launch monetization, and how are assisted records distinguished?
- Local-calendar or globally scheduled Daily Challenge?
- Full 220-level campaign at launch or a curated subset with later releases? Do not remove existing player access without a migration policy.
- Is the 100-skin catalog a launch requirement or post-launch expansion?
- Which physical platforms/devices are formally supported?

## 17. What success means

Players understand why an arrow can or cannot move. They can recognize a useful plan, enjoy executing it, and learn from failure. New mechanics deepen reasoning without overwhelming the board. Progress and purchases survive interruption and device changes. Visuals support play. The team can explain what has been verified and what remains uncertain.

The next milestone is not “260 levels.” It is **a trustworthy, understandable and satisfying version of the game we already have**.
