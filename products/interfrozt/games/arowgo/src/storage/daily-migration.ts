import { isDailyDate, DAILY_REWARD_COINS } from "./daily-progress.ts";

type Entry = { key: string; raw: string };
/** Review must not repair malformed history or union conflicting sources into currency. */
export function migrationDailyDates(entries: ReadonlyArray<Entry>): string[] {
  const read = (key: string) => {
    const entry = entries.find((e) => e.key === key);
    return entry ? JSON.parse(entry.raw) : undefined;
  };
  const profile = read("arowgo.profile.v1");
  const primary = profile?.dailyProgress;
  const legacy = read("arowgo.daily.v1");
  const validate = (value: any): string[] => {
    if (
      !value ||
      !Array.isArray(value.completedDates) ||
      !value.completedDates.every(isDailyDate) ||
      new Set(value.completedDates).size !== value.completedDates.length ||
      !Number.isSafeInteger(value.currentStreak) ||
      value.currentStreak < 0 ||
      !Number.isSafeInteger(value.maxStreak) ||
      value.maxStreak < value.currentStreak
    )
      throw Error("Daily history needs recovery before migration.");
    const dates = [...value.completedDates].sort() as string[];
    if (
      value.lastCompletedDate !== (dates.at(-1) ?? null) ||
      value.currentStreak > dates.length ||
      value.maxStreak > dates.length ||
      (dates.length > 0 && value.currentStreak === 0)
    )
      throw Error("Daily history needs recovery before migration.");
    return dates;
  };
  const oldDates = legacy === undefined ? [] : validate(legacy);
  const dates = primary === undefined ? oldDates : validate(primary);
  if (primary !== undefined && oldDates.some((date) => !dates.includes(date)))
    throw Error(
      "Daily histories disagree. Recover the local save before migration.",
    );
  // Completed but unpaid boards must recover in guest mode before their wallet is reviewed.
  // Backup boards are recovery bytes, never additional reward entitlements.
  for (const entry of entries) {
    const match = /^arowgo\.daily\.(\d{4}-\d{2}-\d{2})\.v1$/.exec(entry.key);
    if (!match) continue;
    const state = JSON.parse(entry.raw);
    if (!isDailyDate(match[1]) || !state || typeof state !== "object")
      throw Error("Daily board needs recovery before migration.");
    if (
      state.status === "complete" &&
      state.mode === "story" &&
      !dates.includes(match[1])
    )
      throw Error(
        "Recover the pending daily reward in guest play before migration.",
      );
  }
  return dates;
}
export function migrationDailyCoins(entries: ReadonlyArray<Entry>): number {
  return migrationDailyDates(entries).length * DAILY_REWARD_COINS;
}
