import {
  applyImpulse,
  createFighter,
  type CombatTuning,
  type EnemyStrike,
} from "./combat";
import {
  sweepBody,
  type Bro,
  type Lava,
  type MovementTuning,
} from "./movement";
import { invasionRequest } from "./invasion";
import { isBlackout, type ChaosState } from "./chaos";
import { room } from "./room";
import { overlaps, type Surface } from "./terrain";
import { toTicks, type PowerEvent, type PowerTuning } from "./powers";

export const enemyCatalog = {
  E01: {
    width: 36,
    height: 44,
    toughness: 2,
    patrol: 58,
    chase: 104,
    reach: 31,
    windup: 0.32,
    attack: 0.09,
    recovery: 0.75,
    dash: 0,
  },
  E02: {
    width: 50,
    height: 36,
    toughness: 2,
    patrol: 77,
    chase: 125,
    reach: 150,
    windup: 0.65,
    attack: 0.32,
    recovery: 1.1,
    dash: 360,
  },
} as const;

export const enemyRules = {
  alertRange: 240,
  spawnGrace: 0.3,
  hitRecovery: 0.23,
  causalSeconds: 3,
  horizontalImpact: 135,
  upwardImpact: 48,
  normalDamage: 1,
  megaDamage: 2,
};

export type EnemyType = keyof typeof enemyCatalog;
export type EnemyPhase =
  | "SPAWN_WARNING"
  | "PATROL"
  | "CHASE"
  | "TELEGRAPH"
  | "ATTACK"
  | "RECOVERY"
  | "ELIMINATED";
export type Enemy = Bro & {
  id: number;
  kind: EnemyType;
  toughness: number;
  state: EnemyPhase;
  until: number;
  cooldown: number;
  attackSpent: boolean;
  spawnSerial: number;
  lastHit?: { actor: number; tick: number };
};
export type PublicEnemy = Pick<
  Enemy,
  | "id"
  | "kind"
  | "x"
  | "feet"
  | "vx"
  | "vy"
  | "facing"
  | "toughness"
  | "state"
  | "until"
  | "spawnSerial"
> & {
  frozenUntil: number;
};
export function projectEnemy(enemy: Enemy): PublicEnemy {
  const {
    id,
    kind,
    x,
    feet,
    vx,
    vy,
    facing,
    toughness,
    state,
    until,
    spawnSerial,
  } = enemy;
  return {
    id,
    kind,
    x,
    feet,
    vx,
    vy,
    facing,
    toughness,
    state,
    until,
    spawnSerial,
    frozenUntil: enemy.fighter.frozenUntil,
  };
}

export type EnemyDeath = {
  id: number;
  kind: EnemyType;
  tick: number;
  cause: "punch" | "gap" | "lava";
  actor: number | null;
  spawnSerial: number;
  x: number;
  feet: number;
  hazard?: Lava["hazard"];
};
export type EnemyState = {
  active: Enemy[];
  nextId: number;
  claimed: number;
  acknowledgementAt: number;
  defeated: number;
  deaths: EnemyDeath[];
};

export function createEnemies(): EnemyState {
  return {
    active: [],
    nextId: 1,
    claimed: 0,
    acknowledgementAt: 0,
    defeated: 0,
    deaths: [],
  };
}

export function makeEnemy(
  id: number,
  kind: EnemyType,
  x: number,
  feet: number,
  until: number,
  spawnSerial: number,
): Enemy {
  return {
    id,
    kind,
    x,
    feet,
    until,
    spawnSerial,
    toughness: enemyCatalog[kind].toughness,
    state: "SPAWN_WARNING",
    cooldown: until,
    attackSpent: false,
    facing: 1,
    vx: 0,
    vy: 0,
    knockX: 0,
    grounded: true,
    life: "ALIVE",
    support: null,
    coyote: 0,
    buffer: 0,
    fighter: createFighter(-1, 0),
  };
}

export function claimInvasion(
  enemies: EnemyState,
  chaos: ChaosState,
  tick: number,
  rate: number,
) {
  const request = invasionRequest(chaos.event, tick);
  if (!request || enemies.claimed >= request.serial) return;
  enemies.claimed = request.serial;
  enemies.acknowledgementAt = tick + toTicks(enemyRules.spawnGrace, rate);
  for (const socket of request.sockets) {
    const id = enemies.nextId++;
    enemies.active.push(
      makeEnemy(
        id,
        id % 2 ? "E01" : "E02",
        socket.x,
        socket.feet,
        tick + toTicks(enemyRules.spawnGrace, rate),
        request.serial,
      ),
    );
  }
}

function touchesLava(
  x: number,
  feet: number,
  width: number,
  height: number,
  lava: readonly Lava[],
) {
  return lava.find(
    (tile) =>
      feet >= tile.y - 1e-7 &&
      feet - height < tile.y + 8 &&
      overlaps(x - width / 2, x + width / 2, tile.x, tile.x + tile.width),
  );
}

function knockdown(
  state: EnemyState,
  enemy: Enemy,
  tick: number,
  rate: number,
  cause: EnemyDeath["cause"],
  tile?: Lava,
) {
  if (enemy.state === "ELIMINATED") return;
  enemy.state = "ELIMINATED";
  enemy.life = "GHOST";
  enemy.toughness = 0;
  state.defeated++;
  const hit = enemy.lastHit;
  state.deaths.push({
    id: enemy.id,
    kind: enemy.kind,
    tick,
    cause,
    spawnSerial: enemy.spawnSerial,
    actor:
      hit && tick - hit.tick <= toTicks(enemyRules.causalSeconds, rate)
        ? hit.actor
        : null,
    x: enemy.x,
    feet: enemy.feet,
    ...(tile?.hazard ? { hazard: tile.hazard } : {}),
  });
  if (state.deaths.length > 12) state.deaths.shift();
}

export function damageEnemies(
  state: EnemyState,
  strikes: readonly EnemyStrike[],
  tick: number,
  movement: MovementTuning,
  combat: CombatTuning,
  mega = false,
) {
  for (const strike of strikes) {
    const enemy = state.active.find(({ id }) => id === strike.enemy);
    if (!enemy || enemy.state === "ELIMINATED") continue;
    enemy.lastHit = { actor: strike.actor, tick };
    enemy.toughness -= mega ? enemyRules.megaDamage : enemyRules.normalDamage;
    if (enemy.toughness <= 0) {
      knockdown(state, enemy, tick, movement.tickRate, "punch");
      continue;
    }
    enemy.state = "RECOVERY";
    enemy.until = tick + toTicks(enemyRules.hitRecovery, movement.tickRate);
    enemy.vx = 0;
    applyImpulse(
      enemy,
      strike.direction * combat.horizontalImpulse,
      combat.verticalImpulse,
      combat,
    );
  }
}

export function freezeEnemies(
  enemies: EnemyState,
  events: readonly PowerEvent[],
  tick: number,
  rate: number,
  rules: PowerTuning,
) {
  for (const event of events) {
    if (event.id !== "P06") continue;
    for (const enemy of enemies.active) {
      if (
        enemy.state === "ELIMINATED" ||
        tick < enemy.fighter.freezeImmuneUntil ||
        Math.hypot(
          event.x - enemy.x,
          event.y - (enemy.feet - enemyCatalog[enemy.kind].height / 2),
        ) > rules.freezeRadius
      )
        continue;
      enemy.fighter.frozenUntil = tick + toTicks(rules.freezeSeconds, rate);
      enemy.fighter.freezeImmuneUntil =
        enemy.fighter.frozenUntil + toTicks(rules.freezeImmunitySeconds, rate);
      enemy.state = "RECOVERY";
      enemy.until = enemy.fighter.frozenUntil;
      enemy.vx = 0;
    }
  }
}

export function stepEnemies(
  state: EnemyState,
  bros: Bro[],
  chaos: ChaosState,
  tick: number,
  movement: MovementTuning,
  combat: CombatTuning,
  surfaces: readonly Surface[],
  lava: readonly Lava[],
) {
  const displaced = new Set<number>();
  const quiet =
    isBlackout(chaos) ||
    ((chaos.event?.id === "C05" || chaos.event?.id === "C06") &&
      chaos.event.phase !== "RECOVERY");
  for (const enemy of state.active) {
    if (enemy.state === "ELIMINATED") continue;
    const config = enemyCatalog[enemy.kind];
    const rate = movement.tickRate;
    const safe = (x: number) =>
      x >= config.width / 2 &&
      x <= room.width - config.width / 2 &&
      surfaces.some(
        (surface) =>
          Math.abs(surface.y - enemy.feet) < 1e-7 &&
          x >= surface.x &&
          x <= surface.x + surface.width,
      ) &&
      !touchesLava(x, enemy.feet, config.width, config.height, lava);
    const reachable = (x: number) => {
      const direction = Math.sign(x - enemy.x);
      for (let at = enemy.x; Math.abs(x - at) > 8; at += direction * 8) {
        if (
          !safe(at) ||
          surfaces.some(
            (surface) =>
              at > surface.x &&
              at < surface.x + surface.width &&
              overlaps(
                enemy.feet - config.height,
                enemy.feet,
                surface.y,
                surface.y + surface.height,
              ),
          )
        )
          return false;
      }
      return safe(x);
    };
    const frozen = tick < enemy.fighter.frozenUntil;
    const recovering =
      enemy.state === "RECOVERY" || enemy.state === "SPAWN_WARNING";
    if (quiet && (enemy.state === "TELEGRAPH" || enemy.state === "ATTACK")) {
      enemy.state = "RECOVERY";
      enemy.until = tick + toTicks(config.recovery, rate);
    } else if (!frozen && tick >= enemy.until) {
      if (enemy.state === "TELEGRAPH") {
        enemy.state = "ATTACK";
        enemy.until = tick + toTicks(config.attack, rate);
        enemy.attackSpent = false;
      } else if (enemy.state === "ATTACK") {
        enemy.state = "RECOVERY";
        enemy.until = tick + toTicks(config.recovery, rate);
        enemy.cooldown = enemy.until;
      } else if (recovering) enemy.state = "PATROL";
    }
    enemy.vx = 0;
    if (
      !frozen &&
      (enemy.state === "PATROL" || enemy.state === "CHASE") &&
      enemy.grounded
    ) {
      const target = bros
        .filter(
          (bro) =>
            bro.life === "ALIVE" &&
            Math.abs(bro.feet - enemy.feet) < 16 &&
            Math.abs(bro.x - enemy.x) <= enemyRules.alertRange &&
            reachable(bro.x),
        )
        .sort((a, b) => Math.abs(a.x - enemy.x) - Math.abs(b.x - enemy.x))[0];
      enemy.state = target ? "CHASE" : "PATROL";
      if (target && target.x !== enemy.x)
        enemy.facing = target.x > enemy.x ? 1 : -1;
      if (
        target &&
        !quiet &&
        tick >= enemy.cooldown &&
        Math.abs(target.x - enemy.x) <=
          config.reach + (config.width + movement.width) / 2
      ) {
        enemy.state = "TELEGRAPH";
        enemy.until = tick + toTicks(config.windup, rate);
      } else {
        if (!safe(enemy.x + enemy.facing * (config.width / 2 + 3)))
          enemy.facing = enemy.facing === 1 ? -1 : 1;
        if (safe(enemy.x + enemy.facing * (config.width / 2 + 3)))
          enemy.vx = enemy.facing * (target ? config.chase : config.patrol);
      }
    }
    if (
      enemy.state === "ATTACK" &&
      !frozen &&
      safe(enemy.x + enemy.facing * (config.width / 2 + config.dash / rate))
    )
      enemy.vx = enemy.facing * config.dash;
    const from = enemy.x;
    const y = enemy.feet - config.height;
    sweepBody(
      enemy,
      { ...movement, width: config.width, height: config.height },
      combat,
      surfaces,
    );
    const tile = touchesLava(
      enemy.x,
      enemy.feet,
      config.width,
      config.height,
      lava,
    );
    if (tile || enemy.feet - config.height >= room.height) {
      knockdown(state, enemy, tick, rate, tile ? "lava" : "gap", tile);
      continue;
    }
    if (enemy.state !== "ATTACK" || frozen || enemy.attackSpent) continue;
    const edge =
      enemy.facing *
      (config.width / 2 + (enemy.kind === "E01" ? config.reach : 0));
    const left = Math.min(
      from - config.width / 2,
      enemy.x - config.width / 2,
      enemy.x + edge,
    );
    const right = Math.max(
      from + config.width / 2,
      enemy.x + config.width / 2,
      enemy.x + edge,
    );
    const target = bros.findIndex(
      (bro) =>
        bro.life === "ALIVE" &&
        overlaps(
          left,
          right,
          bro.x - movement.width / 2,
          bro.x + movement.width / 2,
        ) &&
        overlaps(y, enemy.feet, bro.feet - movement.height, bro.feet) &&
        !surfaces.some(
          (surface) =>
            overlaps(
              Math.min(enemy.x, bro.x),
              Math.max(enemy.x, bro.x),
              surface.x,
              surface.x + surface.width,
            ) && overlaps(y, enemy.feet, surface.y, surface.y + surface.height),
        ),
    );
    if (target >= 0) {
      const player = bros[target];
      if (enemy.kind === "E02" && (player.x - from) * enemy.facing > 0) {
        const contact =
          player.x - (enemy.facing * (movement.width + config.width)) / 2;
        enemy.x =
          enemy.facing > 0
            ? Math.max(from, Math.min(enemy.x, contact))
            : Math.min(from, Math.max(enemy.x, contact));
        enemy.vx = 0;
      }
      enemy.attackSpent = true;
      enemy.state = "RECOVERY";
      enemy.until = tick + toTicks(config.recovery, rate);
      enemy.cooldown = enemy.until;
      applyImpulse(
        bros[target],
        enemy.facing * enemyRules.horizontalImpact,
        enemyRules.upwardImpact,
        combat,
      );
      displaced.add(target);
    }
  }
  state.active = state.active.filter((enemy) => enemy.state !== "ELIMINATED");
  return displaced;
}
