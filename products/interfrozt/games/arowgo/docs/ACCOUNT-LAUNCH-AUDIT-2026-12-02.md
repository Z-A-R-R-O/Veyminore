# Account flow and production blocker audit

Date: 2 December 2026. Source baseline: `a901921`, branch `codex/arowgo-responsive-layout`. Scope: guest → identity → cloud association / reviewed wallet → device restore → operations. **Decision: NO-GO for production accounts, cloud sync and authoritative wallets.** This does not disable the existing guest game.

This is a source audit with isolated reproductions, not a live deployment or provider acceptance test. No production flags, environment secrets, player saves, real account balances or deployed services were changed. The live Vercel deployment was not inspected; older deployment claims are historical, not newly verified.

## Daily migration follow-up — 2 December 2026

A03/A09 are repaired for newly reviewed migrations: daily coin entitlement is included once, net spending is subtracted once, current gems remain unchanged, and standalone daily history/boards/backups are preserved. Conflicting or corrupt history and unpaid completed boards block migration for recovery. Server import consumes the reviewed dates atomically; failure/retry/restart tests protect against duplication. 133 targeted tests and two desktop/mobile browser checks passed, plus build. See [accounting and historical-import limits](DAILY-CHALLENGE.md). Existing wallets are not automatically topped up; an older shortfall still requires a separate reviewed correction. A10 capacity/provider acceptance and other production gates remain open.

## Durable-session follow-up — 2 December 2026

A01/A02/A04/A05 are now repaired and covered by isolated development integration tests. Missing cookies bootstrap safely; login/logout rotate complete identity and revocation atomically; session polling preserves object identity; failed writes roll back and throw; revoked proxies cannot recreate sessions. Process-local busy locks and unfinished nonce flows are discarded on store reopen. Authenticated identity, provider ticket, expiry and attempt limits remain persisted. This store supports one service process, not shared multi-process session caches.

Fresh verification: 112 tests across 13 account/cloud/economy/session files passed, including six new durable integration tests. HTTP tests cover login, wallet read, database close/reopen, CSRF and logout with unchanged synthetic wallet state. Injection tests cover failed mutation/rotation and concurrent polling. TypeScript/build passed. No live provider, production enablement or physical crash acceptance is claimed. The observations below preserve the original audit baseline; A03 and all other unrelated blockers remain open. That follow-up is now implemented for new reviews; see the newer section above.

## Actual supported paths

| Path | Current implementation | Launch gap |
| --- | --- | --- |
| Guest | Origin-local campaign/profile/daily rewards | Browser/origin changes do not carry saves automatically. |
| Google identity | Same-origin session, nonce-bound ID token, PlayFab OIDC; development Profile UI | Identity alone does not migrate progress or activate a wallet. Durable adapter composition is broken below. |
| Legacy cloud | Explicit association, revision-conflict handling, local recovery journal, optional automatic upload | DEV/localhost gates; daily legacy keys omitted; full 220-level/provider acceptance absent. |
| Account wallet | Reviewed import, exact snapshot hash, account-scoped save copy, server balances and receipts | Operator-driven import and DEV gate; no general new-player activation path. |
| Second device | Explicit restore of cleared levels/stars/collection/appearance | Requires an existing reviewed migration; partial attempts restart. This is not seamless full-board cloud resume. |
| Daily account rewards | Server UTC board, transcript validation, transactional account/date claim | Grants pass isolated tests; guest-to-wallet migration still omits daily coin entitlements. |

**Recommended launch contract, not yet activated:** guest remains usable without sign-in; production account mode has one server wallet authority and explicit save ownership. New accounts need a server-authorized zero-balance initialization path; existing guest balances need a reviewed import policy with a complete recovery copy. Never silently combine currency, bind to a different identity, or upload legacy snapshots over a bound wallet. Retain current gates until the acceptance checklist passes. Legacy snapshot mode should be clearly separate rather than presented as equivalent wallet sync.

## Confirmed blockers and required acceptance

P0 = broken identity/data continuity; P1 = required before public account enablement. Owners below are engineering work areas, not assigned people.

| ID | Priority / evidence | Finding and impact | Required fix and acceptance |
| --- | --- | --- | --- |
| A01 | P0, reproduced | `session-store.mjs:74–81` binds undefined to SQLite. `service.mjs:257` calls it when a new browser has no cookie. Probe throws `ERR_INVALID_ARG_TYPE`; HTTP maps unexpected failures to server errors. | Auth: make missing/invalid cookie lookup safe; real HTTP first visit with durable store must return an anonymous session, without a 500. |
| A02 | P0, reproduced | `service.mjs:115–130` returns the original object after `sessions.set`; durable `set` caches a cloned proxy (`session-store.mjs:108`). Successful login mutates `next.s.account/ticket` on the original. Probe receives account ABC in login response, then null from the next session lookup. | Auth: unify service/store object identity and persistence. Verify sign-in → session → authenticated wallet request → process restart using durable storage, not only an in-memory Map. |
| A03 | P0, reproduced | `economy-migration.ts:43–79` sums campaign coins only. Fixture with one paid daily, 5 gems and no campaign clears proposes **0 coins instead of 50**. Daily spending can instead make migration reject as overspent. | Economy: include validated daily coin entitlement exactly once in review, preserving spending, existing gems and reviewed claim dates. Test old/new history, spent rewards, duplicates, import/retry and second-device balances. Do not auto-import the incorrect preview. |
| A04 | P1, reproduced | Session proxy catches database write errors (`session-store.mjs:60`). Injected failing UPDATE leaves memory authenticated but persisted account null, with no thrown error. | Auth: fail closed on persistence failure, with consistent rollback or session invalidation; disk-full/lock/write failures must not acknowledge durable success. |
| A05 | P1, reproduced + source | `busy/cloudBusy` persist across restart (`session-store.mjs:99–100`); service rejects operations while busy. Iterator also replaces cached proxy identities (`:163`), while awaited operations compare references (`service.mjs:250,280,331,339`). | Auth: separate process-local locks from durable state, reconcile interrupted operations, stabilize identity checks. Test process termination during auth/cloud calls and concurrent session polling. Probe confirmed persisted busy flags; concurrent-poll behavior still needs its own reproduction. |
| A06 | P1, reproduced under direct access | HTTP trusts arbitrary `X-Forwarded-For` (`http.mjs:66–69`). With limit 1, same socket returned 200,429,200 after changing the header. | Security/hosting: define trusted proxy hops, sanitize forwarding headers at ingress, reject direct spoofing and add account/operation abuse limits. Test through the selected real proxy. Per-session auth attempts do not establish a shared per-IP auth limit. |
| A07 | P1, source confirmed | Profile sign-in, cloud and wallet activation are DEV/localhost gated (`ProfileAccount.tsx:23`, `auto-sync.ts:5`, `economy-page.ts:54`, `economy-runtime.ts:50`). New wallet/restore requires a reviewed migration. | Client/account: one explicit launch capability configuration and safe new-player/migration flows; production-build tests for guest, sign-in, binding, sign-out, expired identity, account switch and restore. Do not merely delete guards. |
| A08 | P1, source confirmed | Frontend fetches relative URLs with same-origin credentials (`web-api.ts:98`). Packager emits static output only (`prepare-vercel.mjs`), with no API rewrite. Infrastructure docs instead draw an unrelated API domain; HTTP uses Strict cookies and host/origin checks. | Hosting: select and implement an HTTPS same-origin API proxy (recommended) or deliberately design cross-origin auth. Verify host forwarding, secure cookie roundtrip, CSRF, OAuth allowed origins and API caching on a staged production build. Diagram is not deployment evidence. |
| A09 | P1, source confirmed | `legacy-backup.ts:22` and `cloud.mjs:10` omit `arowgo.daily.v1` and daily board keys. New daily history inside profile is captured, but older standalone history and interrupted daily boards are not. | Storage: explicit migration/export/restore coverage for both daily formats, preserving exact source bytes. Test an old-history-only save and a completed-but-unclaimed board. Never truncate silently. |
| A10 | P1, source + missing evidence | `cloud-capacity.test.js:48` covers 100 levels; campaign is 220. Server accepts at most 500 entries / 512 KiB raw / 150,000 packed bytes. 220 primary + 220 backups + archives may exceed entry or byte caps. | Cloud: realistic 220-level histories, backups and archives; lossless roundtrip and fail-safe oversized behavior; isolated real PlayFab object tests and stale-writer conflict checks. Do not raise caps without verifying provider limits. |
| A11 | P1, source confirmed | Backup CLI defaults to `server/.local/economy.sqlite`, while startup defaults to game `.local/economy.sqlite`. Docs name a missing `scripts/restore-ledger.mjs` and claim schedules/off-site archives not wired by startup. Restore function copies a target DB directly and ignores corrupt/missing manifest metadata (`backup.mjs:158–193`). | Operations: one database path, implemented scheduler/retention/off-site destination, strict manifest validation, enforced quiesced restore with WAL handling and atomic replacement. Drill loss/restoration after daily claims and purchases; reconcile receipts and balances. Do not use documented “live restore” as-is. |
| A12 | P1, source + missing evidence | Production flag enables economy automatically; data directory can fall back to local container storage (`start.mjs:28–42`). Single-host SQLite authority is not multi-replica replication. Health endpoint reports liveness/economy enabled, not durable write/provider readiness. | Operations: verified persistent local disk, one supported writer topology, required configuration validation, readiness and alerting, backup/rollback owner and recovery objectives. Container/runbook performance numbers are unmeasured claims. |
| A13 | P1, source confirmed | Service caps all live sessions at 500 (`service.mjs:117`), including anonymous sessions. IP limiter is process-local and scans records; no deployment load evidence. | Capacity: establish session lifecycle, bounded abuse handling and expected concurrency; load test login, polling, cloud and wallet requests. Do not claim arbitrary scale or zero-downtime restarts. |
| A14 | P1, acceptance missing | No current staged production-build, real-provider, two-device test record for the unified path. Native adapter, physical mobile behavior and user-facing account-data deletion/recovery policy are not certified by this audit. | Release: name supported platforms; native remains unsupported until credential adapter tests exist. Record browser/device versions, deployed commit/config, identity expiry/relogin, offline recovery, account-switch isolation, support recovery and rollback. Review account-data retention/export/deletion responsibilities before public accounts. |

## What is already protected

- Daily wallet claim, balance update and receipt share a transaction; duplicate devices and lost-response retries are covered.
- Existing snapshot conflict, local recovery and account-restore tests pass. Their coverage does not prove the composed durable production flow works.
- Reviewed wallet activation preserves original local saves and compares exact snapshot hashes.
- Account currency is server-owned; client snapshots are not added to it.
- No auth/provider secret was read or printed for this audit.

## Verification on 2 December 2026

Baseline `a901921` previously passed 973 tests, build and six emulated-phone daily browser checks. This audit freshly ran **106 tests across 12 account/cloud/economy/infrastructure files: all passed** (7.47s). Their success does not cover the gaps reproduced here.

`node scripts/audit-account-launch.mjs` uses synthetic in-memory SQLite and an ephemeral loopback HTTP server. Observed results:

```json
{"probe":"session-write-failure","threw":false,"memoryAccount":"SYNTHETIC","persistedAccount":null}
{"probe":"restart-during-request","busy":true,"cloudBusy":true}
{"probe":"forwarded-ip-rate-limit","statuses":[200,429,200]}
{"probe":"durable-new-browser","error":"ERR_INVALID_ARG_TYPE"}
{"probe":"durable-sign-in-followup","responseAccount":"ABC","nextSessionAccount":null}
```

These are **defect observations**, not passing release criteria. The reopen probe uses another store on the same in-memory database, not a physical power-loss test. A temporary Vitest migration probe additionally confirmed 0 proposed coins/5 gems for a profile containing one 50-coin daily entitlement, and omission of standalone legacy daily history from capture. The temporary test was removed after execution; the fixture and source locations above describe reproduction. No live player data was involved.

The 106-test command:

```powershell
pnpm exec vitest run tests/account-backend.test.js tests/account.test.ts tests/account-continuity.test.ts tests/account-progress.test.js tests/account-restore.test.ts tests/account-daily.test.js tests/cloud-backend.test.js tests/cloud-local.test.ts tests/cloud-capacity.test.js tests/economy-client.test.ts tests/economy-purchases.test.js tests/production-infrastructure.test.js
```

No build rerun was necessary for documentation/diagnostic-only changes. No new live provider, browser, physical-device, production load or deployment acceptance is claimed.

## Fix sequence and release gate

1. **Durable identity correctness (A01/A02/A04/A05)**: failing regression tests at the service + durable-store + HTTP boundary, then repair. Keep production off.
2. **Migration entitlement preservation (A03/A09)**: repair complete daily history/coin accounting and backup coverage before approving further imports.
3. **Launch authority and onboarding (A07)**: document one flow and safe new/existing-account transitions; preserve guest recovery copies.
4. **Deployment and abuse boundaries (A06/A08/A12/A13)**: select topology, persistent storage and trusted proxy; add actual staging configuration.
5. **Recovery and capacity (A10/A11)**: full-history provider test, scheduled backups, offline restore drill and reconciliation.
6. **Staged acceptance (A14)**: real identity on two test devices, daily/replay/purchase duplication tests, expiry/restart/recovery and rollback. Only then consider controlled production enablement.

Acceptance is per blocker with a dated commit and evidence. “Implemented,” “unit-tested,” “provider-tested” and “production-accepted” remain separate statuses. This audit identifies blockers found in the reviewed paths; it is not a claim that every possible production defect has been found.
