import {
  announceChaos,
  chaosTuning,
  type ChaosId,
} from "../../src/domain/chaos";
import { createSandbox, sandboxTuning } from "../../src/domain/movement";
import { issuePower } from "../../src/domain/powers";
import type { BlockId } from "../../src/domain/terrain";

export const quickChaos = {
  ...chaosTuning,
  warning: 1.5,
  blackout: 2.5,
  gap: 1.6,
  lava: 1.8,
  recovery: 0.6,
};

export function disasterMatch(
  id: ChaosId,
  block?: BlockId,
  configure?: (state: ReturnType<typeof createSandbox>) => void,
  rules = quickChaos,
) {
  const state = createSandbox(205, { powersEnabled: false });
  Object.assign(state.bros[0], { x: 340, feet: 448, facing: 1 });
  Object.assign(state.bros[1], { x: 730, feet: 448, facing: 1 });
  configure?.(state);
  announceChaos(
    state.chaos,
    id,
    state.bros,
    state.mode,
    state.lava,
    0,
    sandboxTuning,
    rules,
    block,
  );
  return state;
}

export function blackoutFixture() {
  return disasterMatch("C01", undefined, (state) => {
    issuePower(state.powers, 0, "P03", 0, 220);
    issuePower(state.powers, 1, "P04", 0, 780);
  });
}
