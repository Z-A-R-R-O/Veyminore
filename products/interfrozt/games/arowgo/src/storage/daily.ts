import { generatePuzzle } from "../domain/generator.ts";
import { type Level } from "../domain/rules.ts";
import { dailyFallback } from "./daily-fallback.ts";

export * from "./daily-progress.ts";
import { getTodayDateString } from "./daily-progress.ts";
/** Deterministic 32-bit unsigned integer hash from string */
export function dateToSeed(dateStr: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < dateStr.length; i++) {
    h ^= dateStr.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** In-memory cache for generated daily levels */
const dailyLevelCache = new Map<string, Level>();

/** Generates a balanced, solvable daily puzzle for the given date */
export function getDailyLevel(dateStr = getTodayDateString()): Level {
  const cached = dailyLevelCache.get(dateStr);
  if (cached) return cached;

  const baseSeed = dateToSeed(dateStr);
  // Arrow count 10..12, balanced targetScore ~50
  const arrowCount = 10 + (baseSeed % 3);
  const targetScore = 50 + (baseSeed % 10);

  // Deterministically try salted seeds if a specific seed exhausts generation budget
  for (let attempt = 0; attempt < 50; attempt++) {
    const currentSeed = (baseSeed + attempt * 1013904223) >>> 0;
    try {
      const level = generatePuzzle(
        currentSeed,
        arrowCount,
        targetScore,
        `daily-${dateStr}`,
      );
      dailyLevelCache.set(dateStr, level);
      return level;
    } catch {
      // Advance to next deterministic salt if candidate budget exhausted
    }
  }

  // Safe fallback to campaign level 5 if all 50 generation attempts fail
  const fallback = { ...dailyFallback, levelId: `daily-${dateStr}` };
  dailyLevelCache.set(dateStr, fallback);
  return fallback;
}
