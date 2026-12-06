import { expect, test } from "vitest";
import {
  scriptDrillInputs,
  startDrill,
  type Drill,
} from "../src/application/drills";
import {
  announceChaos,
  arenaTerrain,
  canStart,
  chaosTuning,
  compatibility,
  createChaos,
  isBlackout,
  synchronizedCount,
} from "../src/domain/chaos";
import { combatTuning } from "../src/domain/combat";
import {
  createSandbox,
  neutralIntent,
  sandboxTuning as movement,
  stepSandbox,
  type Intent,
  type Sandbox,
} from "../src/domain/movement";
import { issuePower, powerTuning } from "../src/domain/powers";
import { room } from "../src/domain/room";
import { mutableBlocks } from "../src/domain/terrain";

const jump: Intent = { move: 0, jump: true };

function advance(state: Sandbox, ticks: number, drill?: Drill) {
  for (let i = 0; i < ticks; i++) {
    const inputs = state.bros.map(() => neutralIntent);
    if (drill) scriptDrillInputs(drill, state, inputs);
    state = stepSandbox(state, inputs);
  }
  return state;
}

function toActive(drill: Drill) {
  const before = startDrill(drill);
  return advance(before, before.chaos.event!.starts, drill);
}

function supports(state: Sandbox, x: number) {
  return arenaTerrain(state.chaos, state.lava).surfaces.some(
    (surface) =>
      surface.y === 448 && x >= surface.x && x < surface.x + surface.width,
  );
}

test("free play uses the 25-second seeded schedule without sharing the power RNG", () => {
  const setup = startDrill("free", 81);
  expect(setup.chaos.nextAt).toBe(3000);
  setup.tick = 2998;
  expect(stepSandbox(setup, []).chaos.event).toBeNull();
  const at = { ...setup, tick: 2999 };
  const a = stepSandbox(at, []);
  const b = stepSandbox({ ...at, powers: { ...at.powers, rng: 98324 } }, []);
  expect(a.chaos).toEqual(b.chaos);
  expect(a.chaos.event?.phase).toBe("WARNING");
  expect(a.chaos.event!.starts - a.tick).toBe(480);
  expect(a.chaos.event?.id).not.toBe("C05");
  expect(advance(a, 700).chaos).toEqual(advance(b, 700).chaos);
  expect(advance(a, 700)).toEqual(advance(stepSandbox(at, []), 700));
});

test("warning remains solid, an east gap opens on schedule, and immutable refuges stay reachable", () => {
  const setup = startDrill("floor-gap");
  const block = mutableBlocks.east;
  const start = setup.chaos.event!.starts;
  const warned = advance(setup, start - 1);
  expect(arenaTerrain(warned.chaos, warned.lava).states.east).toBe("WARNING");
  expect(supports(warned, 854)).toBe(true);
  const open = stepSandbox(warned, []);
  expect(arenaTerrain(open.chaos, open.lava).states.east).toBe("OPEN");
  expect(open.chaos.event!.ends - open.tick).toBe(600);
  expect(supports(open, 854)).toBe(false);
  for (const x of [345, 650]) expect(supports(open, x)).toBe(true);
  expect(room.width).toBe(960);
  expect(room.height).toBe(540);

  // Measure a real traverse from the inner floor toward the far lip.
  Object.assign(open.bros[0], { x: block.x - 25, feet: 448, vx: 210 });
  let crossing = stepSandbox(open, [{ move: 1, jump: true }]);
  for (let i = 0; i < 135; i++)
    crossing = stepSandbox(crossing, [{ move: 1, jump: false }]);
  expect(crossing.bros[0].life).toBe("ALIVE");
  expect(crossing.bros[0].x).toBeGreaterThan(block.x + block.width);
  expect(crossing.bros[0].grounded).toBe(true);
});

test("an opened floor lets a stack and a previously landed banana fall", () => {
  const setup = startDrill("floor-gap");
  Object.assign(setup.bros[0], { x: 853, feet: 448 });
  Object.assign(setup.bros[1], { x: 853, feet: 374, support: 0 });
  const starts = setup.chaos.event!.starts;
  setup.tick = starts - 1;
  setup.powers.peels.push({
    id: 1,
    owner: 0,
    x: 865,
    y: 441,
    vx: 0,
    vy: 0,
    landed: true,
    direction: 1,
    expires: 1000,
    ownerGraceUntil: 1000,
  });
  const fallen = advance(setup, 35);
  expect(fallen.bros[0].feet).toBeGreaterThan(475);
  expect(fallen.bros[1].feet).toBeGreaterThan(395);
  expect(fallen.bros[0].feet - fallen.bros[1].feet).toBeGreaterThanOrEqual(
    movement.height - 1e-6,
  );
  expect(fallen.powers.peels[0]?.landed).toBe(false);
  expect(fallen.powers.peels[0]?.y).toBeGreaterThan(470);
});

test("restoration waits for a living collider to clear and never reinserts into it", () => {
  const state = toActive("floor-gap");
  state.tick = state.chaos.event!.ends - 1;
  Object.assign(state.bros[0], { x: 852, feet: 485, grounded: false, vy: 180 });
  const recovering = stepSandbox(state, []);
  expect(arenaTerrain(recovering.chaos, recovering.lava).states.east).toBe(
    "RESTORING",
  );
  expect(supports(recovering, 854)).toBe(false);
  const restored = advance(recovering, 65);
  expect(supports(restored, 854)).toBe(true);
  expect(restored.chaos.event?.restored).toBe(true);
  const complete = advance(restored, 300);
  expect(complete.chaos.event).toBeNull();
  expect(complete.chaos.records.map(({ phase }) => phase)).toEqual([
    "WARNING",
    "ACTIVE",
    "RECOVERY",
    "COMPLETE",
  ]);
});

test("bounded restoration timeout leaves the block safely open for the session", () => {
  let state = toActive("floor-gap");
  state.tick = state.chaos.event!.ends - 1;
  const fast = { ...chaosTuning, restoreWait: 0.025 };
  for (let i = 0; i < 6; i++) {
    Object.assign(state.bros[0], { x: 852, feet: 480, grounded: false, vy: 0 });
    state = stepSandbox(state, [], movement, combatTuning, powerTuning, fast);
  }
  expect(state.chaos.abandoned).toBe("east");
  expect(state.chaos.event?.result).toBe("left open");
  expect(arenaTerrain(state.chaos, state.lava).states.east).toBe("OPEN");
  const settled = advance(state, 300);
  expect(
    canStart(
      settled.chaos,
      "C01",
      settled.bros,
      settled.mode,
      settled.lava,
      settled.tick,
      movement,
    ),
  ).toBe(false);
});

test("Floor Lottery warns without damage, attributes exactly one death, and restores the tile", () => {
  const setup = startDrill("floor-lava");
  const starts = setup.chaos.event!.starts;
  const warning = advance(setup, starts - 1);
  expect(warning.bros[3].life).toBe("ALIVE");
  expect(arenaTerrain(warning.chaos, warning.lava).lava).toHaveLength(1);
  const active = stepSandbox(warning, []);
  expect(active.eliminations).toMatchObject([
    {
      id: 3,
      cause: "lava",
      hazard: { event: "C03", block: "east", serial: 1 },
    },
  ]);
  expect(active.bros[3].life).toBe("GHOST");
  expect(stepSandbox(active, []).eliminations).toEqual([]);
  const after = advance(active, 610);
  expect(arenaTerrain(after.chaos, after.lava).states.east).toBe("SOLID");
  expect(after.bros[3].life).toBe("GHOST");
});

test("Lights Out blocks other events while movement and a personal power match normal physics", () => {
  const state = toActive("blackout");
  expect(isBlackout(state.chaos)).toBe(true);
  expect(state.chaos.event!.ends - state.tick).toBe(720);
  for (const event of ["C01", "C02", "C03", "C05"] as const) {
    expect(
      announceChaos(
        state.chaos,
        event,
        state.bros,
        state.mode,
        state.lava,
        state.tick,
        movement,
        chaosTuning,
      ),
    ).toBe(false);
    expect(compatibility[event].powers).toEqual([
      "P01",
      "P02",
      "P03",
      "P04",
      "P05",
      "P06",
      "P07",
      "P08",
    ]);
  }
  const inputs: Intent[] = [
    {
      move: 1,
      jump: true,
      use: true,
      powerNonce: state.powers.slots[0]?.nonce,
    },
  ];
  const dark = stepSandbox(state, inputs);
  const reference = stepSandbox(
    { ...state, chaos: createChaos(1, 4, null) },
    inputs,
  );
  expect(dark.bros).toEqual(reference.bros);
  expect(dark.powers).toEqual(reference.powers);
  expect(dark.powers.events).toMatchObject([{ id: "P04", mode: "manual" }]);
  expect(isBlackout(advance(dark, 720).chaos)).toBe(false);
});

test("the challenge requires grounded opportunity and excludes ghosts at announcement", () => {
  const state = startDrill("jump-success");
  const chaos = createChaos(1, 4, null);
  state.bros[0].grounded = false;
  expect(
    announceChaos(
      chaos,
      "C05",
      state.bros,
      state.mode,
      state.lava,
      0,
      movement,
      chaosTuning,
    ),
  ).toBe(false);
  state.bros[0].life = "GHOST";
  expect(
    announceChaos(
      chaos,
      "C05",
      state.bros,
      state.mode,
      state.lava,
      0,
      movement,
      chaosTuning,
    ),
  ).toBe(true);
  expect(chaos.event?.participants).toEqual([1, 2, 3]);
});

test("scripted synchronized manual jumps succeed without a synthetic completion flag", () => {
  const state = toActive("jump-success");
  expect(state.chaos.event?.result).toBeNull();
  const finished = advance(state, 100, "jump-success");
  expect(finished.chaos.event?.result).toBe("defused");
  expect(
    finished.chaos.event?.jumps.every((tick) => tick === state.tick + 88),
  ).toBe(true);
  expect(finished.chaos.event?.consequence).toBeNull();
  expect(advance(state, 100, "jump-success")).toEqual(finished);
});

test.each(["jump-staggered", "jump-duplicate", "jump-forced"] as const)(
  "%s cannot satisfy synchronization",
  (drill) => {
    const state = toActive(drill);
    const mid = advance(state, 300, drill);
    expect(mid.chaos.event?.result).toBeNull();
    if (drill === "jump-duplicate")
      expect(mid.chaos.event?.jumps.slice(1)).toEqual([null, null, null]);
    if (drill === "jump-forced") {
      expect(mid.chaos.event?.jumps[0]).toBeNull();
      expect(mid.chaos.event?.jumps.slice(1).every((t) => t !== null)).toBe(
        true,
      );
    }
    expect(
      synchronizedCount(mid.chaos.event!, mid.tick, 120, chaosTuning),
    ).toBe(drill === "jump-staggered" ? 1 : 0);
    const failed = advance(mid, 305, drill);
    expect(failed.chaos.event?.result).toBe("expired");
    expect(
      failed.chaos.records.filter(({ phase }) => phase === "RECOVERY"),
    ).toHaveLength(1);
  },
);

test("rejected airborne inputs do not contribute and retries reward freshly grounded edges", () => {
  let state = toActive("jump-success");
  state = stepSandbox(state, [jump]);
  state = stepSandbox(state, []);
  expect(state.chaos.event?.jumps[0]).not.toBeNull();
  const first = state.chaos.event!.jumps[0];
  state = stepSandbox(state, [jump]);
  expect(state.chaos.event?.jumps[0]).toBe(first);
  state = advance(state, 150);
  expect(
    synchronizedCount(state.chaos.event!, state.tick, 120, chaosTuning),
  ).toBe(0);
  const retry = stepSandbox(state, [jump, jump, jump, jump]);
  expect(retry.chaos.event?.result).toBe("defused");
});

test("participant loss fails once, but a terminal wipe cancels without a consequence", () => {
  const active = toActive("jump-death");
  const lost = advance(active, 185, "jump-death");
  expect(lost.bros[0].life).toBe("GHOST");
  expect(lost.chaos.event?.result).toBe("participant lost");
  expect(
    lost.chaos.records.filter(({ result }) => result === "participant lost"),
  ).toHaveLength(1);
  active.lava = [
    { x: 52, y: 448, width: 405 },
    { x: 523, y: 448, width: 385 },
  ];
  Object.assign(active.bros[2], { x: 600, feet: 448 });
  const terminal = stepSandbox(active, []);
  expect(terminal.phase).toBe("defeat");
  expect(terminal.chaos).toMatchObject({
    event: null,
    nextAt: null,
    followOn: false,
  });
  expect(terminal.chaos.records.at(-1)).toMatchObject({
    phase: "CANCELLED",
    consequence: null,
  });
});

test("failure picks bounded seeded outcomes, and an incompatible follow-on falls back", () => {
  for (const [seed, consequence] of [
    [0, "USE lock"],
    [1000, "Squad bump"],
    [1500, "Lights Out warning"],
  ] as const) {
    const state = toActive("jump-failure");
    state.chaos.rng = seed;
    state.tick = state.chaos.event!.ends - 1;
    const failed = stepSandbox(state, []);
    expect(failed.chaos.event?.consequence).toBe(consequence);
    expect(failed.eliminations).toEqual([]);
    expect(
      failed.bros.every((bro) => Math.abs(bro.knockX) <= chaosTuning.pulse),
    ).toBe(true);
    if (consequence === "Lights Out warning") {
      expect(failed.chaos.followOn).toBe(true);
      const next = advance(failed, 250);
      expect(next.chaos.event).toMatchObject({ id: "C01", phase: "WARNING" });
      expect(next.chaos.followOn).toBe(false);
      expect(next.chaos.event?.sourceSerial).toBe(failed.chaos.event?.serial);
    }
  }
  const incompatible = toActive("jump-failure");
  incompatible.chaos.abandoned = "east";
  incompatible.chaos.rng = 1500;
  incompatible.tick = incompatible.chaos.event!.ends - 1;
  const fallback = stepSandbox(incompatible, []);
  expect(fallback.chaos.event?.consequence).toBe("USE lock");
  expect(fallback.chaos.followOn).toBe(false);
});

test.each(["gap-rocket", "gap-hug", "gap-banana"] as const)(
  "%s keeps manual power activation during mutable terrain",
  (drill) => {
    const state = toActive(drill);
    const use: Intent = {
      move: 0,
      jump: false,
      use: true,
      powerNonce: state.powers.slots[0]?.nonce,
    };
    const cast = stepSandbox(state, [use]);
    expect(cast.powers.events).toMatchObject([{ mode: "manual" }]);
    expect(arenaTerrain(cast.chaos, cast.lava).states.east).toBe("OPEN");
    if (drill === "gap-rocket") expect(cast.bros[0].knockX).toBeGreaterThan(0);
    if (drill === "gap-hug") expect(cast.bros[3].knockX).toBeLessThan(0);
    if (drill === "gap-banana") expect(cast.powers.peels).toHaveLength(1);
    expect(advance(cast, 270)).toEqual(advance(cast, 270));
  },
);

test("a fresh sandbox resets warning, active, recovering and abandoned terrain", () => {
  const warning = startDrill("gap-reset");
  const active = toActive("gap-reset");
  const recovering = advance(active, 600);
  expect(
    [warning, active, recovering].map((state) => state.chaos.event?.phase),
  ).toEqual(["WARNING", "ACTIVE", "RECOVERY"]);
  for (const old of [warning, active, recovering]) {
    const reset = startDrill("gap-reset");
    expect(reset.tick).toBe(0);
    expect(reset.chaos.records).toHaveLength(1);
    expect(arenaTerrain(reset.chaos, reset.lava).states.east).toBe("WARNING");
    expect(reset.powers.peels).toHaveLength(0);
    expect(reset.chaos).toEqual(warning.chaos);
    expect(old.bros).not.toBe(reset.bros);
  }
  expect(createSandbox().chaos).toMatchObject({
    event: null,
    abandoned: null,
    records: [],
  });
});

test("the west opening's outer lip retains a jump route to the left platform", () => {
  const initial = createSandbox(12, { lava: [] });
  const rules = { ...chaosTuning, warning: 0.025 };
  expect(
    announceChaos(
      initial.chaos,
      "C02",
      initial.bros,
      initial.mode,
      initial.lava,
      0,
      movement,
      rules,
      "west",
    ),
  ).toBe(true);
  const open = advance(initial, initial.chaos.event!.starts);
  expect(supports(open, 100)).toBe(false);
  expect(supports(open, 60)).toBe(true);
  Object.assign(open.bros[0], { x: 62, feet: 448, vx: 220 });
  let bro = stepSandbox(open, [{ move: 1, jump: true }]);
  for (let i = 0; i < 125; i++)
    bro = stepSandbox(bro, [{ move: 1, jump: false }]);
  expect(bro.bros[0].life).toBe("ALIVE");
  expect(bro.bros[0].x).toBeGreaterThan(136);
  expect(bro.bros[0].feet).toBe(322);
});

test("jump synchronization includes exactly 500 ms and expires the first edge at 501+ ms", () => {
  function stagger(last: number) {
    let state = toActive("jump-success");
    for (let offset = 0; offset <= last; offset++) {
      const ids = [0, 20, 40, last];
      state = stepSandbox(
        state,
        ids.map((time) => (time === offset ? jump : neutralIntent)),
      );
    }
    return state;
  }
  const inclusive = stagger(60);
  expect(inclusive.chaos.event?.result).toBe("defused");
  expect(inclusive.bros.some((bro) => bro.grounded)).toBe(true);
  const tooLate = stagger(61);
  expect(tooLate.chaos.event?.result).toBeNull();
  expect(
    synchronizedCount(tooLate.chaos.event!, tooLate.tick, 120, chaosTuning),
  ).toBe(3);
});

test("blackout does not defer a compulsory power on a locked or exhausted owner", () => {
  const state = toActive("blackout");
  const slot = state.powers.slots[0]!;
  state.powers.slots[0] = { ...slot, expires: state.tick + 1 };
  Object.assign(state.bros[0].fighter, {
    energy: 0,
    regenAfter: 900,
    useLockedUntil: 900,
    exhaustedUntil: 900,
  });
  const forced = stepSandbox(state, []);
  expect(isBlackout(forced.chaos)).toBe(true);
  expect(forced.powers.events).toMatchObject([
    { id: "P04", mode: "forced", nonce: slot.nonce },
  ]);
  expect(forced.powers.slots[0]).toBeNull();
});

test("P08 visibly launches S01 participants without contributing a manual jump", () => {
  let state = toActive("jump-success");
  issuePower(state.powers, 0, "P08", state.tick, 1);
  state = stepSandbox(state, []);
  expect(state.powers.events[0].targets).toHaveLength(4);
  expect(
    synchronizedCount(
      state.chaos.event!,
      state.tick,
      movement.tickRate,
      chaosTuning,
    ),
  ).toBe(0);
  expect(state.chaos.event?.result).toBeNull();
});

test("P08 resets S02 stillness and cancels without blame when no retry fits", () => {
  let state = startDrill("jump-success");
  state.chaos = createChaos(7, 4, null);
  expect(
    announceChaos(
      state.chaos,
      "C06",
      state.bros,
      state.mode,
      state.lava,
      0,
      movement,
      chaosTuning,
    ),
  ).toBe(true);
  state = advance(state, state.chaos.event!.starts + 150);
  const oldProgress = state.chaos.event?.stillTicks;
  issuePower(state.powers, 0, "P08", state.tick, 1);
  state = stepSandbox(state, []);
  expect(oldProgress).toBeGreaterThan(0);
  expect(state.chaos.event?.stillTicks).toBe(0);
  while (!state.bros.every((bro) => bro.grounded))
    state = stepSandbox(state, []);
  state.tick = state.chaos.event!.ends - 3;
  issuePower(state.powers, 0, "P08", state.tick, 1);
  state = stepSandbox(state, []);
  expect(state.chaos.event).toBeNull();
  expect(state.chaos.records.at(-1)?.phase).toBe("CANCELLED");
  expect(state.chaos.followOn).toBe(false);
});

test.each(["floor-gap", "floor-lava", "blackout"] as const)(
  "Wrong Place uses current authoritative terrain in %s",
  (drill) => {
    let state = toActive(drill);
    const block = state.chaos.event?.block;
    Object.assign(state.bros[0], { x: 650, feet: 448, grounded: true });
    Object.assign(state.bros[1], {
      x: block ? mutableBlocks[block].x + 36 : 340,
      feet: 448,
      grounded: true,
    });
    state.bros[2].life = state.bros[3].life = "GHOST";
    state.powers.slots[0] = null;
    issuePower(state.powers, 0, "P05", state.tick, 2);
    const nonce = state.powers.slots[0]!.nonce;
    state = stepSandbox(state, [
      { ...neutralIntent, use: true, powerNonce: nonce },
    ]);
    if (drill === "blackout") {
      expect(state.bros[0].x).toBe(340);
      expect(state.powers.events[0].targets).toEqual([1]);
    } else {
      expect(state.bros[0].x).toBe(650);
      expect(state.powers.slots[0]?.nonce).toBe(nonce);
      state = stepSandbox(state, []);
      expect(state.powers.events[0]).toMatchObject({
        fallback: true,
        mode: "forced",
      });
    }
  },
);

test("Chill preserves a rider and an existing S01 deadline", () => {
  let state = toActive("jump-success");
  const ends = state.chaos.event!.ends;
  Object.assign(state.bros[0], {
    x: 650,
    feet: 448,
    grounded: true,
    support: null,
  });
  Object.assign(state.bros[1], {
    x: 650,
    feet: 448 - movement.height,
    grounded: true,
    support: 0,
  });
  Object.assign(state.bros[2], { x: 720, feet: 448, grounded: true });
  issuePower(state.powers, 2, "P06", state.tick, 1);
  state = stepSandbox(state, []);
  expect(state.bros[1].support).toBe(0);
  const previous = state.bros[1].feet;
  state = stepSandbox(state, [neutralIntent, jump]);
  expect(state.bros[1].feet).toBe(previous);
  expect(state.chaos.event?.ends).toBe(ends);
  expect(state.chaos.event?.jumps[1]).toBeNull();
});

test("shield wears off in blackout without affecting the event clock", () => {
  const state = toActive("blackout");
  state.bros[0].fighter.shieldUntil = state.tick + 1;
  const later = stepSandbox(state, []);
  expect(later.bros[0].fighter.shieldUntil).toBeLessThanOrEqual(later.tick);
  expect(isBlackout(later.chaos)).toBe(true);
  expect(later.chaos.event?.ends).toBe(state.chaos.event?.ends);
});
