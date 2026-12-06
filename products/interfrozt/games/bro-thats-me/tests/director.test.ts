import { describe, expect, test } from "vitest";
import {
  advanceChaos,
  announceChaos,
  canStart,
  chaosTuning,
  type ChaosId,
} from "../src/domain/chaos";
import { difficultyRules, intensity } from "../src/domain/difficulty";
import { invasionRequest } from "../src/domain/invasion";
import {
  configureDifficulty,
  createSandbox,
  neutralIntent,
  sandboxTuning,
  stepSandbox,
  type Sandbox,
} from "../src/domain/movement";
import { issuePower } from "../src/domain/powers";

const rate = sandboxTuning.tickRate;

function match() {
  const state = createSandbox(314, { chaosEnabled: true, lava: [] });
  for (const [id, bro] of state.bros.entries()) {
    Object.assign(bro, {
      x: [340, 700, 540, 790][id],
      feet: 448,
      grounded: true,
      life: id < 2 ? "ALIVE" : "GHOST",
    });
  }
  return state;
}
const active = (state: Sandbox, id: ChaosId) => {
  state.chaos.nextAt = null;
  state.powers.nextAt = null;
  expect(
    announceChaos(
      state.chaos,
      id,
      state.bros,
      state.mode,
      state.lava,
      0,
      sandboxTuning,
      { ...chaosTuning, warning: 0.01 },
    ),
  ).toBe(true);
  return state;
};
function run(state: Sandbox, count: number, move: number = 0) {
  for (let i = 0; i < count; i++)
    state = stepSandbox(state, [
      { move: move === 1 ? 1 : 0, jump: false },
      neutralIntent,
    ]);
  return state;
}

describe("private-match director", () => {
  test.each(["chill", "normal", "cooked"] as const)(
    "%s pins initial cadence and issued expiry",
    (difficulty) => {
      let state = match();
      configureDifficulty(state, difficulty);
      const rules = difficultyRules[difficulty];
      expect(state.chaos.nextAt).toBe(rate * rules.interval);
      expect(state.powers.nextAt).toBe(rate * rules.powerInterval);
      state.tick = state.powers.nextAt! - 1;
      state = stepSandbox(state, []);
      const slot = state.powers.slots[0]!;
      expect(slot.expires - slot.issued).toBe(rate * rules.powerExpiry);
      const next = state.chaos.nextAt;
      configureDifficulty(state, difficulty === "normal" ? "chill" : "normal");
      expect(state.chaos.director).toBe(difficulty);
      expect(state.chaos.nextAt).toBe(next);
      expect(state.powers.slots[0]?.expires).toBe(slot.expires);
    },
  );
  test("elapsed tiers are capped and future scheduling avoids immediate repetition", () => {
    expect(
      [0, 7199, 7200, 14400, 720000].map((tick) => intensity(tick, rate)),
    ).toEqual([0, 0, 1, 2, 2]);
    let state = match();
    configureDifficulty(state, "cooked");
    state.tick = 16000;
    state.chaos.nextAt = 16001;
    state.chaos.lastEvent = "C01";
    const replay = stepSandbox(state, []);
    state = stepSandbox(state, []);
    expect(state.chaos).toEqual(replay.chaos);
    expect(state.chaos.event?.id).not.toBe("C01");
    expect(state.chaos.event!.starts - state.tick).toBe(3 * rate);
    expect(state.chaos.nextAt! - state.tick).toBe(Math.ceil(18 * 0.76 * rate));
  });
  test("seeded co-op scheduling can select both squad challenges with the real roster", () => {
    const chosen = new Set<ChaosId>();
    for (let seed = 0; seed < 32; seed++) {
      const state = match();
      configureDifficulty(state, "normal");
      state.chaos.rng = Math.imul(seed, 0x9e3779b9) >>> 0;
      state.chaos.nextAt = 1;
      const event = stepSandbox(
        state,
        [],
        undefined,
        undefined,
        undefined,
        undefined,
        [true, true, null, null],
      ).chaos.event!;
      chosen.add(event.id);
      if (event.id === "C05" || event.id === "C06")
        expect(event.participants).toEqual([0, 1]);
    }
    expect(chosen).toContain("C05");
    expect(chosen).toContain("C06");
    expect(chosen).not.toContain("C04");
  });
  test("empty safe pool defers and unsupported invasions are ineligible", () => {
    let state = match();
    configureDifficulty(state, "normal");
    expect(
      canStart(
        state.chaos,
        "C04",
        state.bros,
        state.mode,
        [],
        0,
        sandboxTuning,
      ),
    ).toBe(false);
    state.chaos.abandoned = "east";
    state.bros[0].grounded = false;
    state.chaos.nextAt = 1;
    state = stepSandbox(state, []);
    expect(state.chaos.event).toBeNull();
    expect(state.chaos.nextAt).toBe(121);
  });
  test("C04 requests only validated affordable sockets once, and acknowledges completion", () => {
    const s = match();
    configureDifficulty(s, "chill");
    const status = { liveCount: 3 };
    expect(
      announceChaos(
        s.chaos,
        "C04",
        s.bros,
        s.mode,
        [],
        0,
        sandboxTuning,
        chaosTuning,
        undefined,
        status,
      ),
    ).toBe(true);
    const event = s.chaos.event!;
    expect(event.spawn).toHaveLength(1);
    expect(event.spawn![0].x).not.toBe(320);
    expect(invasionRequest(event, event.starts)).toBeNull();
    advanceChaos(
      s.chaos,
      s.bros,
      s.mode,
      [],
      event.starts,
      sandboxTuning,
      chaosTuning,
      status,
    );
    expect(invasionRequest(event, event.starts)?.serial).toBe(event.serial);
    expect(invasionRequest(event, event.starts + 1)).toBeNull();
    advanceChaos(
      s.chaos,
      s.bros,
      s.mode,
      [],
      event.starts + 2,
      sandboxTuning,
      chaosTuning,
      { liveCount: 0, completedSerial: event.serial },
    );
    expect(event.phase).toBe("RECOVERY");
    expect(event.ends - event.starts - 2).toBe(chaosTuning.recovery * rate);
  });
  test("C04 cancels its request if the budget disappears during warning", () => {
    const s = match();
    configureDifficulty(s, "chill");
    expect(
      announceChaos(
        s.chaos,
        "C04",
        s.bros,
        s.mode,
        [],
        0,
        sandboxTuning,
        chaosTuning,
        undefined,
        { liveCount: 0 },
      ),
    ).toBe(true);
    advanceChaos(
      s.chaos,
      s.bros,
      s.mode,
      [],
      s.chaos.event!.starts,
      sandboxTuning,
      chaosTuning,
      { liveCount: 4 },
    );
    expect(s.chaos.event).toBeNull();
    expect(s.chaos.records.at(-1)?.phase).toBe("CANCELLED");
  });
  test("S02 resets progress after voluntary movement and allows retry", () => {
    let s = run(active(match(), "C06"), 180);
    expect(s.chaos.event!.stillTicks).toBeGreaterThan(100);
    const before = s.chaos.event!.activeEnds;
    s = run(s, 4, 1);
    expect(s.chaos.event!.stillTicks).toBe(0);
    s = run(s, 385);
    expect(s.chaos.event).toMatchObject({
      result: "held still",
      activeEnds: before,
      consequence: null,
    });
  });
  test("S02 late forced Rocket displacement cancels without blame or lost power", () => {
    let s = run(active(match(), "C06"), 290);
    s = run(s, 5, 1);
    s = run(s, 90);
    issuePower(s.powers, 0, "P03", s.tick, 1);
    s = stepSandbox(s, []);
    expect(s.powers.events[0]?.id).toBe("P03");
    expect(s.chaos.records.at(-1)).toMatchObject({
      phase: "CANCELLED",
      consequence: null,
    });
  });
  test("S02 fails once on voluntary noncompliance with a bounded consequence", () => {
    let s = active(match(), "C06");
    for (let i = 0; i < 724; i++)
      s = stepSandbox(s, [{ move: 0, jump: i % 40 === 0 }]);
    expect(s.chaos.event).toMatchObject({ result: "expired" });
    expect(s.chaos.event?.consequence).not.toBeNull();
    expect(
      s.chaos.records.filter(({ phase }) => phase === "RECOVERY"),
    ).toHaveLength(1);
  });
  test("challenge disconnect clears progress without paying a penalty", () => {
    let s = run(active(match(), "C06"), 140);
    const end = s.chaos.event!.ends;
    while (s.tick < end)
      s = stepSandbox(s, [], undefined, undefined, undefined, undefined, [
        true,
        false,
      ]);
    expect(s.chaos.records.at(-1)).toMatchObject({
      phase: "CANCELLED",
      consequence: null,
      tick: end,
    });
    expect(s.chaos.followOn).toBe(false);
  });
});
