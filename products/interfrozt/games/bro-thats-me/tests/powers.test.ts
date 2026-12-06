import { expect, test } from "vitest";
import { startDrill } from "../src/application/drills";
import { readHud } from "../src/application/hud";
import { combatTuning } from "../src/domain/combat";
import {
  createSandbox,
  neutralIntent,
  sandboxTuning,
  stepSandbox,
  type Intent,
  type Sandbox,
} from "../src/domain/movement";
import {
  powerCatalog,
  powerIds,
  type PowerId,
} from "../src/domain/power-catalog";
import {
  distributePowers,
  issuePower,
  powerTuning,
  projectPower,
  resolvePolicy,
} from "../src/domain/powers";

function step(state: Sandbox, intents: Intent[] = [], rules = powerTuning) {
  return stepSandbox(state, intents, sandboxTuning, combatTuning, rules);
}

function advance(state: Sandbox, ticks: number) {
  for (let i = 0; i < ticks; i++) state = step(state);
  return state;
}

function use(
  state: Sandbox,
  owner = 0,
  nonce = state.powers.slots[owner]?.nonce,
) {
  return state.bros.map((_, id) =>
    id === owner
      ? { ...neutralIntent, use: true, powerNonce: nonce }
      : neutralIntent,
  );
}

function equipped(id: PowerId, ticks = 12) {
  const state = createSandbox(891, { lava: [], powersEnabled: false });
  issuePower(state.powers, 0, id, 0, ticks);
  return state;
}

test.each([2, 3, 4])(
  "issues %i distinct living-owner slots on the same tick with no repeats if feasible",
  (count) => {
    let state = startDrill("power-batch");
    for (let i = count; i < 4; i++) state.bros[i].life = "GHOST";
    state = step(state);
    const first = state.powers.slots.slice(0, count);
    expect(new Set(first.map((slot) => slot?.id)).size).toBe(count);
    expect(
      first.every((slot) => slot?.issued === 1 && slot.expires === 1681),
    ).toBe(true);
    expect(state.powers.slots.slice(count)).toEqual(
      Array(4 - count).fill(null),
    );
    expect(state.powers.nextAt).toBe(2401);
    state.powers.slots.fill(null);
    state.powers.nextAt = state.tick + 1;
    const second = step(state).powers.slots;
    expect(new Set(second.slice(0, count).map((slot) => slot?.id)).size).toBe(
      count,
    );
    expect(
      second.slice(0, count).every((slot, id) => slot?.id !== first[id]?.id),
    ).toBe(true);
  },
);

test("validates four unique semantic keys, mode restrictions and defers an insufficient pool atomically", () => {
  expect(powerIds).toEqual([
    "P01",
    "P02",
    "P03",
    "P04",
    "P05",
    "P06",
    "P07",
    "P08",
  ]);
  expect(
    new Set(Object.values(powerCatalog).map(({ semanticKey }) => semanticKey))
      .size,
  ).toBe(8);
  const state = createSandbox(1, { mode: "sparring", lava: [] });
  state.powers.nextAt = 1;
  const deferred = step(state);
  expect(new Set(deferred.powers.slots.map((slot) => slot?.id)).size).toBe(4);
  expect(deferred.powers.slots.every((slot) => slot && slot.id !== "P02")).toBe(
    true,
  );
  expect(deferred.powers.deferred).toBe(false);
  expect(deferred.powers.nextAt).toBe(2401);
  state.mode = "cooperative";
  distributePowers(
    state.powers,
    state.bros,
    1,
    "cooperative",
    120,
    powerTuning,
    ["P01", "P01"],
  );
  expect(state.powers.slots).toEqual([null, null, null, null]);
  expect(state.powers.deferred).toBe(true);
});

test("a due batch waits for outstanding slots and resolves them before assigning new nonces", () => {
  const state = equipped("P03", 2);
  state.powers.nextAt = 1;
  const pending = step(state);
  expect(pending.powers.slots[0]).toEqual(state.powers.slots[0]);
  expect(pending.powers.slots.slice(1)).toEqual([null, null, null]);
  const next = step(pending);
  expect(next.powers.events).toMatchObject([{ mode: "forced", nonce: 1 }]);
  expect(
    next.powers.slots.every((slot) => slot?.issued === 2 && slot.nonce !== 1),
  ).toBe(true);
});

test("the default cycle is 20 seconds, with a 14-second window and warning at three seconds", () => {
  const state = createSandbox(303, { lava: [] });
  expect(readHud(state, 0).nextPower).toBe(20);
  const first = advance(state, 2400);
  expect(readHud(first, 0).ownPower).toMatchObject({
    seconds: 14,
    urgent: false,
  });
  expect(readHud(first, 0).nextPower).toBe(20);
  const expiring = advance(first, 1320);
  expect(readHud(expiring, 0).ownPower).toMatchObject({
    seconds: 3,
    urgent: true,
  });
  const expired = advance(expiring, 360);
  expect(expired.powers.events).toHaveLength(4);
  expect(readHud(expired, 0)).toMatchObject({ ownPower: null, nextPower: 6 });
});

test("manual use is free, releases the slot, rejects replay and restores Punch on a fresh edge", () => {
  const setup = equipped("P01");
  const stale = use(setup);
  const fired = step(setup, stale);
  expect(fired.powers.events).toMatchObject([
    { id: "P01", mode: "manual", nonce: 1 },
  ]);
  expect(fired.bros[0].fighter.energy).toBe(100);
  expect(fired.powers.slots[0]).toBeNull();
  const rejected = step(fired, stale);
  expect(rejected.powers.events).toEqual([]);
  expect(rejected.bros[0].fighter.energy).toBe(100);
  const punched = step(rejected, [{ ...neutralIntent, use: true }]);
  expect(punched.bros[0].fighter.energy).toBe(80);
  expect(punched.bros[0].fighter.swing).not.toBeNull();
});

test.each(["zero", "exhausted", "use locked", "cooling down"])(
  "only forced activation bypasses %s and fires on an unselected owner exactly once",
  (lock) => {
    const state = equipped("P03", 2);
    const fighter = state.bros[0].fighter;
    if (lock === "zero") {
      fighter.energy = 0;
      fighter.regenAfter = 20;
    } else if (lock === "exhausted") fighter.exhaustedUntil = 20;
    else if (lock === "use locked") fighter.useLockedUntil = 20;
    else fighter.cooldownUntil = 20;
    fighter.movementLockedUntil = 20;
    const attempted = step(state, use(state));
    expect(attempted.powers.slots[0]).toEqual(state.powers.slots[0]);
    expect(attempted.powers.events).toEqual([]);
    const forced = step(attempted);
    expect(forced.powers.events).toMatchObject([
      { id: "P03", mode: "forced", owner: 0 },
    ]);
    expect(forced.bros[0].knockX).toBe(powerTuning.rocketHorizontal);
    expect(step(forced).powers.events).toEqual([]);
  },
);

test("valid manual activation wins on expiry but an old nonce cannot label forced use as manual", () => {
  const setup = equipped("P03", 1);
  expect(step(setup, use(setup)).powers.events).toMatchObject([
    { mode: "manual" },
  ]);
  expect(step(setup, use(setup, 0, 999)).powers.events).toMatchObject([
    { mode: "forced" },
  ]);
  const invalidPending = equipped("P03", 2);
  expect(
    step(invalidPending, use(invalidPending, 0, 999)).powers.slots[0],
  ).toEqual(invalidPending.powers.slots[0]);
});

test("Mega Punch reaches beyond Punch, applies double stun and permits empty-space waste", () => {
  const setup = startDrill("mega");
  const hit = step(setup, use(setup));
  expect(hit.powers.events).toMatchObject([{ id: "P01", targets: [1] }]);
  expect(hit.bros[1].knockX).toBe(powerTuning.megaHorizontal);
  expect(hit.bros[0].fighter.useLockedUntil).toBe(181);
  expect(hit.bros[1].fighter.movementLockedUntil).toBe(97);
  expect(hit.bros[1].life).toBe("ALIVE");
  expect(step(hit).hits).toEqual([]);
  const waste = startDrill("mega-miss");
  const missed = step(waste, use(waste));
  expect(missed.powers.events).toMatchObject([{ id: "P01", targets: [] }]);
  expect(missed.powers.slots[0]).toBeNull();
  expect(missed.hits).toEqual([]);
});

test("Group Hug pulls every separated friend, ignores opponents and ghosts, and hops if alone", () => {
  const setup = startDrill("hug");
  const pulled = step(setup, use(setup));
  expect(pulled.powers.events).toMatchObject([
    { targets: [1, 2, 3], fallback: false },
  ]);
  for (const bro of pulled.bros.slice(1)) expect(bro.knockX).toBeLessThan(0);
  expect(pulled.bros.map(({ x }) => x)).toEqual(setup.bros.map(({ x }) => x));
  const mixed = startDrill("hug");
  mixed.bros[1].fighter.team = 3;
  mixed.bros[3].life = "GHOST";
  expect(step(mixed, use(mixed)).powers.events).toMatchObject([
    { targets: [2] },
  ]);
  const alone = startDrill("hug-alone");
  const hopped = step(alone, use(alone));
  expect(hopped.powers.events).toMatchObject([{ fallback: true, targets: [] }]);
  expect(hopped.bros[0].vy).toBe(-powerTuning.fallbackHop);
});

test("Rocket uses facing, shares collision caps, and can launch the owner into the gap", () => {
  const setup = startDrill("rocket");
  const launched = step(setup, use(setup));
  expect(launched.powers.events).toMatchObject([{ id: "P03", direction: 1 }]);
  expect(launched.bros[0].knockX).toBe(380);
  const capped = step(setup, use(setup), {
    ...powerTuning,
    rocketHorizontal: 900,
    rocketVertical: 900,
  });
  expect(capped.bros[0].knockX).toBe(combatTuning.maxHorizontalImpulse);
  expect(capped.bros[0].vy).toBe(-combatTuning.maxVerticalImpulse);
  const risky = startDrill("rocket-gap");
  const landed = advance(step(risky, use(risky)), 180);
  expect(landed.bros[0].life).toBe("GHOST");
  const safe = advance(launched, 180);
  expect(safe.bros[0].life).toBe("ALIVE");
});

test("Banana contacts a living target once, ignores temporary slip immunity and clears into a gap", () => {
  const contact = startDrill("banana");
  let thrown = step(contact, use(contact));
  expect(thrown.powers.peels).toHaveLength(1);
  let slipCount = 0;
  for (let i = 0; i < 95; i++) {
    thrown = step(thrown);
    slipCount += thrown.powers.slips.filter(
      ({ victim }) => victim === 1,
    ).length;
  }
  expect(slipCount).toBe(1);
  expect(thrown.powers.slipImmuneUntil[1]).toBeGreaterThan(thrown.tick);
  expect(thrown.powers.peels).toHaveLength(0);
  const gap = startDrill("banana-gap");
  let wasted = step(gap, use(gap));
  expect(wasted.powers.peels).toHaveLength(1);
  let passedFloor = false;
  for (let i = 0; i < 160; i++) {
    wasted = step(wasted);
    passedFloor ||= wasted.powers.peels.some(({ y }) => y > 480);
    expect(wasted.powers.slips).toEqual([]);
  }
  expect(passedFloor).toBe(true);
  expect(wasted.powers.peels).toHaveLength(0);
});

test("limits active peel objects, expires them and resets transient effects", () => {
  let state = startDrill("power-reset");
  for (let i = 0; i < 6; i++) {
    if (!state.powers.slots[0])
      issuePower(state.powers, 0, "P04", state.tick, 100);
    state = step(state, use(state));
  }
  expect(state.powers.peels.map(({ id }) => id)).toEqual([3, 4, 5, 6]);
  expect(advance(state, 720).powers.peels).toEqual([]);
  expect(startDrill("power-reset").powers).toMatchObject({
    peels: [],
    events: [],
    slips: [],
    slippedUntil: [0, 0, 0, 0],
    nextNonce: 2,
  });
});

test("validates TARGET manual choice and deterministic forced fallback without a playable extra power", () => {
  expect(resolvePolicy("TARGET", false, [4, 2], 7)).toBeNull();
  expect(resolvePolicy("TARGET", false, [4, 2], 2)).toEqual({
    targets: [2],
    fallback: false,
  });
  expect(resolvePolicy("TARGET", true, [4, 2])).toEqual({
    targets: [4],
    fallback: false,
  });
  expect(resolvePolicy("TARGET", true, [])).toEqual({
    targets: [],
    fallback: true,
  });
});

test("death cancels before expiry, terminal defeat clears every slot and active effect", () => {
  const death = startDrill("power-death");
  const dead = step(death);
  expect(dead.bros[0].life).toBe("GHOST");
  expect(dead.powers.slots[0]).toBeNull();
  expect(advance(dead, 12).powers.events).toEqual([]);
  const wipe = startDrill("power-wipe");
  const terminal = advance(wipe, 300);
  expect(terminal.phase).toBe("defeat");
  expect(terminal.powers).toMatchObject({
    slots: [null, null, null, null],
    peels: [],
    events: [],
    nextAt: null,
  });
  expect(step(terminal, use(wipe))).toBe(terminal);
});

test("projects only the selected slot and reproducibly replays an expanded-catalog batch", () => {
  function replay(seed: number) {
    const initial = createSandbox(seed, { lava: [] });
    initial.powers.nextAt = 1;
    let state = step(initial);
    for (let i = 0; i < 4; i++) {
      const projection = projectPower(state, i);
      expect(Object.keys(projection).sort()).toEqual([
        "deferred",
        "nextAt",
        "own",
      ]);
      expect(projection.own).toEqual(state.powers.slots[i]);
      expect(projection.own).not.toBe(state.powers.slots[i]);
      expect(readHud(state, i).ownPower?.id).toBe(state.powers.slots[i]?.id);
    }
    const assigned = state.powers.slots.map((slot) => slot?.id);
    const intents = state.powers.slots.map((slot) => ({
      ...neutralIntent,
      use: true,
      powerNonce: slot?.nonce,
    }));
    state = step(state, intents);
    expect(new Set(state.powers.events.map(({ id }) => id))).toEqual(
      new Set(assigned),
    );
    return advance(state, 120);
  }
  expect(replay(98234)).toEqual(replay(98234));
});

test("a second peel cannot extend a living player's active slip immunity", () => {
  const state = createSandbox(12, { lava: [] });
  const { x, feet } = state.bros[1];
  state.powers.peels = [1, 2].map((id) => ({
    id,
    owner: 0,
    x,
    y: feet - powerTuning.peelRadius,
    vx: 0,
    vy: 0,
    direction: 1,
    landed: true,
    expires: 500,
    ownerGraceUntil: 0,
  }));
  const slipped = step(state);
  expect(slipped.powers.slips.map(({ victim }) => victim)).toEqual([1]);
  expect(slipped.powers.peels.map(({ id }) => id)).toEqual([2]);
  const immune = step(slipped);
  expect(immune.powers.slips).toEqual([]);
  expect(immune.powers.slippedUntil[1]).toBe(slipped.powers.slippedUntil[1]);
  expect(immune.powers.slipImmuneUntil[1]).toBe(
    slipped.powers.slipImmuneUntil[1],
  );
});

test("Wrong Place swaps positions atomically and preserves an invalid manual slot until fallback", () => {
  let state = equipped("P05", 3);
  Object.assign(state.bros[0], { x: 330, feet: 448, grounded: true });
  Object.assign(state.bros[1], { x: 615, feet: 448, grounded: true });
  state.bros[2].life = state.bros[3].life = "GHOST";
  const swapped = step(state, use(state));
  expect(swapped.bros.slice(0, 2).map(({ x }) => x)).toEqual([615, 330]);
  expect(swapped.powers.events[0]).toMatchObject({
    mode: "manual",
    targets: [1],
  });
  state.chaos.abandoned = "west";
  Object.assign(state.bros[1], { x: 102, feet: 448, grounded: false });
  const rejected = step(state, use(state));
  expect(rejected.powers.slots[0]).toEqual(state.powers.slots[0]);
  state = advance(rejected, 2);
  expect(state.powers.events[0]).toMatchObject({
    mode: "forced",
    fallback: true,
  });
  expect(state.bros[0].vy).toBeLessThan(0);
});

test("Chill stops drives without stopping gravity or extending immunity", () => {
  let state = equipped("P06");
  Object.assign(state.bros[0], { x: 330, feet: 448, grounded: true });
  Object.assign(state.bros[1], { x: 405, feet: 448, grounded: true });
  state = step(state, use(state));
  expect(state.powers.events[0].targets).toContain(1);
  expect(state.bros[1].fighter.frozenUntil).toBe(91);
  issuePower(state.powers, 0, "P06", state.tick, 1);
  state = step(state, [neutralIntent, { move: 1, jump: true }]);
  expect(state.bros[1]).toMatchObject({ x: 405, feet: 448 });
  expect(state.bros[1].fighter.frozenUntil).toBe(91);
  state = advance(state, 89);
  state = step(state, [neutralIntent, { move: 1, jump: true }]);
  expect(state.bros[1].feet).toBeLessThan(448);
});

test("Not Today absorbs one Mega Punch and expires before a later attack", () => {
  let state = equipped("P07");
  Object.assign(state.bros[0], { x: 330, feet: 448, grounded: true });
  Object.assign(state.bros[1], {
    x: 405,
    feet: 448,
    grounded: true,
    facing: -1,
  });
  state = step(state, use(state));
  expect(state.bros[0].fighter.shieldUntil).toBe(601);
  issuePower(state.powers, 1, "P01", state.tick, 1);
  state = step(state);
  expect(state.hits).toContainEqual(
    expect.objectContaining({ victim: 0, blocked: true }),
  );
  expect(state.bros[0].fighter.shieldUntil).toBe(0);
  expect(state.bros[0].fighter.movementLockedUntil).toBe(0);
  expect(state.bros[1].fighter.useLockedUntil).toBe(0);
  issuePower(state.powers, 0, "P07", state.tick, 1);
  state = advance(state, 601);
  issuePower(state.powers, 1, "P01", state.tick, 1);
  state = step(state);
  expect(state.hits).toContainEqual(expect.objectContaining({ victim: 0 }));
  expect(
    state.hits.find(({ victim }) => victim === 0)?.blocked,
  ).toBeUndefined();
});

test("global launch affects grounded living Bros and never grants midair double jumps", () => {
  let state = equipped("P08");
  Object.assign(state.bros[0], { x: 330, feet: 448, grounded: true });
  Object.assign(state.bros[1], { x: 615, feet: 448, grounded: true });
  Object.assign(state.bros[2], { x: 750, feet: 80, grounded: false });
  state.bros[3].life = "GHOST";
  state = step(state, use(state));
  expect(state.powers.events[0].targets).toEqual([0, 1]);
  expect(state.bros[1].vy).toBe(-280);
  issuePower(state.powers, 0, "P08", state.tick, 1);
  state = step(state);
  expect(state.powers.events[0]).toMatchObject({ fallback: true, targets: [] });
  expect(state.bros[0].vy).toBeGreaterThan(-280);
});

test("Wrong Place cannot swap onto lava or a third living collider", () => {
  const state = equipped("P05");
  Object.assign(state.bros[0], { x: 330, feet: 448, grounded: true });
  Object.assign(state.bros[1], { x: 615, feet: 448, grounded: true });
  state.bros[2].life = state.bros[3].life = "GHOST";
  state.lava = [{ x: 590, y: 448, width: 50 }];
  expect(step(state, use(state)).powers.slots[0]).toEqual(
    state.powers.slots[0],
  );
  state.lava = [];
  state.bros[2].life = "ALIVE";
  Object.assign(state.bros[2], { x: 625, feet: 448, grounded: true });
  expect(step(state, use(state)).powers.slots[0]).toEqual(
    state.powers.slots[0],
  );
});

test("simultaneous Chill, Group Hug and Rocket still displace frozen bodies with capped impulses", () => {
  const state = equipped("P06", 1);
  for (const [id, x] of [585, 650, 716, 785].entries())
    Object.assign(state.bros[id], { x, feet: 448, grounded: true });
  issuePower(state.powers, 1, "P03", 0, 1);
  issuePower(state.powers, 2, "P02", 0, 1);
  const result = step(state);
  expect(result.powers.events.map(({ id }) => id)).toEqual([
    "P06",
    "P03",
    "P02",
  ]);
  expect(result.bros[1].fighter.frozenUntil).toBeGreaterThan(result.tick);
  expect(result.bros[1].vy).toBeLessThan(0);
  expect(Math.abs(result.bros[1].knockX)).toBeLessThanOrEqual(
    combatTuning.maxHorizontalImpulse,
  );
});

test("seeded short matches replay mixed power batches and retain unique living slots", () => {
  function replay(seed: number) {
    let state = createSandbox(seed, {
      lava: [],
      mode: seed % 2 ? "sparring" : "cooperative",
    });
    let rng = seed;
    state.powers.nextAt = 1;
    const rules = { ...powerTuning, intervalSeconds: 0.5, windowSeconds: 0.3 };
    for (let t = 0; t < 360; t++) {
      const inputs = state.bros.map((_, id): Intent => {
        rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
        return {
          move: (((rng >>> 20) % 3) - 1) as Intent["move"],
          jump: (rng >>> 24) % 7 === 0,
          use: (rng >>> 26) % 5 === 0,
          powerNonce: state.powers.slots[id]?.nonce,
        };
      });
      state = step(state, inputs, rules);
      const slots = state.powers.slots.flatMap((slot) =>
        slot ? [slot.id] : [],
      );
      expect(new Set(slots).size).toBe(slots.length);
      expect(
        state.bros.every(
          (bro, id) => bro.life !== "GHOST" || !state.powers.slots[id],
        ),
      ).toBe(true);
    }
    return state;
  }
  for (const seed of [7, 19, 64, 251])
    expect(replay(seed)).toEqual(replay(seed));
});
