import { expect, test } from "vitest";
import { combatTuning as rules } from "../src/domain/combat";
import {
  createSandbox,
  neutralIntent as neutral,
  sandboxTuning,
  stepSandbox,
  type Intent,
  type Sandbox,
} from "../src/domain/movement";
import { startDrill } from "../src/application/drills";

const punch: Intent = { ...neutral, use: true };

function advance(state: Sandbox, steps: number, first: Intent[] = []) {
  for (let i = 0; i < steps; i++) state = stepSandbox(state, i ? [] : first);
  return state;
}

test("five accepted misses empty energy, cooldown spam costs nothing, movement and jumping still work", () => {
  const start = startDrill("energy");
  let state = start;
  for (let i = 0; i < 5; i++) {
    state = stepSandbox(state, [punch]);
    expect(state.bros[0].fighter.energy).toBe(100 - 20 * (i + 1));
    expect(state.bros[0].fighter.swing?.activeAt).toBe(state.tick + 10);
    const accepted = state.tick;
    for (let j = 0; j < 47; j++) {
      state = stepSandbox(state, [punch]);
      expect(state.hits).toHaveLength(0);
      expect(state.bros[0].fighter.energy).toBe(100 - 20 * (i + 1));
    }
    expect(state.bros[0].fighter.cooldownUntil).toBe(accepted + 48);
  }
  const walked = stepSandbox(state, [{ ...punch, move: 1, jump: true }]);
  expect(walked.bros[0].x).toBeGreaterThan(state.bros[0].x);
  expect(walked.bros[0].feet).toBeLessThan(state.bros[0].feet);
  expect(walked.bros[0].fighter.energy).toBe(0);
  expect(walked.bros[0].fighter.swing).toBeNull();
  expect(start).toEqual(startDrill("energy"));
});

test("regen waits a full 800 ms, restores 25/s, and energy cost plus minimum exhaustion gate Use", () => {
  let state = startDrill("energy");
  state.bros[0].fighter.energy = 20;
  const spent = stepSandbox(state, [punch]);
  expect(spent.bros[0].fighter.exhaustedUntil).toBe(spent.tick + 120);
  state = advance(spent, 96);
  expect(state.bros[0].fighter.energy).toBe(0);
  state = advance(state, 120);
  expect(state.bros[0].fighter.energy).toBeCloseTo(25);
  expect(stepSandbox(state, [punch]).bros[0].fighter.energy).toBeCloseTo(5);

  // Higher regen in this probe isolates the minimum lock from insufficient energy.
  let fast = spent;
  for (let i = 0; i < 119; i++) {
    fast = stepSandbox(fast, [], sandboxTuning, {
      ...rules,
      regenPerSecond: 150,
    });
  }
  expect(fast.bros[0].fighter.energy).toBeGreaterThan(20);
  expect(stepSandbox(fast, [punch]).bros[0].fighter.swing).not.toBeNull();
  const blocked = stepSandbox({ ...fast, tick: fast.tick - 1 }, [punch]);
  expect(blocked.bros[0].fighter.swing).toBeNull();
  expect(blocked.bros[0].fighter.energy).toBeGreaterThanOrEqual(
    fast.bros[0].fighter.energy,
  );
  expect(advance(state, 800).bros[0].fighter.energy).toBe(100);
});

test("a friendly connection occurs once, knocks back, and locks the correct actions", () => {
  const start = startDrill("friendly");
  const accepted = stepSandbox(start, [punch]);
  const windup = advance(accepted, 9);
  expect(windup.hits).toHaveLength(0);
  const hit = stepSandbox(windup, []);
  expect(hit.hits.map(({ attacker, victim }) => [attacker, victim])).toEqual([
    [0, 1],
  ]);
  const [attacker, victim] = hit.bros;
  expect(attacker.fighter.useLockedUntil).toBe(hit.tick + 180);
  expect(victim.fighter.movementLockedUntil).toBe(hit.tick + 96);
  expect(victim.fighter.immuneUntil).toBe(hit.tick + 216);
  expect(victim.life).toBe("ALIVE");
  expect(victim.knockX).toBe(260);
  expect(victim.vy).toBe(-100);

  const followup = stepSandbox(hit, [
    { ...punch, move: -1, jump: true },
    { ...punch, move: -1, jump: true },
  ]);
  expect(followup.hits).toHaveLength(0);
  expect(followup.bros[0].feet).toBeLessThan(attacker.feet);
  expect(followup.bros[0].fighter.energy).toBe(80);
  expect(followup.bros[1].fighter.energy).toBe(80);
  expect(followup.bros[1].fighter.swing).not.toBeNull();
  expect(followup.bros[1].x).toBeGreaterThan(victim.x);
  expect(followup.bros[1].vy).toBeGreaterThan(-100);
  expect(followup.bros[1].buffer).toBe(0);
});

test("immunity spans stun and recovery, reducing impulse without extending movement stun", () => {
  let state = advance(startDrill("friendly"), 11, [punch]);
  const victim = state.bros[1];
  const until = victim.fighter.movementLockedUntil;
  state = advance(state, 112);
  Object.assign(state.bros[1], { x: 885, feet: 448, vx: 0, vy: 0, knockX: 0 });
  Object.assign(state.bros[0], { x: 605, feet: 448 });
  Object.assign(state.bros[3], { x: 812, feet: 448, facing: 1 });
  state = advance(state, 11, [neutral, neutral, neutral, punch]);
  expect(state.hits.map(({ attacker, victim }) => [attacker, victim])).toEqual([
    [3, 1],
  ]);
  expect(state.bros[1].fighter.movementLockedUntil).toBe(until);
  expect(state.bros[1].fighter.immuneUntil).toBe(victim.fighter.immuneUntil);
  expect(state.bros[1].knockX).toBeCloseTo(260 * 0.35);
  const recovered = stepSandbox(state, [neutral, { move: -1, jump: false }]);
  expect(recovered.bros[1].vx).toBeLessThan(0);
});

test("opponents trade deterministically with bounded impulses and no friendly locks", () => {
  const start = startDrill("opponent");
  const traded = advance(start, 11, [punch, punch]);
  expect(traded.hits.map(({ attacker, victim }) => [attacker, victim])).toEqual(
    [
      [0, 1],
      [1, 0],
    ],
  );
  expect(traded).toEqual(advance(start, 11, [punch, punch]));
  for (const bro of traded.bros.slice(0, 2)) {
    expect(bro.life).toBe("ALIVE");
    expect(bro.fighter.useLockedUntil).toBe(0);
    expect(bro.fighter.movementLockedUntil).toBe(0);
    expect(Math.abs(bro.knockX)).toBeLessThanOrEqual(
      rules.maxHorizontalImpulse,
    );
  }
  expect(traded.bros[0].knockX).toBeLessThan(0);
  expect(traded.bros[1].knockX).toBeGreaterThan(0);
});

test("knockback moves a stack through the existing solver without overlap", () => {
  const struck = advance(startDrill("stack"), 11, [punch]);
  expect(struck.hits.map(({ victim }) => victim)).toEqual([1]);
  let state = struck;
  for (let i = 0; i < 120; i++) {
    state = stepSandbox(state, []);
    const [base, rider] = [state.bros[1], state.bros[2]];
    expect(
      Math.abs(base.x - rider.x) >= sandboxTuning.width - 1e-6 ||
        Math.abs(base.feet - rider.feet) >= sandboxTuning.height - 1e-6,
    ).toBe(true);
  }
});

test("a punch can send a living player into the gap, eliminating them once", () => {
  const state = createSandbox(1, { lava: [] });
  Object.assign(state.bros[0], { x: 380, feet: 448 });
  Object.assign(state.bros[1], { x: 445, feet: 448 });
  let current = stepSandbox(state, [punch]);
  const deaths = [];
  for (let i = 0; i < 180; i++) {
    current = stepSandbox(current, []);
    deaths.push(...current.eliminations);
  }
  expect(deaths.map(({ id, cause }) => [id, cause])).toEqual([[1, "gap"]]);
  expect(current.bros[1].life).toBe("GHOST");
});

test("fatal lava releases a rider immediately and ghosts can cross terrain and actors without punching", () => {
  const initial = createSandbox(1, { lava: [{ x: 831, y: 448, width: 70 }] });
  Object.assign(initial.bros[0], { x: 860, feet: 448 });
  Object.assign(initial.bros[1], { x: 860, feet: 374, support: 0 });
  const dead = stepSandbox(initial, []);
  expect(dead.eliminations).toMatchObject([{ id: 0, cause: "lava" }]);
  expect(dead.bros[1]).toMatchObject({ support: null, grounded: false });
  expect(dead.bros[0]).toMatchObject({
    life: "GHOST",
    knockX: 0,
    fighter: { energy: 0, swing: null },
  });
  const up = stepSandbox(dead, [{ ...punch, rise: true }]);
  expect(up.eliminations).toEqual([]);
  expect(up.bros[0].feet).toBeLessThan(dead.bros[0].feet);
  expect(up.bros[0].fighter.swing).toBeNull();
  let ghost = up;
  for (let i = 0; i < 240; i++)
    ghost = stepSandbox(ghost, [{ ...neutral, rise: true }]);
  expect(ghost.bros[0].feet).toBe(sandboxTuning.height);
  for (let i = 0; i < 300; i++)
    ghost = stepSandbox(ghost, [{ ...neutral, down: true }]);
  expect(ghost.bros[0].feet).toBe(540);
  expect(ghost.bros[0].life).toBe("GHOST");
});

test("simultaneous fatal contacts produce immediate terminal defeat and reset restores everything", () => {
  const initial = startDrill("wipe");
  let state = initial;
  while (!state.eliminations.length && state.tick < 120)
    state = stepSandbox(state, []);
  expect(state.eliminations.map(({ id }) => id)).toEqual([0, 1, 2, 3]);
  expect(state.phase).toBe("defeat");
  const terminal = stepSandbox(state, [punch]);
  expect(terminal).toMatchObject({
    tick: state.tick,
    phase: "defeat",
    hits: [],
    eliminations: [],
  });
  expect(terminal.bros).toBe(state.bros);
  expect(stepSandbox(terminal, [punch])).toBe(terminal);
  expect(startDrill("wipe")).toEqual(initial);
  const reset = startDrill("free");
  expect(
    reset.bros.every(
      (bro) => bro.life === "ALIVE" && bro.fighter.energy === 100,
    ),
  ).toBe(true);
  expect(reset).toMatchObject({
    tick: 0,
    phase: "playing",
    hits: [],
    eliminations: [],
  });
});

test("an active swing emits one contact per target even if they stay in range", () => {
  let state = stepSandbox(startDrill("friendly"), [punch]);
  let hits = 0;
  for (let elapsed = 0; elapsed < 35; elapsed++) {
    state = stepSandbox(state, [], sandboxTuning, {
      ...rules,
      horizontalImpulse: 0,
      verticalImpulse: 0,
      recoil: 0,
    });
    hits += state.hits.filter(
      ({ attacker, victim }) => attacker === 0 && victim === 1,
    ).length;
  }
  expect(hits).toBe(1);
});
