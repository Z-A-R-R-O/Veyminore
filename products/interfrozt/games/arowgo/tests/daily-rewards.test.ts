import { describe, expect, it } from "vitest";
import {
  claimDailyReward,
  dailyProgressFrom,
} from "../src/storage/daily-rewards";
import { guest, PROFILE_KEY, readProfile } from "../src/storage/profile";
import {
  DAILY_STORAGE_KEY,
  defaultDailyProgress,
  recordDailyCompletion,
} from "../src/storage/daily-progress";

function fixture() {
  const legacy = recordDailyCompletion(
    defaultDailyProgress(),
    "2026-12-01",
  ).progress;
  const data = new Map<string, string>([
    [
      PROFILE_KEY,
      JSON.stringify({ ...guest(), gems: 73, spent: 90, name: "Player" }),
    ],
    [DAILY_STORAGE_KEY, JSON.stringify(legacy)],
    ["arowgo.save.v1", "untouched campaign"],
  ]);
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
  };
}
describe("atomic daily rewards", () => {
  it("preserves legacy history, existing balances, purchases and campaign, with one write", () => {
    const store = fixture(),
      before = new Map(store.data);
    const writes: string[] = [];
    const result = claimDailyReward(
      {
        ...store,
        setItem(k, v) {
          writes.push(k);
          store.setItem(k, v);
        },
      },
      "2026-12-02",
      true,
    );
    expect(writes).toEqual([PROFILE_KEY]);
    expect(result.profile.gems).toBe(78);
    expect(result.profile.spent).toBe(90);
    expect(result.receipt).toMatchObject({
      coins: 50,
      gems: 5,
      streak: 2,
      isFirstClear: true,
    });
    expect(store.getItem(DAILY_STORAGE_KEY)).toBe(
      before.get(DAILY_STORAGE_KEY),
    );
    expect(store.getItem("arowgo.save.v1")).toBe(before.get("arowgo.save.v1"));
    expect(dailyProgressFrom(store).completedDates).toEqual([
      "2026-12-01",
      "2026-12-02",
    ]);
    expect(readProfile(store.getItem(PROFILE_KEY)).dailyProgress).toEqual(
      result.progress,
    );
  });
  it.each(["before", "after"])(
    "recovers interruption %s the sole commit without double granting",
    (phase) => {
      const store = fixture(),
        original = store.getItem(PROFILE_KEY);
      const interrupted = {
        ...store,
        setItem(k: string, v: string) {
          if (phase === "after") store.setItem(k, v);
          throw Error("interrupted");
        },
      };
      expect(() => claimDailyReward(interrupted, "2026-12-02", true)).toThrow();
      if (phase === "before") expect(store.getItem(PROFILE_KEY)).toBe(original);
      const recovered = claimDailyReward(store, "2026-12-02", true);
      expect(recovered.profile.gems).toBe(78);
      const again = claimDailyReward(store, "2026-12-02", true);
      expect(again.profile.gems).toBe(78);
      expect(again.receipt.gems).toBe(0);
      expect(dailyProgressFrom(store).completedDates).toHaveLength(2);
    },
  );
  it("does not regrant migrated dates, rollback dates or account-wallet currency", () => {
    const store = fixture();
    expect(claimDailyReward(store, "2026-12-01", true).receipt.coins).toBe(0);
    expect(claimDailyReward(store, "2026-11-30", true).receipt.gems).toBe(0);
    expect(claimDailyReward(store, "2026-12-02", false).profile.gems).toBe(73);
    expect(claimDailyReward(store, "2026-12-02", true).receipt.gems).toBe(0);
  });
  it("does not overwrite a corrupt profile", () => {
    const store = fixture();
    store.setItem(PROFILE_KEY, "broken");
    expect(() => claimDailyReward(store, "2026-12-02", true)).toThrow();
    expect(store.getItem(PROFILE_KEY)).toBe("broken");
  });
  it("fails closed on corrupt history and impossible calendar dates", () => {
    const store = fixture();
    const before = store.getItem(PROFILE_KEY);
    expect(() => claimDailyReward(store, "2026-02-30", true)).toThrow();
    store.setItem(DAILY_STORAGE_KEY, "broken");
    expect(() => claimDailyReward(store, "2026-12-02", true)).toThrow();
    expect(store.getItem(PROFILE_KEY)).toBe(before);
  });
});
