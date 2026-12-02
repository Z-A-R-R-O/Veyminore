import { describe, it, expect } from "vitest";
import { randomUUID, createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Worker } from "node:worker_threads";
import { DatabaseSync } from "node:sqlite";
import { openWalletLedger } from "../server/economy/wallet.mjs";
import { verifyLedgerIntegrity } from "../server/economy/backup.mjs";
import { createAccountService } from "../server/account/service.mjs";
import { rewardLevels } from "../server/economy/rewards.mjs";
import { validateSnapshot } from "../server/account/cloud.mjs";
import { guest } from "../src/storage/profile";
const today = Date.parse("2026-12-02T23:59:00Z");

describe("server-owned daily rewards", () => {
  it("chooses UTC day, preserves campaign balances and awards once across attempts and retries", () => {
    let now = today;
    const w = openWalletLedger(":memory:", { now: () => now });
    try {
      w.gift("ABC", randomUUID());
      const c = w.begin("ABC", randomUUID(), rewardLevels[0].levelId);
      w.complete("ABC", randomUUID(), c.attemptId, rewardLevels[0].solution);
      const d = w.dailyStart("ABC", randomUUID());
      expect(d.date).toBe("2026-12-02");
      const op = randomUUID();
      now += 86400000;
      const r = w.dailyComplete("ABC", op, d.date, d.level.solution);
      expect(r.wallet).toMatchObject({ coins: 75, gems: 25 });
      expect(r.receipt).toMatchObject({
        coins: 50,
        gems: 5,
        isFirstClear: true,
      });
      expect(w.dailyComplete("ABC", op, d.date, d.level.solution)).toEqual(r);
      expect(
        w.dailyComplete("ABC", randomUUID(), d.date, d.level.solution).receipt
          .coins,
      ).toBe(0);
      expect(w.overview("ABC").cleared).toEqual([rewardLevels[0].levelId]);
      expect(w.overview("ABC").dailyProgress.completedDates).toEqual([d.date]);
      const second = w.dailyStart("ABC", randomUUID());
      expect(second.date).toBe("2026-12-03");
      expect(
        w.dailyComplete("ABC", randomUUID(), second.date, second.level.solution)
          .progress.currentStreak,
      ).toBe(2);
    } finally {
      w.close();
    }
  });
  it("rejects unissued dates, another account, forged moves and altered operation retries without wallet changes", () => {
    const w = openWalletLedger(":memory:", { now: () => today });
    try {
      const d = w.dailyStart("ABC", randomUUID());
      for (const [account, date, moves] of [
        ["ABC", "2099-01-01", d.level.solution],
        ["DEF", d.date, d.level.solution],
        ["ABC", d.date, []],
        ["ABC", d.date, ["fake"]],
      ])
        expect(() =>
          w.dailyComplete(account, randomUUID(), date, moves),
        ).toThrow();
      expect(w.get("ABC")).toMatchObject({ coins: 0, gems: 0 });
      expect(w.get("DEF")).toBeNull();
      const op = randomUUID();
      w.dailyComplete("ABC", op, d.date, d.level.solution);
      expect(() => w.dailyComplete("ABC", op, d.date, [])).toThrow(
        "operation-conflict",
      );
      expect(w.history("ABC")).toHaveLength(1);
    } finally {
      w.close();
    }
  });
  it("rolls back every reward write on DB failure, survives restart and simultaneous independent device claims", async () => {
    const dir = mkdtempSync(join(tmpdir(), "arowgo-daily-")),
      path = join(dir, "test.sqlite");
    let w = openWalletLedger(path, { now: () => today });
    try {
      const d = w.dailyStart("ABC", randomUUID());
      const db = new DatabaseSync(path);
      db.exec(
        "CREATE TRIGGER reject_daily BEFORE INSERT ON ledger WHEN NEW.reason LIKE 'daily:%' BEGIN SELECT RAISE(ABORT,'injected'); END;",
      );
      expect(() =>
        w.dailyComplete("ABC", randomUUID(), d.date, d.level.solution),
      ).toThrow();
      expect(w.get("ABC")).toMatchObject({ coins: 0, gems: 0 });
      expect(w.overview("ABC").dailyProgress.completedDates).toEqual([]);
      db.exec("DROP TRIGGER reject_daily");
      db.close();
      w.close();
      w = null;
      const worker = () =>
        new Promise((resolve, reject) => {
          const worker = new Worker(
            `const {parentPort,workerData}=require('node:worker_threads');(async()=>{const {openWalletLedger}=await import(workerData.module);const w=openWalletLedger(workerData.path);try{parentPort.postMessage(w.dailyComplete('ABC',workerData.op,workerData.date,workerData.moves));}finally{w.close();}})().catch(e=>{throw e});`,
            {
              eval: true,
              workerData: {
                module: new URL("../server/economy/wallet.mjs", import.meta.url)
                  .href,
                path,
                op: randomUUID(),
                date: d.date,
                moves: d.level.solution,
              },
            },
          );
          let result;
          worker.once("message", (value) => {
            result = value;
          });
          worker.once("exit", (code) =>
            code === 0 ? resolve(result) : reject(Error(`worker exit ${code}`)),
          );
          worker.once("error", reject);
        });
      const results = await Promise.all([worker(), worker()]);
      expect(results.map((r) => r.receipt.coins).sort((a, b) => a - b)).toEqual(
        [0, 50],
      );
      w = openWalletLedger(path);
      expect(w.get("ABC")).toMatchObject({ coins: 50, gems: 5 });
      expect(w.history("ABC")).toHaveLength(1);
      expect(verifyLedgerIntegrity(path).ok).toBe(true);
    } finally {
      w?.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it("does not repay reviewed imported daily entitlements or alter imported balances", () => {
    const w = openWalletLedger(":memory:", { now: () => today });
    try {
      const backup = validateSnapshot({
        schemaVersion: 1,
        gameId: "arowgo",
        trust: "unverified-local",
        entries: [
          {
            key: "arowgo.profile.v1",
            raw: JSON.stringify({
              ...guest(),
              gems: 25,
              dailyProgress: {
                completedDates: ["2026-12-02"],
                currentStreak: 1,
                maxStreak: 1,
                lastCompletedDate: "2026-12-02",
              },
            }),
          },
        ],
      });
      const manifest = {
        accountId: "ABC",
        approvalId: randomUUID(),
        backupHash: createHash("sha256")
          .update(JSON.stringify(backup))
          .digest("hex"),
        coins: 150,
        gems: 25,
        cleared: [],
        owned: ["classic"],
        gemGiftClaimed: true,
        welcomeClaimed: true,
      };
      w.importReviewedLegacy("ABC", manifest.approvalId, manifest, backup);
      const before = w.get("ABC");
      const daily = w.dailyStart("ABC", randomUUID());
      expect(
        w.dailyComplete("ABC", randomUUID(), daily.date, daily.level.solution)
          .receipt,
      ).toMatchObject({ coins: 0, gems: 0, isFirstClear: false });
      expect(w.get("ABC")).toEqual(before);
      expect(w.overview("ABC").dailyProgress.completedDates).toEqual([
        "2026-12-02",
      ]);
    } finally {
      w.close();
    }
  });
  it("enforces authenticated owner and CSRF at the account command boundary", async () => {
    const w = openWalletLedger(":memory:", { now: () => today });
    try {
      const service = createAccountService({
        provider: { login: async () => ({ id: "ABC", ticket: "test" }) },
        verifyIdentity: async () => {},
        economy: w,
      });
      const a = service.bootstrap();
      expect(() =>
        service.economyCommand(a.id, a.data.csrfToken, {
          action: "daily-start",
          operationId: randomUUID(),
        }),
      ).toThrow("unauthorized");
      const f = service.flow(a.id, a.data.csrfToken, "sign-in");
      const b = await service.google(a.id, a.data.csrfToken, "sign-in", {
        schemaVersion: 1,
        operationId: randomUUID(),
        idToken: "test",
        flowId: f.flowId,
      });
      expect(() =>
        service.economyCommand(b.id, "wrong", {
          action: "daily-start",
          operationId: randomUUID(),
        }),
      ).toThrow("forbidden");
      expect(() =>
        service.economyCommand(b.id, b.data.csrfToken, {
          action: "daily-start",
          operationId: randomUUID(),
          expectedAccountId: "DEF",
        }),
      ).toThrow("account-changed");
      const d = service.economyCommand(b.id, b.data.csrfToken, {
        action: "daily-start",
        operationId: randomUUID(),
        date: "2099-01-01",
        accountId: "DEF",
      });
      expect(d.date).toBe("2026-12-02");
      service.economyCommand(b.id, b.data.csrfToken, {
        action: "daily-complete",
        operationId: randomUUID(),
        date: d.date,
        moves: d.level.solution,
        coins: 999,
        gems: 999,
      });
      expect(w.get("ABC")).toMatchObject({ coins: 50, gems: 5 });
      expect(w.get("DEF")).toBeNull();
    } finally {
      w.close();
    }
  });
});
