import { disasterMatch, quickChaos } from "./disaster-room";

export const challengeRules = { ...quickChaos, recovery: 2 };

export function challengeMatch(id: "C05" | "C06", roster: readonly number[]) {
  return disasterMatch(
    id,
    undefined,
    (state) => {
      for (const [index, bro] of state.bros.entries())
        Object.assign(bro, {
          x: [338, 720, 402, 640][index],
          feet: 448,
          grounded: true,
          life: roster.includes(index) ? "ALIVE" : "GHOST",
        });
    },
    challengeRules,
  );
}
