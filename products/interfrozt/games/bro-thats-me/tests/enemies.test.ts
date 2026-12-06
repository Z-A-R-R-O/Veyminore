import { expect, test } from "vitest";
import {
  combatTuning,
  resolvePunches,
  type EnemyStrike,
} from "../src/domain/combat";
import { announceChaos, chaosTuning } from "../src/domain/chaos";
import { createEnemies, makeEnemy } from "../src/domain/enemies";
import { invasionSocketsFor } from "../src/domain/invasion";
import {
  configureDifficulty,
  createSandbox,
  sandboxTuning as motion,
  stepSandbox,
  type Sandbox,
  type Intent,
} from "../src/domain/movement";
import { room } from "../src/domain/room";
import { issuePower } from "../src/domain/powers";

function setup(kind: "E01" | "E02" = "E01") {
  const state = createSandbox(12, {
    powersEnabled: false,
    chaosEnabled: false,
    lava: [],
  });
  state.enemies = {
    ...createEnemies(),
    active: [makeEnemy(1, kind, 680, 448, 0, 10)],
    nextId: 2,
  };
  for (const bro of state.bros.slice(1)) bro.life = "GHOST";
  Object.assign(state.bros[0], { x: 615, feet: 448, facing: 1 });
  return state;
}

function run(state: Sandbox, ticks: number, first?: Intent[]) {
  for (let i = 0; i < ticks; i++)
    state = stepSandbox(state, i ? [] : (first ?? []));
  return state;
}

test("Smol chases the first equally near living seat, ignores ghosts and patrols", () => {
  const state = setup();
  Object.assign(state.bros[0], { x: 580, feet: 448 });
  Object.assign(state.bros[1], { x: 780, feet: 448, life: "ALIVE" });
  Object.assign(state.bros[2], { x: 681, feet: 448 });
  const chase = run(state, 1).enemies!.active[0];
  expect(chase).toMatchObject({ state: "CHASE", facing: -1 });
  state.bros[0].x = 300;
  state.bros[1].life = "GHOST";
  expect(run(state, 1).enemies!.active[0].state).toBe("PATROL");
});

test("Zoomie telegraphs before its bounded dash, contacts once and recovers", () => {
  const setupState = setup("E02");
  setupState.bros[0].x = 560;
  let state = run(setupState, 1);
  expect(state.enemies!.active[0]).toMatchObject({
    state: "TELEGRAPH",
    until: 79,
    facing: -1,
  });
  state = run(state, 77);
  expect(state.enemies!.active[0].x).toBe(680);
  state = run(state, 1);
  expect(state.enemies!.active[0]).toMatchObject({ state: "ATTACK", vx: -360 });
  state = run(state, 27);
  expect(state.enemies!.active[0].state).toBe("RECOVERY");
  expect(state.bros[0].life).toBe("ALIVE");
  expect(state.bros[0].knockX).toBeLessThan(0);
  expect(state.enemies!.active[0].attackSpent).toBe(true);
});

test("two normal swings and simultaneous contacts have deterministic attribution", () => {
  const state = setup();
  Object.assign(state.bros[1], {
    x: 745,
    feet: 448,
    facing: -1,
    life: "ALIVE",
  });
  const punch = { move: 0, jump: false, use: true } as const;
  const first = run(state, 16, [punch]);
  expect(first.enemies!.active[0].toughness).toBe(1);
  expect(first.enemies!.defeated).toBe(0);
  expect(first.bros[0].fighter.useLockedUntil).toBe(0);
  const two = run(state, 11, [punch, punch]);
  expect(two.enemies!.active).toEqual([]);
  expect(two.enemies!.deaths).toMatchObject([
    { id: 1, actor: 1, cause: "punch", spawnSerial: 10 },
  ]);
  expect(run(two, 180).enemies!.deaths).toEqual(two.enemies!.deaths);
  expect(run(state, 11, [punch, punch])).toEqual(two);
});

test("Mega Punch defeats E02 and Chill interrupts its telegraph with immunity", () => {
  const state = setup("E02");
  const telegraph = run(state, 1);
  issuePower(telegraph.powers, 0, "P06", 1, 2);
  const frozen = run(telegraph, 1, [
    { move: 0, jump: false, use: true, powerNonce: 1 },
  ]);
  expect(frozen.enemies!.active[0]).toMatchObject({
    state: "RECOVERY",
    until: 92,
  });
  expect(frozen.enemies!.active[0].fighter.freezeImmuneUntil).toBe(272);
  issuePower(frozen.powers, 0, "P01", 2, 1);
  const defeated = run(frozen, 1);
  expect(defeated.enemies!.deaths).toMatchObject([
    { actor: 0, cause: "punch" },
  ]);
});

test("hazards assign last eligible actor and expired attribution becomes environment", () => {
  const state = setup();
  state.tick = 420;
  state.lava = [{ x: 660, y: 448, width: 60 }];
  state.enemies!.active[0].lastHit = { actor: 0, tick: 200 };
  expect(run(state, 1).enemies!.deaths).toMatchObject([
    { actor: 0, cause: "lava" },
  ]);
  state.enemies!.active[0].lastHit = { actor: 0, tick: 20 };
  expect(run(state, 1).enemies!.deaths).toMatchObject([
    { actor: null, cause: "lava" },
  ]);
  state.lava = [];
  Object.assign(state.enemies!.active[0], { x: 480, feet: 590 });
  expect(run(state, 180).enemies!.deaths).toMatchObject([{ cause: "gap" }]);
});

test("invasion filters occupied sockets, respects budgets and claims once", () => {
  let state = setup();
  state.enemies = createEnemies();
  configureDifficulty(state, "chill");
  const { bros } = state;
  expect(
    invasionSocketsFor(
      { liveCount: 3, surfaces: room.surfaces },
      4,
      2,
      bros,
      [],
      motion,
    ),
  ).toHaveLength(1);
  expect(
    invasionSocketsFor(
      { liveCount: 4, surfaces: room.surfaces },
      4,
      2,
      bros,
      [],
      motion,
    ),
  ).toEqual([]);
  expect(
    announceChaos(
      state.chaos,
      "C04",
      bros,
      state.mode,
      [],
      0,
      motion,
      { ...chaosTuning, warning: 0.05 },
      undefined,
      { liveCount: 0 },
    ),
  ).toBe(true);
  const marked = state.chaos.event!.spawn!;
  Object.assign(bros[0], marked[0]);
  state = run(state, 6);
  expect(state.enemies?.active).toHaveLength(marked.length - 1);
  const spawned = state.enemies!.active.map(({ id }) => id);
  expect(state.chaos.event?.phase).toBe("ACTIVE");
  state = run(state, 42);
  expect(state.chaos.event?.phase).toBe("RECOVERY");
  expect(state.enemies!.active.map(({ id }) => id)).toEqual(spawned);
  expect(state.enemies!.claimed).toBe(1);
  state.bros[0].life = "GHOST";
  state = run(state, 1);
  expect(state.phase).toBe("defeat");
  expect(state.enemies!.active).toEqual([]);
});

test("blackout cancels a dash without striking a nearby player", () => {
  const state = setup("E02");
  expect(
    announceChaos(state.chaos, "C01", state.bros, state.mode, [], 0, motion, {
      ...chaosTuning,
      warning: 0.01,
    }),
  ).toBe(true);
  Object.assign(state.enemies!.active[0], {
    state: "TELEGRAPH",
    until: 2,
    facing: -1,
  });
  const after = run(state, 2);
  expect(after.enemies!.active[0].state).toBe("RECOVERY");
  expect(after.bros[0].knockX).toBe(0);
});

test("an open floor never restores through an enemy and leaves the tile open at the clearance deadline", () => {
  let state = setup();
  const config = { ...chaosTuning, warning: 0.02, gap: 0.05 };
  expect(
    announceChaos(
      state.chaos,
      "C02",
      state.bros,
      state.mode,
      [],
      0,
      motion,
      config,
      "west",
    ),
  ).toBe(true);
  const event = state.chaos.event!;
  state.tick = event.ends - 1;
  event.phase = "ACTIVE";
  Object.assign(state.enemies!.active[0], {
    x: 100,
    feet: 470,
    grounded: false,
  });
  state = stepSandbox(state, []);
  expect(state.chaos.event).toMatchObject({
    phase: "RECOVERY",
    restored: false,
  });
  state.tick = state.chaos.event!.ends - 1;
  Object.assign(state.enemies!.active[0], {
    x: 100,
    feet: 470,
    grounded: false,
  });
  state = stepSandbox(state, []);
  expect(state.chaos.abandoned).toBe("west");
});

test("squad challenge suppresses enemy attacks and enemy bodies cannot contribute to jump progress", () => {
  const state = setup("E02");
  Object.assign(state.bros[1], {
    x: 765,
    feet: 448,
    grounded: true,
    life: "ALIVE",
  });
  expect(
    announceChaos(state.chaos, "C05", state.bros, state.mode, [], 0, motion, {
      ...chaosTuning,
      warning: 0.01,
    }),
  ).toBe(true);
  Object.assign(state.enemies!.active[0], {
    state: "TELEGRAPH",
    until: 2,
    facing: -1,
  });
  const after = run(state, 2);
  expect(after.chaos.event?.participants).toEqual([0, 1]);
  expect(after.chaos.event?.jumps).toEqual([null, null, null, null]);
  expect(after.enemies!.active[0].state).toBe("RECOVERY");
  expect(after.bros[0].knockX).toBe(0);
});

test("wall and facing checks reject enemy punch contacts", () => {
  const state = setup();
  const [bro, ...others] = state.bros;
  bro.fighter.swing = { activeAt: 1, endsAt: 2, direction: 1, hitIds: [] };
  const enemy = { id: 1, x: 680, feet: 448, width: 36, height: 44 };
  const strikes: EnemyStrike[] = [];
  resolvePunches(
    [bro, ...others],
    1,
    motion,
    combatTuning,
    undefined,
    [{ x: 651, y: 365, width: 3, height: 85 }],
    [enemy],
    strikes,
  );
  expect(strikes).toEqual([]);
  bro.fighter.swing = { ...bro.fighter.swing!, direction: -1 };
  resolvePunches(
    [bro, ...others],
    1,
    motion,
    combatTuning,
    undefined,
    [],
    [enemy],
    strikes,
  );
  expect(strikes).toEqual([]);
});

test("an enemy softened by a punch remains bounded at a solid side or open ledge", () => {
  const state = setup("E02");
  const enemy = state.enemies!.active[0];
  Object.assign(enemy, {
    x: 551,
    feet: 448,
    facing: -1,
    state: "RECOVERY",
    until: 100,
    knockX: -375,
  });
  const result = run(state, 90);
  expect(result.enemies!.active).toEqual([]);
  expect(result.enemies!.deaths).toMatchObject([{ cause: "gap", actor: null }]);
});
