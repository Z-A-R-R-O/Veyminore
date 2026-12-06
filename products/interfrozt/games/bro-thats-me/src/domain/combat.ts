import type { Bro, Intent, MovementTuning } from "./movement";
import { room } from "./room";
import type { Surface } from "./terrain";

export const combatTuning = {
  maxEnergy: 100,
  punchCost: 20,
  cooldownMs: 400,
  windupMs: 80,
  activeMs: 100,
  regenDelayMs: 800,
  regenPerSecond: 25,
  exhaustionMs: 1000,
  friendlyUseLockMs: 1500,
  movementLockMs: 800,
  immunityMs: 1000,
  reach: 32,
  strikeHalfHeight: 17,
  horizontalImpulse: 260,
  verticalImpulse: 100,
  recoil: 35,
  recoveringImpulseScale: 0.35,
  maxHorizontalImpulse: 385,
  maxVerticalImpulse: 180,
  impulseDeceleration: 500,
  ghostSpeed: 210,
};

export type CombatTuning = typeof combatTuning;
type Team = number;
type Swing = {
  direction: -1 | 1;
  activeAt: number;
  endsAt: number;
  hitIds: readonly number[];
};
export type Fighter = {
  team: Team;
  energy: number;
  cooldownUntil: number;
  regenAfter: number;
  exhaustedUntil: number;
  useLockedUntil: number;
  movementLockedUntil: number;
  immuneUntil: number;
  frozenUntil: number;
  freezeImmuneUntil: number;
  shieldUntil: number;
  swing: Swing | null;
};
export type EnemyStrike = { actor: number; enemy: number; direction: -1 | 1 };
export type EnemyTarget = {
  id: number;
  x: number;
  feet: number;
  width: number;
  height: number;
};
export type Hit = {
  attacker: number;
  victim: number;
  blocked?: true;
  direction: -1 | 1;
  x: number;
  y: number;
};

export function createFighter(team: Team, energy: number): Fighter {
  return {
    team,
    energy,
    cooldownUntil: 0,
    regenAfter: 0,
    exhaustedUntil: 0,
    useLockedUntil: 0,
    movementLockedUntil: 0,
    immuneUntil: 0,
    frozenUntil: 0,
    freezeImmuneUntil: 0,
    shieldUntil: 0,
    swing: null,
  };
}

export function updatePunches(
  bros: Bro[],
  intents: readonly Intent[],
  tick: number,
  tickRate: number,
  rules: CombatTuning,
) {
  const ticks = (ms: number) => Math.ceil((ms * tickRate) / 1000);
  for (const [id, bro] of bros.entries()) {
    if (bro.life === "GHOST") continue;
    const fighter = bro.fighter;
    const intent = intents[id];
    if (fighter.swing && tick >= fighter.swing.endsAt) fighter.swing = null;
    if (
      intent?.use &&
      tick >=
        Math.max(
          fighter.cooldownUntil,
          fighter.useLockedUntil,
          fighter.frozenUntil,
          fighter.exhaustedUntil,
        ) &&
      !fighter.swing &&
      fighter.energy + 1e-8 >= rules.punchCost
    ) {
      fighter.energy = Math.max(0, fighter.energy - rules.punchCost);
      if (fighter.energy < 1e-8) {
        fighter.energy = 0;
        fighter.exhaustedUntil = tick + ticks(rules.exhaustionMs);
      }
      fighter.cooldownUntil = tick + ticks(rules.cooldownMs);
      fighter.regenAfter = tick + ticks(rules.regenDelayMs);
      const activeAt = tick + ticks(rules.windupMs);
      const facing =
        tick < fighter.movementLockedUntil
          ? bro.facing
          : intent.move || bro.facing;
      fighter.swing = {
        direction: facing,
        activeAt,
        endsAt: activeAt + ticks(rules.activeMs),
        hitIds: [],
      };
    } else if (tick > fighter.regenAfter) {
      fighter.energy = Math.min(
        rules.maxEnergy,
        fighter.energy + rules.regenPerSecond / tickRate,
      );
    }
  }
}

export function resolvePunches(
  bros: Bro[],
  tick: number,
  movement: MovementTuning,
  rules: CombatTuning,
  instant?: readonly { owner: number; direction: -1 | 1 }[],
  surfaces: readonly Surface[] = room.surfaces,
  enemies: readonly EnemyTarget[] = [],
  enemyStrikes: EnemyStrike[] = [],
): Hit[] {
  const hits: Hit[] = [];
  // Collect from the same positions. Knockback and locks cannot erase a trade.
  const strikes = instant
    ? instant.map(({ owner, direction }) => ({
        attacker: owner,
        swing: { direction, activeAt: tick, endsAt: tick + 1, hitIds: [] },
      }))
    : bros.map(({ fighter }, attacker) => ({ attacker, swing: fighter.swing }));
  for (const { attacker, swing } of strikes) {
    const bro = bros[attacker];
    if (bro.life !== "ALIVE" || !swing || tick < swing.activeAt) continue;
    const y = bro.feet - movement.height / 2;
    const connected: number[] = [];
    for (const [victim, target] of bros.entries()) {
      if (
        victim === attacker ||
        target.life !== "ALIVE" ||
        swing.hitIds.includes(victim)
      )
        continue;
      const forward = (target.x - bro.x) * swing.direction;
      if (
        forward <= 0 ||
        forward >= movement.width + rules.reach ||
        y + rules.strikeHalfHeight <= target.feet - movement.height ||
        y - rules.strikeHalfHeight >= target.feet
      )
        continue;
      // The hand must reach the victim before any solid room surface.
      const hand = bro.x + (swing.direction * movement.width) / 2;
      const contact = target.x - (swing.direction * movement.width) / 2;
      if (targetBlocked(hand, contact, y, surfaces)) continue;
      hits.push({
        attacker,
        victim,
        direction: swing.direction,
        x: contact,
        y,
      });
      connected.push(victim);
    }
    for (const enemy of enemies) {
      const key = -enemy.id;
      if (swing.hitIds.includes(key)) continue;
      const forward = (enemy.x - bro.x) * swing.direction;
      const hand = bro.x + (swing.direction * movement.width) / 2;
      const contact = enemy.x - (swing.direction * enemy.width) / 2;
      if (
        forward <= 0 ||
        forward >= (movement.width + enemy.width) / 2 + rules.reach ||
        y + rules.strikeHalfHeight <= enemy.feet - enemy.height ||
        y - rules.strikeHalfHeight >= enemy.feet ||
        targetBlocked(hand, contact, y, surfaces)
      )
        continue;
      connected.push(key);
      enemyStrikes.push({
        actor: attacker,
        enemy: enemy.id,
        direction: swing.direction,
      });
    }
    if (connected.length && !instant)
      bro.fighter.swing = { ...swing, hitIds: [...swing.hitIds, ...connected] };
  }

  const ticks = (ms: number) => Math.ceil((ms * movement.tickRate) / 1000);
  const impulses = bros.map(() => ({ x: 0, y: 0 }));
  // Immunity is sampled before applying any contact in this batch.
  const protectedAtStart = bros.map(
    ({ fighter }) => tick < fighter.immuneUntil,
  );
  for (const hit of hits) {
    const source = bros[hit.attacker].fighter;
    const target = bros[hit.victim].fighter;
    if (tick < target.shieldUntil) {
      target.shieldUntil = 0;
      hit.blocked = true;
      continue;
    }
    const friendly = source.team === target.team;
    const immune = friendly && protectedAtStart[hit.victim];
    const factor = immune ? rules.recoveringImpulseScale : 1;
    impulses[hit.attacker].x -= hit.direction * rules.recoil;
    impulses[hit.victim].x += hit.direction * rules.horizontalImpulse * factor;
    impulses[hit.victim].y += rules.verticalImpulse * factor;
    if (friendly) {
      source.useLockedUntil = Math.max(
        source.useLockedUntil,
        tick + ticks(rules.friendlyUseLockMs),
      );
      if (!immune) {
        target.movementLockedUntil = tick + ticks(rules.movementLockMs);
        target.immuneUntil =
          target.movementLockedUntil + ticks(rules.immunityMs);
        bros[hit.victim].buffer = 0;
        bros[hit.victim].vx = 0;
      }
    }
  }

  for (const [id, impulse] of impulses.entries()) {
    applyImpulse(bros[id], impulse.x, impulse.y, rules);
  }
  return hits;
}

export function applyImpulse(
  bro: Bro,
  x: number,
  up: number,
  rules: CombatTuning,
) {
  bro.knockX = Math.max(
    -rules.maxHorizontalImpulse,
    Math.min(rules.maxHorizontalImpulse, bro.knockX + x),
  );
  if (up > 0) {
    bro.vy = Math.max(
      Math.min(bro.vy, -rules.maxVerticalImpulse),
      Math.min(bro.vy, 0) - up,
    );
    bro.grounded = false;
    bro.support = null;
  }
}

function targetBlocked(
  start: number,
  end: number,
  y: number,
  surfaces: readonly Surface[],
) {
  const left = Math.min(start, end);
  const right = Math.max(start, end);
  return surfaces.some(
    (surface) =>
      y > surface.y &&
      y < surface.y + surface.height &&
      surface.x < right &&
      surface.x + surface.width > left,
  );
}
