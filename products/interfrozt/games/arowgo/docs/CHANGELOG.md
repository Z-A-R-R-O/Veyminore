# Documentation changelog

## Daily migration balances — 2 December 2026

Fixed daily coin entitlement in new migration reviews while preserving net spending and current gems. Added legacy daily history/board/backup capture and strict duplicate/conflict checks; server import consumes paid dates atomically. 133 targeted tests, desktop/mobile review-download checks and build passed. Existing wallets are not automatically adjusted; production remains disabled. [Contract](DAILY-CHALLENGE.md).

## Durable identity recovery — 2 December 2026

Fixed absent-cookie bootstrap, stable session references, atomic login/logout rotation, failed-write rollback and restart lock recovery. Added six durable service/HTTP regression tests; all 112 targeted account/cloud/wallet/session tests and build passed. Production remains disabled; daily migration entitlement repair is next. See [audit follow-up](ACCOUNT-LAUNCH-AUDIT-2026-12-02.md).

## Account launch audit — 2 December 2026

Recorded 14 production blocker groups with source evidence, five isolated runtime observations and a daily-migration fixture. Fresh account/cloud/economy suites: 106 tests passed; missing integration coverage still exposed durable login failures and omitted daily coins. Production settings and player data unchanged. See [audit and fix order](ACCOUNT-LAUNCH-AUDIT-2026-12-02.md).

## Account daily rewards — 2 December 2026

Added server-issued UTC daily boards, proof verification, atomic account/date reward claims, retained receipts and reconnect recovery. Reviewed daily history is marked paid without changing imported balances. Verified concurrency and rollback with isolated SQLite connections; no live wallet migration or production enablement. See [daily contract](DAILY-CHALLENGE.md).

## Daily dates and reward safety — 2 December 2026

Pinned active challenge identity, atomic profile/history reward commit, legacy preservation, committed prize receipts, daily claim locking and completed-board recovery. Daily HUD excludes campaign coin awards and Practice grants no daily reward. See [contract and verification scope](DAILY-CHALLENGE.md).

## Daily/account branch integration — 28 November 2026

Merged `cloud_save_and_deployment_docs` through `696d769` into the 220-level preview branch. Preserved Foundry rules, dynamic world labels and shared profile shortcuts. Added Daily Challenge, streaks, account continuity and multi-chunk cloud infrastructure. Daily reward callbacks are deduplicated and clock rollback cannot reclaim a date. Daily currency is local-only; bound server wallets do not yet support daily rewards. The new cloud capacity fixtures cover 100 levels; full 220-level live-provider capacity acceptance remains open.

## Eclipse Foundry — 27 November 2026

World 8 adds Levels 181–220, numbered switch/gate groups, an interactive lesson, neutral hold effects, a measured difficulty ramp and generated emerald/gold world assets. Existing content, save keys and currency remain unchanged. See [rules](ECLIPSE-FOUNDRY.md) and [verification](ECLIPSE-FOUNDRY-AUDIT.md).

## Astral difficulty hardening — 27 November 2026

Content 14 strengthens and globally orders Levels 141–180 above the previous campaign rating peak. Archived content 13 supports local migration, cloud-restore validation and historical reward proofs. See [hardening audit](ASTRAL-HARDENING.md).

## Astral Observatory — 27 November 2026

Added World 7, Levels 141–180, with four difficulty bands combining taught mechanics, generated portrait/wide maps and a matching home island. Campaign, DEV ratings, finale and server reward validation cover all 180 levels. Earlier content and saves remain unchanged. See [design](ASTRAL-OBSERVATORY.md) and [audit](ASTRAL-AUDIT-2026-11-27.md).

## Clockwork Citadel — 27 November 2026

Added canonical Levels 101–140, three-beat gates and opening windows, four-page world navigation, and matching server reward validation. Worlds after Level 100 now contain forty levels. Existing campaign content and saved currency are preserved. See [audit](AUDIT-2026-11-27.md) for per-level measurements and verification.

## DEV difficulty and Chapter 6 first batch - 21 November 2026

Documented the 101-120 progression plan, implemented frozen-baseline structural ratings and an expandable DEV breakdown, and staged five 28-arrow candidates with 90-92 occupied cells. Candidates are ordered 619, 626, 724, 739, 818 and run only in isolated sandbox sessions. Campaign remains 100 levels; no save/reward migration or cloud activation. Human playtesting precedes the remaining fifteen and promotion.


## Shared profile shortcut - 21 November 2026

Added the selected portrait/frame in the top-left position, replacing the app wordmark in hub and play headers. Currency and Settings remain on the right, with 44px profile access. Build passes; isolated browser checks cover six screens, profile navigation and header non-overlap at 320, 390 and 1280px widths. No save schema or currency changes.

## Account continuity and conflict resolution policy — 20 November 2026

- Implemented cross-device appearance synchronization (`avatar`, `frame`, `name`) in server wallet ledger `preferences` table with optimistic concurrency control (`expectedRevision`).
- Updated `accountRestorePlan` in `src/account/account-restore.ts` to restore remote appearance attributes into local `arowgo.profile.v1` with validation and fallback to guest defaults.
- Established clean restart policy for in-progress and mid-puzzle boards: completed levels are restored as finished (`claimed: true, bestStars, coins: 25`); uncompleted levels restart cleanly at move 0 with an empty move log and a fresh unique `attemptId`.
- Codified deterministic conflict resolution matrix across concurrent first-clears (idempotent 25 coin award), replay star upgrades (`MAX`), time records (`MIN`), appearance updates (optimistic revision locks), and wallet transactions (atomic serializable `BEGIN IMMEDIATE`).
- Enforced strict account storage isolation between guest (`arowgo.save.v1`, `arowgo.profile.v1`, `arowgo.wallet.v1`) and bound accounts (`arowgo.economy.<accountId>.*`).
- Added dedicated guide `docs/ACCOUNT-CONTINUITY-AND-CONFLICTS.md` and test suite `tests/account-continuity.test.ts` (5 tests). All 59 test files (407 tests) pass cleanly.

## Production account and ledger infrastructure — 20 November 2026

- Implemented durable SQLite session store in `server/account/session-store.mjs` (`sessions.sqlite`) in WAL mode with automated TTL pruning and transparent mutation synchronization via recursive Proxy wrappers.
- Implemented sliding-window IP rate limiter in `server/account/rate-limiter.mjs` with standard HTTP 429 and `Retry-After` response headers.
- Implemented automated atomic ledger backup and restore engine in `server/economy/backup.mjs` using SQLite `VACUUM INTO`, SHA-256 cryptographic audit manifests, dual-entry balance invariant validation, and pre-restore safety copies.
- Created operational CLI commands: `scripts/backup-ledger.mjs`, `scripts/restore-ledger.mjs`, and `scripts/verify-ledger.mjs`.
- Added unauthenticated container health probe `GET /api/arowgo/v1/health` for load balancers and container orchestrators.
- Updated `server/account/start.mjs` to support explicit production boots (`AROWGO_PRODUCTION_SERVER=1`) while strictly guarding against accidental unconfigured production runs.
- Added dedicated guide `docs/PRODUCTION-ACCOUNT-INFRASTRUCTURE.md` covering architecture, persistence models, SQLite vs Postgres scaling, rate limits, backup retention, and disaster recovery runbooks.
- Added comprehensive test suite `tests/production-infrastructure.test.js` (5 tests). All 58 test files (402 tests) pass cleanly.

## Full-history cloud capacity resolution — 20 November 2026

- Implemented multi-chunk PlayFab object envelope in `server/account/cloud.mjs` supporting realistic 100-level UUID transcripts, backups, and migration archives up to 150 KB packed / 512 KiB raw.
- Slices payloads into indexed PlayFab objects (`arowgo-save-v1-chunk-i`) up to 30 chunks, well within PlayFab's 100-object limit and 8,000-byte-per-object limit.
- Preserves atomic single-request commits under `ExpectedProfileVersion`, full previous-generation rollback copies, corruption rejection, and zero truncation.
- Backward compatibility maintained for legacy single-overflow saves.
- Added dedicated test suite `tests/cloud-capacity.test.js` and updated `tests/sanctum.test.ts`. All 57 test files (397 tests) pass.

## Documentation suite and production/cloud audit — 20 November 2026

Added dedicated guides for cloud-save recovery (`CLOUD-SAVE-RECOVERY.md`), production deployment and service boundaries (`DEPLOYMENT-PRODUCTION.md`), generator specification (`GENERATOR-SPECIFICATION.md`), mechanics handbook (`MECHANICS-HANDBOOK.md`), 100-level register (`LEVEL-DIFFICULTY-REGISTER.md`), account and currency flow diagrams (`ACCOUNT-CURRENCY-FLOWS.md`), release checklist (`RELEASE-CHECKLIST.md`), asset catalog (`ASSET-CATALOG.md`), and test coverage map (`TEST-COVERAGE-MAP.md`). Reconciled status index across 90 files and 472 verified links.

## Current-state cleanup - 20 November 2026

Reconciled the 100-level campaign, account/cloud/wallet boundaries and open capacity gap. Rebuilt navigation, status inventory, roadmap and backlog; labelled superseded rollout material and preserved historical evidence. Added a repeatable relative-link/index check. No gameplay or save changes.

## Current-state reconciliation — 16 November 2026

Audited the forty-level content-9 game, current local economy, authentication absence and native environment. Rewrote README, masterplan, current state, build guide, backlog and decision register; added the AROWGO-specific backend/account plan, deferred Frostfall Peaks plan, documentation status index and dated audit. Corrected stale rigid-movement/five-level/ten-level/unimplemented-bomb claims. Preserved historical reports and source references. Accounts/cloud now take priority; no backend was provisioned. Actual fresh check outcomes, including failures, are in AUDIT-2026-11-16.md.

## Full-viewport mobile layout — 10 November 2026

- Replaced mobile page scrolling with a safe-area-aware dynamic viewport shell.
- Sized the square board to remaining space and kept HUD/tools in view.
- Added landscape side controls, full-viewport results and internally scrolling Settings.
- Added five phone size/orientation checks including 320×568 and 844×390.

## Curved recoil and tool animations — 10 November 2026

- Changed blocked presentation to snake advance/reverse along curved paths.
- Added a travelling hint spark, bulb response and confirmed erase wipe.
- Removed Analyze from the playable tool tray and updated guidance to two tools.

## Blocked-arrow contact — 10 November 2026

- Added a smooth approach, collision pulse and return animation for blocked moves.
- Kept both participating arrows stable during render updates; reduced motion skips travel.
- Added desktop/phone regression coverage for exact return, one-heart deduction and persistence.

## Essential typography — 10 November 2026

- Centered the board and removed decorative side essays, micro-captions and repeated victory text.
- Increased essential Satoshi labels and actions; kept accessible reward summaries and save errors.
- Added a thinking-practice motto and a sourced psychology/design rationale without unproven cognitive-benefit claims.

## Reusable rewards and Satoshi — 10 November 2026

- Bundled supplied Satoshi font files and applied a local typographic system.
- Extracted shared coin, animated counter, heart token and encouragement components.
- Added heart-splitting feedback, reassuring retry copy, a welcome and a win good-wish.
- Kept balance/save semantics intact and documented reuse plus font provenance.

## Victory recognition — 10 November 2026

- Added a staged golden emblem, earned-star reveal and actual first-clear coin count-up after the last arrow exits.
- Added outcome-specific mastery recognition and a completed-path keepsake.
- Kept reward logic unchanged, reduced-motion support and immediate settled results on reload.
- Added desktop/phone victory layout and reload checks.

## Arrow rendering repair — 10 November 2026

- Reproduced two vector layers in the user's live tab, with removed C/H arrows still visible and straight shafts missing due to an old object-bounding-box gradient.
- Renderer startup now removes stale vector layers owned by its host. Arrow bodies use a solid stroke without shared gradient IDs.
- Reloaded the user tab and verified one layer with exactly saved active arrows E/F/G/I/J, intact shafts, 25 coins and three hearts.

## Vector arrows and snake exits — 10 November 2026

- Replaced fixed-resolution arrow drawing with SVG, rounded bends and rounded arrowheads.
- Added constant-length snake exit presentation with 620 ms easing; kept swept collision rules unchanged.
- Added geometry and browser lifecycle/motion tests; documented the user-requested animation amendment.

## Bloom motion enhancement — 10 November 2026

- Added original desktop/portrait Bloom Valley scenery, glossy HUD, vector icons and responsive tool cards.
- Added bounded arrow particles, hint pulses, blocked feedback, drifting petals, light and completion effects.
- Added persistent Rich/Subtle and reduced-motion controls, system preference support and hidden-page pausing.
- Implemented free assisted Analyze and confirmed Erase, with backward-compatible save migration.
- Added five state tests and four browser cases; retained the original level and rigid movement rules.
- Documented art provenance, motion architecture and remaining native/performance validation.

## First playable 0.1.0 — 10 November 2026

- Implemented a pure rigid-arrow domain, independent dependency solver and one original ten-arrow level.
- Added React/Phaser gameplay, nine-example Rule lab, Story/Practice, Hint, restart, results and local save/reward recovery.
- Added domain/state and desktop/mobile-emulation browser checks, exact dependency pins and generated Android project.
- Recorded the missing-Java native compile blocker and kept physical-device/user acceptance gates open.
- Updated documentation from planned-only status to the actual implemented browser scope.

## 2.3 — 10 November 2026

- Added a practical build guide: one package, framework boundaries, early Android testing, state persistence, asset workflow and first-slice acceptance.
- Corrected working specifications for rigid animation, blocked-state semantics, invariant removal counts, global hearts and MVP navigation.
- Removed unverified exact framework version claims and the premature multi-package tree from the working architecture; original 2.1 remains unchanged.
- Clarified first-clear rewards, per-attempt receipts, practice behavior and crash-recovery evidence as proposed defaults.
- Reused the existing Veyminore Git repository and created a documentation branch. No runtime scaffolding or game implementation is included.

## 2.2 — 10 November 2026

- Created the games-only InterFrozt product area and AROWGO planning directory.
- Preserved masterplan 2.1 verbatim and imported all 28 sections into 12 focused specification documents.
- Added the working masterplan, precedence rules, decision register, prioritized review, execution backlog and reusable templates.
- Cataloged all six supplied visual references with provenance and screen-specific findings.
- Proposed corrections to movement/animation, blocked-action state, Erase, scoring, hearts, navigation and milestone definitions.
- No game implementation, technical spike, external policy verification or release gate completion is claimed.

## v0.1 campaign prototype — 10 November 2026

Added Home, Worlds, Progress and Settings pages; four-tab hub navigation and isolated gameplay. Added four validated boards for five total levels, sequential unlocks, independent saved attempts, aggregate rewards and next-level results. Replaced tracing Hint with a breathing tip ring. Expanded adaptive desktop/mobile layouts and campaign verification. See [current contract](v0.1-prototype.md).

### Reference-aligned presentation

Archived six renewed references with SHA-256 manifest and per-screen adaptation notes. Added functional Modes, an original winding five-level map, a dimensional Home hero, glossy shortcut/world cards and earned milestone collection. Retained focused gameplay and real progression.

## Generated art finish — 10 November 2026

User requested generated illustrations instead of hardcoded decorative artwork. Runtime now uses an original transparent floating island, six-item game atlas and three-item reward atlas. Hero/map art, Worlds/Modes/Story/trophy/Hint/Erase icons, coins and animated hearts use these assets. Live text, navigation and vector puzzle mechanics remain interactive. See [asset inventory and exact prompts](assets/generated-art.md).

## Guest/shop and completion fix — 10 November 2026

Added local Guest profile with name/avatar saving, four cosmetic arrow colours and confirmed earned-coin purchases. Bottom navigation now includes Shop/Profile; Settings moved to the top icon. Improved play-header/feedback contrast without changing Bloom Valley scenery or ambient animation. Result rendering waits for the last move and uses a stable viewport portal; removed delayed overlay flashing and counter initialization jump. Added unit and browser regression coverage.

## 2026-11-13 — Scenic Worlds map

Replaced stacked level cards with a winding scenic map, raised level discs, saved-star progress and a selected-level Play/Replay panel. Reused generated artwork and preserved Bloom Valley scenery. See [worlds redesign](worlds-redesign.md).

## 2026-11-13 — Home and ambient motion

Added a focused Home component with a floating island, prominent Play action, shortcuts and real journey progress. Added gentle shared light blooms and fixed hub Reduce Motion/hidden-tab pause behavior. See [Home and ambient](home-and-ambient.md).

## 2026-11-13 — Crates and arrow effects

Replaced direct skin buying with three coin-funded crates, a one-time welcome gift and a decelerating reward reel. Added 15 total arrow designs across five rarities with in-game vector effects, collection filtering, explicit odds and duplicate refunds. Migrated legacy purchases to a v2 spent ledger. See [crate contract](crates-and-effects.md).

## 2026-11-16 — Account foundation started

Added isolated, disabled-by-default account transport, validated session contracts and read-only legacy snapshot capture, with error/race/save-protection tests. No live provider integration, UI activation or local-save migration. B01 remains in progress pending the web/native credential spike.
