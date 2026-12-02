import { PROFILE_KEY, readProfile } from "./profile";
import {
  DAILY_STORAGE_KEY,
  readDailyProgress,
  recordDailyCompletion,
  isDailyDate,
} from "./daily-progress";

export interface DailyStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Legacy history is read-only. New progress and gems commit in ONE storage write. */
export function dailyProgressFrom(storage: DailyStorage) {
  return (
    readProfile(storage.getItem(PROFILE_KEY)).dailyProgress ??
    readDailyProgress(storage.getItem(DAILY_STORAGE_KEY))
  );
}

export function claimDailyReward(
  storage: DailyStorage,
  date: string,
  rewards: boolean,
) {
  const raw = storage.getItem(PROFILE_KEY);
  const profile = readProfile(raw);
  const storedProgress = raw ? JSON.parse(raw)?.dailyProgress : undefined;
  const legacy = storage.getItem(DAILY_STORAGE_KEY);
  const source = storedProgress ?? (legacy ? JSON.parse(legacy) : undefined);
  if (
    source !== undefined &&
    (!source ||
      !Array.isArray(source.completedDates) ||
      !source.completedDates.every(isDailyDate) ||
      new Set(source.completedDates).size !== source.completedDates.length ||
      !(
        source.lastCompletedDate === null ||
        isDailyDate(source.lastCompletedDate)
      ) ||
      !Number.isSafeInteger(source.currentStreak) ||
      source.currentStreak < 0 ||
      !Number.isSafeInteger(source.maxStreak) ||
      source.maxStreak < source.currentStreak)
  ) {
    throw Error("Daily history needs recovery");
  }
  // Never replace an unreadable existing profile with defaults to award a prize.
  if (raw) {
    const saved = JSON.parse(raw);
    if (
      !saved ||
      saved.name !== profile.name ||
      (saved.gems !== undefined && saved.gems !== profile.gems) ||
      JSON.stringify(saved.owned) !== JSON.stringify(profile.owned)
    )
      throw Error("Profile needs recovery");
  }
  const result = recordDailyCompletion(dailyProgressFrom(storage), date);
  const coins = rewards ? result.coinsEarned : 0;
  const gems = rewards ? result.gemsEarned : 0;
  const next = {
    ...profile,
    gems: profile.gems + gems,
    dailyProgress: result.progress,
  };
  if (!Number.isSafeInteger(next.gems)) throw Error("Invalid gem balance");
  if (result.isFirstClearToday)
    storage.setItem(PROFILE_KEY, JSON.stringify(next));
  return {
    profile: result.isFirstClearToday ? next : profile,
    progress: result.progress,
    receipt: {
      date,
      streak: result.progress.currentStreak,
      isFirstClear: result.isFirstClearToday,
      coins,
      gems,
    },
  };
}
