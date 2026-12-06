import { difficultyRules, intensity, type Difficulty } from "./difficulty";
import {
  claimInvasion,
  damageEnemies,
  enemyCatalog,
  freezeEnemies,
  stepEnemies,
  type EnemyState,
} from "./enemies";
import { invasionSocketsFor, type EnemyStatus } from "./invasion";
import { room } from "./room";
import {
  advanceChaos,
  arenaTerrain,
  cancelChaos,
  cancelEvent,
  chaosTuning,
  cloneChaos,
  createChaos,
  resolveChallenge,
  type ChaosState,
} from "./chaos";
import { mutableBlocks, overlaps, type BlockId, type Surface } from "./terrain";
import { powerCatalog } from "./power-catalog";
import {
  activatePowers,
  applyPowerMotion,
  clonePowers,
  createPowers,
  distributePowers,
  powerTuning,
  stepPeels,
  toTicks,
  type PowerState,
} from "./powers";
import {
  combatTuning,
  createFighter,
  resolvePunches,
  updatePunches,
  type Fighter,
  type EnemyStrike,
  type Hit,
} from "./combat";

export const sandboxTuning = {
  tickRate: 120,
  width: 54,
  height: 74,
  speed: 250,
  acceleration: 2700,
  deceleration: 3300,
  airAcceleration: 2100,
  gravity: 1300,
  jumpSpeed: 610,
  maxFallSpeed: 740,
  coyoteMs: 90,
  jumpBufferMs: 110,
};

export type MovementTuning = typeof sandboxTuning;
export type Move = -1 | 0 | 1;
export type Intent = {
  move: Move;
  jump: boolean;
  use?: boolean;
  powerNonce?: number;
  rise?: boolean;
  down?: boolean;
};
export type Bro = {
  x: number;
  feet: number;
  vx: number;
  vy: number;
  facing: -1 | 1;
  grounded: boolean;
  support: number | null;
  coyote: number;
  buffer: number;
  life: "ALIVE" | "GHOST";
  fighter: Fighter;
  knockX: number;
};
export type HazardAttribution = {
  event: "C03";
  serial: number;
  block: BlockId;
};
export type Lava = {
  x: number;
  y: number;
  width: number;
  hazard?: HazardAttribution;
};
export type Elimination = {
  id: number;
  cause: "gap" | "lava";
  hazard?: HazardAttribution;
  x: number;
  feet: number;
};
export type Sandbox = {
  tick: number;
  seed: number;
  bros: Bro[];
  lava: readonly Lava[];
  lobby?: boolean;
  mode: "cooperative" | "sparring";
  phase: "playing" | "defeat";
  hits: readonly Hit[];
  eliminations: readonly Elimination[];
  powers: PowerState;
  chaos: ChaosState;
  enemies?: EnemyState;
};

export const neutralIntent: Intent = { move: 0, jump: false };
export const roomLava = [{ x: 220, y: 448, width: 53 }] as const;

export function createSandbox(
  seed = 1,
  options: {
    lava?: readonly Lava[];
    mode?: Sandbox["mode"];
    maxEnergy?: number;
    powersEnabled?: boolean;
    chaosEnabled?: boolean;
  } = {},
): Sandbox {
  return {
    tick: 0,
    seed: seed >>> 0,
    lava: options.lava ?? roomLava,
    mode: options.mode ?? "cooperative",
    phase: "playing",
    hits: [],
    eliminations: [],
    chaos: createChaos(
      seed,
      room.cast.length,
      options.chaosEnabled
        ? toTicks(chaosTuning.interval, sandboxTuning.tickRate)
        : null,
    ),
    powers: createPowers(
      seed,
      room.cast.length,
      options.powersEnabled === false
        ? null
        : toTicks(powerTuning.intervalSeconds, sandboxTuning.tickRate),
    ),
    bros: room.cast.map(({ x, feet, facing }) => ({
      x,
      feet,
      facing,
      vx: 0,
      vy: 0,
      grounded: true,
      support: null,
      coyote: 0,
      buffer: 0,
      life: "ALIVE",
      knockX: 0,
      fighter: createFighter(0, options.maxEnergy ?? combatTuning.maxEnergy),
    })),
  };
}

type Rect = { left: number; right: number; top: number; bottom: number };

const epsilon = 1e-7;
const overlap = (a: number, b: number, c: number, d: number) =>
  Math.min(b, d) - Math.max(a, c) > epsilon;

function box(bro: Bro, tuning: MovementTuning): Rect {
  return {
    left: bro.x - tuning.width / 2,
    right: bro.x + tuning.width / 2,
    top: bro.feet - tuning.height,
    bottom: bro.feet,
  };
}

function approach(value: number, target: number, limit: number) {
  return value + Math.max(-limit, Math.min(limit, target - value));
}

function sideGap(body: Rect, obstacle: Rect, direction: -1 | 1) {
  if (!overlap(body.top, body.bottom, obstacle.top, obstacle.bottom))
    return Infinity;
  const distance =
    direction > 0 ? obstacle.left - body.right : body.left - obstacle.right;
  return distance >= -epsilon ? Math.max(0, distance) : Infinity;
}

function horizontal(
  bros: Bro[],
  tuning: MovementTuning,
  drives: readonly Intent[],
  jumps: readonly boolean[],
  terrain: readonly Rect[],
) {
  const origin = bros.map(({ x }) => x);
  const ids = bros.flatMap((bro, id) => (bro.life === "ALIVE" ? [id] : []));

  // Every edge in this sweep points forward along X, so a push chain cannot cycle.
  function clearance(id: number, direction: -1 | 1, amount: number): number {
    const body = box(bros[id], tuning);
    let allowed = Math.min(
      amount,
      direction > 0 ? room.width - body.right : body.left,
    );
    for (const surface of terrain)
      allowed = Math.min(allowed, sideGap(body, surface, direction));
    for (const other of ids) {
      if (other === id) continue;
      const gap = sideGap(body, box(bros[other], tuning), direction);
      if (gap >= allowed) continue;
      const roomAhead =
        drives[other].move === -direction
          ? 0
          : clearance(other, direction, allowed - gap);
      allowed = Math.min(allowed, gap + roomAhead);
    }
    return Math.max(0, allowed);
  }

  function push(id: number, direction: -1 | 1, amount: number) {
    const body = box(bros[id], tuning);
    for (const other of ids) {
      if (other === id) continue;
      const gap = sideGap(body, box(bros[other], tuning), direction);
      if (gap + epsilon < amount) push(other, direction, amount - gap);
    }
    bros[id].x += amount * direction;
  }

  function move(id: number, delta: number) {
    if (Math.abs(delta) <= epsilon) return;
    const dir = delta < 0 ? -1 : 1;
    const allowed = clearance(id, dir, Math.abs(delta));
    push(id, dir, allowed);
    return allowed + epsilon < Math.abs(delta);
  }

  for (const id of ids) {
    const bro = bros[id];
    const vx = bro.vx + bro.knockX;
    const remaining = origin[id] + vx / tuning.tickRate - bro.x;
    if (vx * remaining > 0 && move(id, remaining)) {
      bro.vx = 0;
      bro.knockX = 0;
    }
  }

  // Apply the supporting body's resolved motion from bottom to top. A rider
  // pinned against scenery slides off as overlap runs out.
  ids.sort((a, b) => bros[b].feet - bros[a].feet || a - b);
  for (const id of ids) {
    const support = bros[id].support;
    if (
      support !== null &&
      bros[support].life === "ALIVE" &&
      !jumps[id] &&
      !jumps[support]
    ) {
      move(id, bros[support].x - origin[support]);
    }
  }
}

function vertical(
  bros: Bro[],
  tuning: MovementTuning,
  terrain: readonly Rect[],
) {
  const ids = bros.flatMap((bro, id) => (bro.life === "ALIVE" ? [id] : []));
  // Descending bodies follow their floor/support downward. Ascending bodies
  // resolve top-first, so a released rider can clear the jumper's path.
  ids.sort((a, b) => {
    const upA = bros[a].vy < 0;
    const upB = bros[b].vy < 0;
    if (upA !== upB) return upA ? -1 : 1;
    return (
      (upA ? bros[a].feet - bros[b].feet : bros[b].feet - bros[a].feet) || a - b
    );
  });

  for (const id of ids) {
    const bro = bros[id];
    const body = box(bro, tuning);
    const delta = bro.vy / tuning.tickRate;
    let allowed = delta;
    let support: number | null = null;
    let blocked = false;

    function constrain(obstacle: Rect, other: number | null) {
      if (!overlap(body.left, body.right, obstacle.left, obstacle.right))
        return;
      if (delta >= 0) {
        const gap = obstacle.top - body.bottom;
        if (gap < -epsilon || gap > allowed) return;
        allowed = Math.max(0, gap);
        blocked = true;
        support = other;
      } else {
        const gap = obstacle.bottom - body.top;
        if (gap > epsilon || gap < allowed) return;
        allowed = Math.min(0, gap);
        blocked = true;
      }
    }

    for (const surface of terrain) constrain(surface, null);
    for (const other of ids) {
      if (other !== id) constrain(box(bros[other], tuning), other);
    }
    if (body.top + allowed < 0) {
      allowed = -body.top;
      blocked = true;
    }
    bro.feet += allowed;
    if (blocked) bro.vy = 0;
    bro.grounded = blocked && delta >= 0;
    bro.support = bro.grounded ? support : null;
  }
}

function eliminate(
  bros: Bro[],
  lava: readonly Lava[],
  tuning: MovementTuning,
): Elimination[] {
  const deaths: Elimination[] = [];
  for (const [id, bro] of bros.entries()) {
    if (bro.life === "GHOST") continue;
    const body = box(bro, tuning);
    const touchesLava = lava.find(
      (tile) =>
        body.bottom >= tile.y - epsilon &&
        body.top < tile.y + 8 &&
        overlap(body.left, body.right, tile.x, tile.x + tile.width),
    );
    if (body.top < room.height && !touchesLava) continue;
    deaths.push({
      id,
      cause: touchesLava ? "lava" : "gap",
      ...(touchesLava?.hazard ? { hazard: touchesLava.hazard } : {}),
      x: bro.x,
      feet: bro.feet,
    });
    bro.life = "GHOST";
    bro.feet = Math.min(bro.feet, room.height - 12);
    bro.vx = bro.vy = bro.knockX = bro.coyote = bro.buffer = 0;
    bro.grounded = false;
    bro.support = null;
    bro.fighter = createFighter(bro.fighter.team, 0);
  }

  for (const rider of bros) {
    if (rider.support !== null && bros[rider.support].life === "GHOST") {
      rider.support = null;
      rider.grounded = false;
      rider.coyote = 0;
      rider.buffer = 0;
    }
  }
  return deaths;
}

export function sweepBody(
  bro: Bro,
  tuning: MovementTuning,
  rules: typeof combatTuning,
  surfaces: readonly Surface[],
) {
  const terrain = surfaces.map(({ x, y, width, height }) => ({
    left: x,
    right: x + width,
    top: y,
    bottom: y + height,
  }));
  bro.knockX = approach(
    bro.knockX,
    0,
    rules.impulseDeceleration / tuning.tickRate,
  );
  bro.vy = Math.min(
    tuning.maxFallSpeed,
    bro.vy + tuning.gravity / tuning.tickRate,
  );
  horizontal([bro], tuning, [neutralIntent], [false], terrain);
  vertical([bro], tuning, terrain);
}

// Shared motion kernel. Prediction uses a copy and never advances combat or the room.
export function advanceMotion(
  bros: Bro[],
  intents: readonly Intent[],
  tick: number,
  surfaces: readonly Surface[],
  tuning: MovementTuning,
  rules: typeof combatTuning,
  jumpEdges: readonly boolean[],
  slippedUntil: readonly number[] = [],
  slipTraction = 1,
) {
  const beforeFeet = bros.map(({ feet }) => feet);
  const manualGrounded = bros.map(() => false);
  const terrain = surfaces.map(({ x, y, width, height }) => ({
    left: x,
    top: y,
    right: x + width,
    bottom: y + height,
  }));
  const drives = bros.map((bro, id) =>
    tick < Math.max(bro.fighter.movementLockedUntil, bro.fighter.frozenUntil)
      ? neutralIntent
      : (intents[id] ?? neutralIntent),
  );
  const jumps = bros.map((bro, id) => {
    const { move, jump, rise, down } = drives[id];
    if (bro.life === "GHOST") {
      const dy = Number(Boolean(down)) - Number(Boolean(rise || jump));
      const step =
        rules.ghostSpeed / tuning.tickRate / (move && dy ? Math.SQRT2 : 1);
      bro.x = Math.min(
        room.width - tuning.width / 2,
        Math.max(tuning.width / 2, bro.x + move * step),
      );
      bro.feet = Math.min(
        room.height,
        Math.max(tuning.height, bro.feet + dy * step),
      );
      if (move) bro.facing = move;
      return false;
    }
    bro.knockX = approach(
      bro.knockX,
      0,
      rules.impulseDeceleration / tuning.tickRate,
    );
    const supported =
      bro.grounded && (bro.support === null || bros[bro.support].grounded);
    bro.coyote = supported
      ? Math.ceil((tuning.coyoteMs * tuning.tickRate) / 1000)
      : Math.max(0, bro.coyote - 1);
    if (jump && jumpEdges[id])
      bro.buffer =
        Math.ceil((tuning.jumpBufferMs * tuning.tickRate) / 1000) + 1;
    const launches = bro.buffer > 0 && (supported || bro.coyote > 0);
    bro.buffer = launches ? 0 : Math.max(0, bro.buffer - 1);
    manualGrounded[id] = launches && jump && jumpEdges[id] && supported;
    if (launches) bro.coyote = 0;
    if (move) bro.facing = move;
    const rate = !move
      ? tuning.deceleration
      : supported
        ? tuning.acceleration
        : tuning.airAcceleration;
    const traction = tick < slippedUntil[id] ? slipTraction : 1;
    bro.vx = approach(
      bro.vx,
      move * tuning.speed,
      (rate * traction) / tuning.tickRate,
    );
    bro.vy = launches
      ? -tuning.jumpSpeed
      : Math.min(
          tuning.maxFallSpeed,
          bro.vy + tuning.gravity / tuning.tickRate,
        );
    return launches;
  });

  horizontal(bros, tuning, drives, jumps, terrain);
  vertical(bros, tuning, terrain);
  return manualGrounded.map(
    (manual, id) => manual && bros[id].feet < beforeFeet[id] - epsilon,
  );
}

export function configureDifficulty(state: Sandbox, difficulty: Difficulty) {
  if (state.chaos.director) return;
  const rules = difficultyRules[difficulty];
  state.chaos.director = difficulty;
  if (state.chaos.nextAt !== null)
    state.chaos.nextAt = state.tick + rules.interval * sandboxTuning.tickRate;
  if (state.powers.nextAt !== null)
    state.powers.nextAt =
      state.tick + rules.powerInterval * sandboxTuning.tickRate;
}

export function stepSandbox(
  state: Sandbox,
  intents: readonly Intent[],
  tuning = sandboxTuning,
  rules = combatTuning,
  powerRules = powerTuning,
  chaosRules = chaosTuning,
  connected?: readonly (boolean | null)[],
  enemy?: EnemyStatus,
): Sandbox {
  if (state.phase === "defeat") {
    return state.hits.length || state.eliminations.length
      ? { ...state, hits: [], eliminations: [] }
      : state;
  }
  const difficulty =
    state.chaos.director && difficultyRules[state.chaos.director];
  if (difficulty) {
    chaosRules = {
      ...chaosRules,
      interval: difficulty.interval,
      warning: difficulty.warning,
    };
    powerRules = {
      ...powerRules,
      intervalSeconds: difficulty.powerInterval,
      windowSeconds: difficulty.powerExpiry,
    };
  }
  const tick = state.tick + 1;
  const bros = state.bros.map((bro) => ({
    ...bro,
    fighter: { ...bro.fighter },
  }));
  const chaos = cloneChaos(state.chaos);
  const enemies =
    !state.lobby && state.enemies
      ? ({
          ...state.enemies,
          active: state.enemies.active.map((entity) => ({
            ...entity,
            fighter: { ...entity.fighter },
          })),
          deaths: [...state.enemies.deaths],
        } satisfies EnemyState)
      : undefined;
  const beforeArena = arenaTerrain(chaos, state.lava, state.lobby);
  const targets = () =>
    enemies?.active.flatMap((entity) =>
      entity.life === "ALIVE"
        ? [
            {
              ...enemyCatalog[entity.kind],
              id: entity.id,
              x: entity.x,
              feet: entity.feet,
            },
          ]
        : [],
    );
  if (enemies)
    enemy = {
      liveCount: enemies.active.length,
      completedSerial:
        tick >= enemies.acknowledgementAt ? enemies.claimed : undefined,
      surfaces: beforeArena.surfaces,
      bodies: targets(),
    };
  const restored = advanceChaos(
    chaos,
    bros,
    state.mode,
    state.lava,
    tick,
    tuning,
    chaosRules,
    enemy,
    connected,
  );
  const arena = arenaTerrain(chaos, state.lava, state.lobby);
  const powers = clonePowers(state.powers);
  if (restored) {
    const block = mutableBlocks[restored];
    const radius = powerRules.peelRadius;
    powers.peels = powers.peels.filter(
      ({ x, y }) =>
        !overlaps(x - radius, x + radius, block.x, block.x + block.width) ||
        !overlaps(y - radius, y + radius, block.y, block.y + block.height),
    );
  }
  const jumpEdges = bros.map(
    (_, id) => Boolean(intents[id]?.jump) && !chaos.jumpHeld[id],
  );
  chaos.jumpHeld = bros.map((_, id) => Boolean(intents[id]?.jump));
  const punchIntents = intents.map((intent, id) =>
    powers.slots[id] || intent.powerNonce !== undefined
      ? { ...intent, use: false }
      : intent,
  );
  updatePunches(bros, punchIntents, tick, tuning.tickRate, rules);
  const accepted = advanceMotion(
    bros,
    intents,
    tick,
    arena.surfaces,
    tuning,
    rules,
    jumpEdges,
    powers.slippedUntil,
    powerRules.slipTraction,
  );
  const enemyStrikes: EnemyStrike[] = [];
  const hits = resolvePunches(
    bros,
    tick,
    tuning,
    rules,
    undefined,
    arena.surfaces,
    targets(),
    enemyStrikes,
  );
  if (enemies) damageEnemies(enemies, enemyStrikes, tick, tuning, rules);
  const eliminations = state.lobby ? [] : eliminate(bros, arena.lava, tuning);
  const phase =
    !state.lobby &&
    state.mode === "cooperative" &&
    bros.every(({ life }) => life === "GHOST")
      ? "defeat"
      : "playing";
  if (phase === "defeat") {
    const cleared = createPowers(powers.rng, bros.length, null);
    cancelChaos(chaos, tick, chaosRules);
    return {
      ...state,
      tick,
      bros,
      hits,
      eliminations,
      phase,
      powers: cleared,
      ...(enemies ? { enemies: { ...enemies, active: [] } } : {}),
      chaos,
    };
  }

  // A fatal contact on this tick cancels the slot before either kind of activation.
  activatePowers(powers, bros, intents, tick, tuning, powerRules, {
    ...arena,
    movement: tuning,
    enemyBodies: targets(),
  });
  const mega = powers.events.filter(
    ({ id }) => powerCatalog[id].effect === "strike",
  );
  if (mega.length) {
    const strikes: EnemyStrike[] = [];
    const megaRules = {
      ...rules,
      reach: powerRules.megaReach,
      strikeHalfHeight: powerRules.megaHalfHeight,
      horizontalImpulse: powerRules.megaHorizontal,
      verticalImpulse: powerRules.megaVertical,
    };
    const contacts = resolvePunches(
      bros,
      tick,
      tuning,
      megaRules,
      mega,
      arena.surfaces,
      targets(),
      strikes,
    );
    if (enemies) damageEnemies(enemies, strikes, tick, tuning, megaRules, true);
    hits.push(...contacts);
    for (const event of mega) {
      event.targets = contacts
        .filter(({ attacker }) => attacker === event.owner)
        .map(({ victim }) => victim);
    }
  }
  stepPeels(powers, bros, arena.lava, tick, tuning, powerRules, arena.surfaces);
  applyPowerMotion(powers, bros, rules, powerRules);
  distributePowers(
    powers,
    bros,
    tick,
    state.mode,
    tuning.tickRate,
    powerRules,
    undefined,
    { ...arena, movement: tuning, enemyBodies: targets() },
  );
  // Claim on a validated activation tick. Player movement may have occupied a socket
  // since the director's first check, so only revalidate already announced positions.
  if (
    enemies &&
    chaos.event?.id === "C04" &&
    chaos.event.phase === "ACTIVE" &&
    chaos.event.starts === tick
  ) {
    const event = chaos.event;
    const options = {
      liveCount: enemies.active.filter((entity) => entity.life === "ALIVE")
        .length,
      bodies: targets(),
      surfaces: arena.surfaces,
    };
    event.spawn = invasionSocketsFor(
      options,
      difficulty?.enemyCap ?? 0,
      intensity(tick, tuning.tickRate),
      bros,
      arena.lava,
      tuning,
      event.spawn ?? [],
    );
    if (event.spawn.length)
      claimInvasion(enemies, chaos, tick, tuning.tickRate);
    else cancelEvent(chaos, event, tick, chaosRules);
  }
  const displaced = enemies
    ? (freezeEnemies(enemies, powers.events, tick, tuning.tickRate, powerRules),
      stepEnemies(
        enemies,
        bros,
        chaos,
        tick,
        tuning,
        rules,
        arena.surfaces,
        arena.lava,
      ))
    : new Set<number>();
  resolveChallenge(
    chaos,
    bros,
    accepted,
    arena.lava,
    tick,
    tuning,
    rules,
    chaosRules,
    intents,
    connected,
    new Set([
      ...displaced,
      ...powers.events.flatMap((event) =>
        event.id === "P05" || event.id === "P08"
          ? [
              ...event.targets,
              ...(event.id === "P05" || event.fallback ? [event.owner] : []),
            ]
          : [],
      ),
    ]),
  );
  return {
    ...state,
    tick,
    bros,
    hits,
    eliminations,
    phase,
    powers,
    chaos,
    ...(enemies ? { enemies } : {}),
  };
}
