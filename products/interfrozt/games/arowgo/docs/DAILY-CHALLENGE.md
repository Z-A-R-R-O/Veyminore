# Daily challenge dates and atomic rewards

Updated 2 December 2026. Implementation follow-up to the master plan.

## Date contract

Guest daily challenges use the device's local calendar. Starting a puzzle pins its date, board and save key for that visit. Crossing midnight or changing time zone while playing does not replace the active board or relabel its reward. Returning to Home refreshes the calendar; the next entry starts that day's board. Streak day differences use UTC calendar arithmetic so daylight-saving hour changes do not change the day count. Previously claimed dates and clock rollback do not grant another reward. Local clock manipulation is not a trusted competitive clock. Bound account wallets instead use the server UTC calendar described below.

## Guest reward commit

New daily progress lives in `dailyProgress` inside `arowgo.profile.v1`. One localStorage setItem commits the completion history and gem balance together. Coin entitlement is derived from the same committed completed-date list. Legacy `arowgo.daily.v1` is read as a fallback and remains untouched. Existing dates are not paid again, and existing gems, spending, cosmetics and campaign saves remain intact. The profile reader retains the new field through subsequent profile operations.

Claims use an account-scoped Web Lock to serialize same-origin daily claims across tabs. If Web Locks or storage are unavailable, the reward fails closed and the result offers a retry. A completed saved board is rechecked on load, so an interruption before commit can recover. An interruption after commit finds the existing date and does not pay again. Corrupt existing profile/history is not overwritten with defaults to grant a reward.

The victory screen uses the committed receipt, not a live `completedToday` flag. Daily HUD totals exclude the controller's campaign-style 25-coin value. Practice clears do not claim daily rewards. Bound account wallets never receive client-minted daily coins or gems.

This is not a general multi-tab transaction system for all shop/profile operations. A stale profile save checks for a changed daily ledger and asks for a retry. Full authoritative economy operations remain server-owned. The new format cannot determine whether an old two-write implementation was interrupted historically; it preserves recorded balances rather than guessing or subtracting currency.

## Verification

Unit coverage includes legacy history preservation, pre-existing balances/spending and campaign preservation, one-write commit, interruption before/after commit, repeated recovery, duplicate/rollback dates, account currency exclusion and corrupt data rejection.

Browser coverage uses isolated storage and controlled clocks: active puzzle across midnight, next-day puzzle entry, persistent first-clear prize display, reload without duplicate payout, injected write failure and retry, and concurrent daily completion in two tabs. The existing emulated Pixel 7 touch completion check remains included. These tests do not access the user's live saves or account.

Run `pnpm test --maxWorkers 2`, `pnpm build`, and the daily lifecycle/branch-daily Playwright tests against the intended preview checkout. Record final run results in the task completion; browser emulation is not physical-device acceptance.

Final verification on 2 December 2026: 968 tests across 76 files passed; five isolated emulated-phone browser tests passed; TypeScript and production build passed. The existing large-bundle warning remains. No live account or player storage was modified by verification.

## Account wallet daily rewards — 2 December 2026

The authenticated `daily-start` command chooses the server UTC date, stores that date's canonical board, and records issuance for the account. All devices receive the same persisted board. Starting requires a connection; the active board remains pinned across midnight. Previously issued boards can be submitted later after an interruption. Browser clocks do not choose account reward dates.

`daily-complete` verifies the move transcript against the stored board. The unique account/date claim, 50 coins + 5 gems, wallet revision, ledger entry, and operation receipt commit in one SQLite transaction. An exact retry returns its original receipt. A different operation for an already paid date returns zero currency. Invalid proofs, unissued dates, mismatched accounts and failed transactions cannot mint currency. The account history drives the daily streak; campaign progress is independent.

The client persists completion intents before sending and retains operation receipts and refreshes the wallet before clearing the retry queue. It scans completed account daily saves on startup and retries pending submissions on reconnection. Account daily board keys are separate from legacy daily saves. A lost response after a successful commit can safely recover the same receipt. Reviewed imports mark recorded daily entitlements consumed without adjusting approved balances, including a local-calendar date ahead of UTC. Original guest keys remain untouched. No automatic guest-to-account currency merge is performed.

This is the existing development account-wallet flow. The production guard and reviewed migration requirement remain in place. Tests use isolated SQLite wallets and browser storage, not a live player account or PlayFab currency. SQLite uniqueness protects devices connected to the same authoritative database; separate independent server databases are not a distributed wallet. Move replay validates rules, not human play or bot resistance.

Account tests cover server UTC, duplicate/retried claims, invalid proofs, authenticated owner/CSRF checks, reviewed import preservation, restart, database rollback, and simultaneous claims through independent connections. Browser coverage uses two isolated mobile contexts sharing one ledger, a deliberately incorrect device clock, a lost completion response, reload recovery, and unchanged guest profile storage.

Final account verification: 973 unit tests across 77 files passed, including five new account daily tests; all six emulated-phone browser tests passed in the separate final run. TypeScript and production build passed. The account browser test uses two separate contexts with a real isolated ledger and mocked authentication/HTTP transport; it is not live PlayFab acceptance. An earlier parallel run had page-loading timeouts; the standalone rerun passed. The existing bundle-size warning remains.

## Guest-to-account migration accounting — 2 December 2026

New review packets calculate coins as campaign first-clear entitlement + 50 × unique paid daily dates − the profile's recorded net coin spending. Duplicate-refund adjustments are already represented by `spent`; they are not added again. Gems are imported as the existing net `profile.gems` balance, never reconstructed from historical daily grants. Campaign stars, owned items, boost records and original raw save bytes remain preserved.

The profile's daily history is authoritative when present; standalone `arowgo.daily.v1` is the fallback. When both exist, legacy dates must be a subset of the profile history. Shared dates count once. Duplicate entries, invalid dates/streak metadata, divergent sources or spending exceeding entitlement stop review for recovery rather than normalizing a balance. A completed Story daily board without its paid date also stops migration until guest reward recovery is confirmed. Practice boards do not grant an entitlement.

Capture, client validation and server cloud validation now retain standalone daily history and date-specific board/backup keys verbatim. These boards are recovery data, not additional payments. Account copies retain those bytes, but legacy partial daily boards are not automatically turned into server-issued account attempts. They remain in the preserved guest source/recovery copy.

Reviewed server imports validate the same daily date set and mark it paid in the wallet transaction. Retry, a different import operation, reopening the database or replaying an imported daily cannot pay it twice. An injected failure inserting claim records rolls back the entire import, including balances and archive.

Existing wallet balances are not automatically recalculated or topped up. If an older approved import omitted daily coins, its original source and subsequent ledger activity require a separate reviewed correction; this release must not guess a historical shortfall. Older review packets whose backup omitted daily keys must be regenerated before activation because the exact-source hash now includes them.

Verification: 133 targeted tests across 15 files passed (11 new daily migration cases), TypeScript/build passed, and desktop plus emulated-phone review/download checks passed. Examples include 25 campaign + 100 daily − 40 spent = 85 coins, unchanged 7 gems, and fully spent 125 coins importing as zero. All tests used synthetic storage/wallets; production remains disabled. Existing full-history provider capacity limits remain unchanged.
