import { expect, test } from "vitest";
import {
  createSandbox as startSandbox,
  neutralIntent,
  sandboxTuning as tuning,
  stepSandbox,
  type Intent,
  type Sandbox,
} from "../src/domain/movement";
import { room } from "../src/domain/room";

const createSandbox = (seed = 1) => startSandbox(seed, { lava: [] });

function advance(state: Sandbox, ticks: number, intents: Intent[] = []) {
  for (let tick = 0; tick < ticks; tick++) {
    state = stepSandbox(state, intents);
    intents = intents.map((intent) => ({ ...intent, jump: false }));
  }
  return state;
}

function drive(move: Intent["move"], jump = false): Intent {
  return { move, jump };
}

function place(
  state: Sandbox,
  id: number,
  x: number,
  feet: number,
  support: number | null = null,
) {
  Object.assign(state.bros[id], { x, feet, support });
}

function expectClear(state: Sandbox) {
  const boxes = state.bros
    .filter((bro) => bro.life === "ALIVE")
    .map(({ x, feet }) => ({
      x: x - tuning.width / 2,
      y: feet - tuning.height,
      width: tuning.width,
      height: tuning.height,
    }));
  for (const box of boxes) {
    expect(box.x).toBeGreaterThanOrEqual(-1e-6);
    expect(box.x + box.width).toBeLessThanOrEqual(room.width + 1e-6);
    expect(box.y).toBeGreaterThanOrEqual(-1e-6);
  }
  const bounds = [...boxes, ...room.surfaces];
  for (let i = 0; i < boxes.length; i++) {
    for (const b of bounds.slice(i + 1)) {
      const a = boxes[i];
      const x = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
      const y = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
      expect(Math.min(x, y)).toBeLessThanOrEqual(1e-6);
    }
  }
}

test("accelerates in both directions, faces intent and settles after release", () => {
  const start = createSandbox();
  const right = advance(start, 20, [drive(1)]);
  expect(right.bros[0].x).toBeGreaterThan(start.bros[0].x + 20);
  expect(right.bros[0].facing).toBe(1);
  const left = advance(right, 36, [drive(-1)]);
  expect(left.bros[0].x).toBeLessThan(right.bros[0].x - 15);
  expect(left.bros[0].facing).toBe(-1);
  const stopped = advance(left, 20);
  expect(stopped.bros[0].vx).toBe(0);
  expect(stopped.bros[0].feet).toBe(322);
  expectClear(stopped);
  expect(start).toEqual(createSandbox());
});

test("jumps diagonally, lands on a raised platform and buffers an early jump", () => {
  const start = createSandbox();
  place(start, 0, 410, 448);
  place(start, 1, 75, 448);
  // Jump around the platform lip; start steering once feet clear its top.
  const apex = advance(start, 48, [drive(0, true)]);
  expect(apex.bros[0].feet).toBeLessThan(322);
  const landing = advance(apex, 42, [drive(-1)]);
  expect(landing.bros[0].feet).toBe(322);
  expect(landing.bros[0].grounded).toBe(true);
  expect(landing.bros[0].x).toBeLessThan(365);
  expectClear(landing);

  const diagonal = advance(createSandbox(), 16, [drive(1, true)]);
  expect(diagonal.bros[0].x).toBeGreaterThan(250);
  expect(diagonal.bros[0].feet).toBeLessThan(270);

  place(start, 0, 240, 311);
  Object.assign(start.bros[0], { grounded: false, vy: 190 });
  const buffered = advance(start, 12, [drive(0, true)]);
  expect(buffered.bros[0].vy).toBeLessThan(0);
  expect(buffered.bros[0].feet).toBeLessThan(322);
});

test("uses coyote time just after leaving a ledge", () => {
  const start = createSandbox();
  place(start, 2, 830, 264);
  const off = advance(start, 5, [neutralIntent, neutralIntent, drive(1)]);
  expect(off.bros[2].grounded).toBe(false);
  const jumped = advance(off, 1, [
    neutralIntent,
    neutralIntent,
    drive(1, true),
  ]);
  expect(jumped.bros[2].vy).toBe(-tuning.jumpSpeed);
});

test("falls through the map gap, becomes a ghost, and stops at walls and solid undersides", () => {
  const start = createSandbox(42);
  place(start, 1, 428, 448);
  let state = start;
  let fellBelowFloor = false;
  for (let tick = 0; tick < 140; tick++) {
    state = stepSandbox(state, [neutralIntent, drive(1)]);
    expectClear(state);
    fellBelowFloor ||= state.bros[1].feet > 490;
  }
  expect(fellBelowFloor).toBe(true);
  expect(state.bros[1].life).toBe("GHOST");

  place(start, 1, 60, 448);
  const wall = advance(start, 160, [neutralIntent, drive(-1)]);
  expect(wall.bros[1]).toMatchObject({
    x: tuning.width / 2,
    feet: 448,
    vx: 0,
    grounded: true,
  });
  place(start, 1, 300, 448);
  const underside = advance(start, 20, [neutralIntent, drive(0, true)]);
  expect(underside.bros[1].feet - tuning.height).toBeGreaterThanOrEqual(351);
  expect(underside.bros[1].vy).toBeGreaterThanOrEqual(0);
  expectClear(underside);
});

test("pushes a passive body but blocks opposing intent and a chain against a wall", () => {
  const start = createSandbox();
  place(start, 1, 820, 448);
  place(start, 3, 875, 448);
  const pushed = advance(start, 20, [neutralIntent, drive(1)]);
  expect(pushed.bros[3].x).toBeGreaterThan(885);
  expect(pushed.bros[3].x - pushed.bros[1].x).toBeCloseTo(tuning.width);
  const blocked = advance(pushed, 40, [
    neutralIntent,
    drive(1),
    neutralIntent,
    drive(-1),
  ]);
  expect(blocked.bros[3].x).toBeCloseTo(pushed.bros[3].x);
  expect(blocked.bros[1].x).toBeCloseTo(pushed.bros[1].x);
  const atWall = advance(blocked, 100, [neutralIntent, drive(1)]);
  expect(atWall.bros[3].x).toBeCloseTo(room.width - tuning.width / 2);
  expect(atWall.bros[3].x - atWall.bros[1].x).toBeCloseTo(tuning.width);
  expectClear(atWall);
});

test("lands on another head and carries a four-bro stack, then detaches a jumper", () => {
  const start = createSandbox();
  place(start, 0, 855, 448);
  place(start, 1, 855, 364);
  place(start, 2, 855, 290, 1);
  place(start, 3, 855, 216, 2);
  start.bros[1].grounded = false;

  const stacked = advance(start, 36);
  expect(stacked.bros.map((bro) => bro.support)).toEqual([null, 0, 1, 2]);
  for (let id = 1; id < 4; id++) {
    expect(stacked.bros[id - 1].feet - stacked.bros[id].feet).toBeCloseTo(
      tuning.height,
    );
  }
  const carried = advance(stacked, 24, [drive(1)]);
  expect(carried.bros[0].x).toBeGreaterThan(880);
  expect(carried.bros.map((bro) => bro.support)).toEqual([null, 0, 1, 2]);
  for (const bro of carried.bros) expect(bro.x).toBeCloseTo(carried.bros[0].x);
  expectClear(carried);

  const jumped = advance(carried, 1, [
    drive(1),
    neutralIntent,
    neutralIntent,
    drive(0, true),
  ]);
  expect(jumped.bros[3].support).toBeNull();
  expect(jumped.bros[3].x).toBeCloseTo(carried.bros[3].x);
  expect(jumped.bros[3].feet).toBeLessThan(carried.bros[3].feet);
  expectClear(jumped);
});

test("clears a rider sideways when its support walks away and respects configured speeds", () => {
  const start = createSandbox();
  place(start, 1, 850, 448);
  place(start, 3, 850, 374, 1);
  const moved = advance(start, 51, [
    neutralIntent,
    drive(1),
    neutralIntent,
    drive(-1),
  ]);
  expect(moved.bros[3].support).toBeNull();
  expectClear(moved);
  const slow = stepSandbox(createSandbox(), [drive(1)], {
    ...tuning,
    speed: 10,
  });
  expect(slow.bros[0].vx).toBe(10);
});

test("replays a seeded four-player stress trace without overlapping geometry", () => {
  let seed = 4321;
  function sample() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed;
  }
  const trace = Array.from({ length: 96 }, () =>
    Array.from({ length: 4 }, () =>
      drive(((sample() % 3) - 1) as Intent["move"], sample() % 7 < 3),
    ),
  );
  let checked = createSandbox(42);
  for (const row of trace) {
    checked = stepSandbox(checked, row);
    expectClear(checked);
    for (let i = 0; i < 18; i++) {
      checked = stepSandbox(
        checked,
        row.map(({ move }) => drive(move)),
      );
      expectClear(checked);
    }
  }
  expect(
    trace.reduce((state, row) => advance(state, 19, row), createSandbox(42)),
  ).toEqual(checked);
});

test("sweeps across thin obstacles even when a tick travels farther than their thickness", () => {
  const start = createSandbox();
  place(start, 0, 190, 240);
  Object.assign(start.bros[0], { vy: 20_000, grounded: false });
  const landed = stepSandbox(start, [], { ...tuning, maxFallSpeed: 20_000 });
  expect(landed.bros[0]).toMatchObject({ feet: 322, vy: 0, grounded: true });
  expectClear(landed);

  place(start, 0, 410, 340);
  Object.assign(start.bros[0], { vx: -40_000, vy: 0 });
  const blocked = stepSandbox(start, [drive(-1)], { ...tuning, speed: 40_000 });
  expect(blocked.bros[0].x).toBe(369 + tuning.width / 2);
  expect(blocked.bros[0].vx).toBe(0);
  expectClear(blocked);
});
