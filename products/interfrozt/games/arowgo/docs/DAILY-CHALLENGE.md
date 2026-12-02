# Daily challenge dates and atomic rewards

Updated 2 December 2026. Implementation follow-up to the master plan.

## Date contract

Daily challenges continue to use the device's local calendar. Starting a puzzle pins its date, board and save key for that visit. Crossing midnight or changing time zone while playing does not replace the active board or relabel its reward. Returning to Home refreshes the calendar; the next entry starts that day's board. Streak day differences use UTC calendar arithmetic so daylight-saving hour changes do not change the day count. Previously claimed dates and clock rollback do not grant another reward. Local clock manipulation is not a trusted competitive clock; authoritative account rewards remain out of scope.

## Reward commit

New daily progress lives in `dailyProgress` inside `arowgo.profile.v1`. One localStorage setItem commits the completion history and gem balance together. Coin entitlement is derived from the same committed completed-date list. Legacy `arowgo.daily.v1` is read as a fallback and remains untouched. Existing dates are not paid again, and existing gems, spending, cosmetics and campaign saves remain intact. The profile reader retains the new field through subsequent profile operations.

Claims use an account-scoped Web Lock to serialize same-origin daily claims across tabs. If Web Locks or storage are unavailable, the reward fails closed and the result offers a retry. A completed saved board is rechecked on load, so an interruption before commit can recover. An interruption after commit finds the existing date and does not pay again. Corrupt existing profile/history is not overwritten with defaults to grant a reward.

The victory screen uses the committed receipt, not a live `completedToday` flag. Daily HUD totals exclude the controller's campaign-style 25-coin value. Practice clears do not claim daily rewards. Bound account wallets still receive no client-minted daily coins or gems.

This is not a general multi-tab transaction system for all shop/profile operations. A stale profile save checks for a changed daily ledger and asks for a retry. Full authoritative economy operations remain server-owned. The new format cannot determine whether an old two-write implementation was interrupted historically; it preserves recorded balances rather than guessing or subtracting currency.

## Verification

Unit coverage includes legacy history preservation, pre-existing balances/spending and campaign preservation, one-write commit, interruption before/after commit, repeated recovery, duplicate/rollback dates, account currency exclusion and corrupt data rejection.

Browser coverage uses isolated storage and controlled clocks: active puzzle across midnight, next-day puzzle entry, persistent first-clear prize display, reload without duplicate payout, injected write failure and retry, and concurrent daily completion in two tabs. The existing emulated Pixel 7 touch completion check remains included. These tests do not access the user's live saves or account.

Run `pnpm test --maxWorkers 2`, `pnpm build`, and the daily lifecycle/branch-daily Playwright tests against the intended preview checkout. Record final run results in the task completion; browser emulation is not physical-device acceptance.

Final verification on 2 December 2026: 968 tests across 76 files passed; five isolated emulated-phone browser tests passed; TypeScript and production build passed. The existing large-bundle warning remains. No live account or player storage was modified by verification.
