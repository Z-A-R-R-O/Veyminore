import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import {
  migrationPacket,
  activateAccountCopy,
} from "../src/account/economy-migration";
import { captureLegacyBackup } from "../src/account/legacy-backup";
import { restoreBackup, validateBackup } from "../src/account/cloud-local";
import { guest } from "../src/storage/profile";
import {
  defaultDailyProgress,
  recordDailyCompletion,
} from "../src/storage/daily-progress";
import { newSession } from "../src/application/session";
import { levels } from "../src/domain/campaign";
// @ts-expect-error Native Node server module has no TypeScript declaration.
import { openWalletLedger } from "../server/economy/wallet.mjs";
// @ts-expect-error Native Node server module has no TypeScript declaration.
import * as cloud from "../server/account/cloud.mjs";
const { validateSnapshot, packSnapshot, unpackSnapshot } = cloud;
function memory(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}
const history = (dates = ["2026-12-01", "2026-12-02"]) =>
  dates.reduce(
    (p, d) => recordDailyCompletion(p, d).progress,
    defaultDailyProgress(),
  );
function fixture(source = "profile", spent = 40) {
  const p = {
    ...guest(),
    gems: 7,
    spent,
    timeBoosts: ["used-boost"],
    owned: ["classic", "mint"],
    equipped: "mint",
    ...(source === "profile" || source === "both"
      ? { dailyProgress: history() }
      : {}),
  };
  const state = {
    ...newSession(levels[0], randomUUID()),
    claimed: true,
    bestStars: 2,
    coins: 25,
  };
  return memory({
    "arowgo.profile.v1": JSON.stringify(p),
    "arowgo.slice.v1": JSON.stringify(state),
    ...(source === "legacy" || source === "both"
      ? { "arowgo.daily.v1": JSON.stringify(history()) }
      : {}),
  });
}
describe("daily migration safety", () => {
  it.each(["profile", "legacy", "both"])(
    "preserves net coins, spent gems, progress and original bytes from %s history",
    async (source) => {
      const s = fixture(source),
        snapshot = captureLegacyBackup(s),
        original = JSON.stringify(snapshot);
      const packet = await migrationPacket("ABC", snapshot);
      expect(packet.manifest).toMatchObject({
        coins: 85,
        gems: 7,
        cleared: [levels[0].levelId],
        owned: ["classic", "mint"],
      });
      expect(JSON.stringify(captureLegacyBackup(s))).toBe(original);
      const w = openWalletLedger(":memory:", {
        now: () => Date.parse("2026-12-02T12:00:00Z"),
      });
      try {
        const imported = w.importReviewedLegacy(
          "ABC",
          packet.manifest.approvalId,
          packet.manifest,
          packet.backup,
        );
        expect(imported.wallet).toMatchObject({ coins: 85, gems: 7 });
        expect(
          w.importReviewedLegacy(
            "ABC",
            packet.manifest.approvalId,
            packet.manifest,
            packet.backup,
          ),
        ).toEqual(imported);
        expect(() =>
          w.importReviewedLegacy(
            "ABC",
            randomUUID(),
            packet.manifest,
            packet.backup,
          ),
        ).toThrow("import-conflict");
        const issued = w.dailyStart("ABC", randomUUID());
        expect(
          w.dailyComplete(
            "ABC",
            randomUUID(),
            issued.date,
            issued.level.solution,
          ).receipt,
        ).toMatchObject({ coins: 0, gems: 0 });
        expect(w.get("ABC")).toMatchObject({ coins: 85, gems: 7 });
        expect(w.overview("ABC").progress).toContainEqual({
          levelId: levels[0].levelId,
          bestStars: 2,
        });
        expect(w.migrationBackup("ABC")).toEqual(validateSnapshot(snapshot));
        activateAccountCopy(s, "ABC", snapshot);
        expect(JSON.stringify(captureLegacyBackup(s))).toBe(original);
        expect(
          JSON.parse(s.getItem("arowgo.economy.ABC.save.arowgo.profile.v1")!),
        ).toMatchObject({ spent: 40, gems: 7, timeBoosts: ["used-boost"] });
      } finally {
        w.close();
      }
    },
  );
  it("subtracts all net spending once and does not grant historic gems again", async () => {
    const s = fixture("profile", 125);
    const p = await migrationPacket("ABC", captureLegacyBackup(s));
    expect(p.manifest.coins).toBe(0);
    expect(p.manifest.gems).toBe(7);
    const bad = fixture("profile", 126);
    await expect(
      migrationPacket("ABC", captureLegacyBackup(bad)),
    ).rejects.toThrow("Spending exceeds");
  });
  it("accepts a legacy subset without adding it twice; rejects divergent histories", async () => {
    const s = fixture("both");
    s.setItem("arowgo.daily.v1", JSON.stringify(history(["2026-12-01"])));
    expect(
      (await migrationPacket("ABC", captureLegacyBackup(s))).manifest.coins,
    ).toBe(85);
    s.setItem("arowgo.daily.v1", JSON.stringify(history(["2026-11-30"])));
    await expect(
      migrationPacket("ABC", captureLegacyBackup(s)),
    ).rejects.toThrow("histories disagree");
  });
  it.each(["duplicate", "invalid-date", "bad-streak", "null"])(
    "rejects %s history without normalization or writes",
    async (kind) => {
      const s = fixture("legacy");
      const h: any = history();
      if (kind === "duplicate") h.completedDates.push(h.completedDates[0]);
      if (kind === "invalid-date") h.completedDates[0] = "2026-02-30";
      if (kind === "bad-streak") h.currentStreak = 100;
      s.setItem("arowgo.daily.v1", JSON.stringify(kind === "null" ? null : h));
      const before = JSON.stringify(captureLegacyBackup(s));
      await expect(
        migrationPacket("ABC", captureLegacyBackup(s)),
      ).rejects.toThrow();
      expect(JSON.stringify(captureLegacyBackup(s))).toBe(before);
    },
  );
  it("captures exact daily boards/backups and legacy history through local/cloud restore; blocks unpaid completion", async () => {
    const s = fixture("legacy");
    const key = "arowgo.daily.2026-12-03.v1";
    s.setItem(key, JSON.stringify({ mode: "story", status: "complete" }));
    s.setItem(key + ".backup", "{original recovery bytes}");
    const snapshot = captureLegacyBackup(s);
    expect(validateBackup(snapshot)).toEqual(snapshot);
    expect(validateSnapshot(snapshot)).toEqual(snapshot);
    expect(unpackSnapshot(packSnapshot(snapshot))).toEqual(snapshot);
    const target = memory();
    restoreBackup(target, captureLegacyBackup(target), snapshot, "ABC");
    expect(captureLegacyBackup(target)).toEqual(snapshot);
    await expect(migrationPacket("ABC", snapshot)).rejects.toThrow(
      "pending daily reward",
    );
    s.setItem(key, JSON.stringify({ mode: "practice", status: "complete" }));
    expect(
      (await migrationPacket("ABC", captureLegacyBackup(s))).manifest.coins,
    ).toBe(85);
  });
  it("rejects invalid history in direct reviewed import and rolls back balances on claim-write failure", async () => {
    const dir = mkdtempSync(join(tmpdir(), "arowgo-daily-import-"));
    const path = join(dir, "wallet.sqlite");
    let w = openWalletLedger(path, {
      now: () => Date.parse("2026-12-02T12:00:00Z"),
    });
    try {
      const packet = await migrationPacket(
        "ABC",
        captureLegacyBackup(fixture("legacy")),
      );
      const bad = {
        ...packet.backup,
        entries: packet.backup.entries.map((e) =>
          e.key === "arowgo.daily.v1" ? { ...e, raw: "null" } : e,
        ),
      };
      expect(() =>
        w.importReviewedLegacy(
          "DEF",
          randomUUID(),
          { ...packet.manifest, accountId: "DEF" },
          bad,
        ),
      ).toThrow();
      expect(w.get("DEF")).toBeNull();
      const db = new DatabaseSync(path);
      db.exec(
        "CREATE TRIGGER fail BEFORE INSERT ON daily_issues BEGIN SELECT RAISE(ABORT,'injected'); END;",
      );
      expect(() =>
        w.importReviewedLegacy(
          "ABC",
          packet.manifest.approvalId,
          packet.manifest,
          packet.backup,
        ),
      ).toThrow();
      expect(w.get("ABC")).toBeNull();
      expect(w.migrationBackup("ABC")).toBeNull();
      db.exec("DROP TRIGGER fail");
      db.close();
      w.importReviewedLegacy(
        "ABC",
        packet.manifest.approvalId,
        packet.manifest,
        packet.backup,
      );
      w.close();
      w = openWalletLedger(path, {
        now: () => Date.parse("2026-12-02T12:00:00Z"),
      });
      const daily = w.dailyStart("ABC", randomUUID());
      expect(
        w.dailyComplete("ABC", randomUUID(), daily.date, daily.level.solution)
          .receipt.coins,
      ).toBe(0);
      expect(w.get("ABC")).toMatchObject({ coins: 85, gems: 7 });
    } finally {
      w.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
