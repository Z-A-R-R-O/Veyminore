export const difficulties = ["chill", "normal", "cooked"] as const;
export type Difficulty = (typeof difficulties)[number];

export const difficultyRules = {
  chill: {
    powerInterval: 25,
    powerExpiry: 18,
    interval: 35,
    warning: 5,
    enemyCap: 4,
  },
  normal: {
    powerInterval: 20,
    powerExpiry: 14,
    interval: 25,
    warning: 4,
    enemyCap: 8,
  },
  cooked: {
    powerInterval: 15,
    powerExpiry: 10,
    interval: 18,
    warning: 3,
    enemyCap: 12,
  },
} as const;

export function intensity(tick: number, rate: number) {
  // Sandbox progression. An objective can supply its own phase later.
  return Math.min(2, Math.floor(tick / (60 * rate)));
}
