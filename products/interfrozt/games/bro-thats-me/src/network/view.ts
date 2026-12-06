import { createEnemies, makeEnemy } from "../domain/enemies";
import {
  createSandbox,
  advanceMotion,
  neutralIntent,
  sandboxTuning,
} from "../domain/movement";
import { arenaTerrain } from "../domain/chaos";
import { combatTuning } from "../domain/combat";
import type { Input, Owner, Snapshot } from "./protocol";

type WorldOrder = Pick<Snapshot, "clock" | "terrain">;

export function acceptsWorld(
  previous: WorldOrder | undefined,
  world: WorldOrder,
) {
  return (
    !previous ||
    (world.clock >= previous.clock &&
      world.terrain.revision >= previous.terrain.revision)
  );
}

export function frameState(world: Snapshot, owner: Owner | null) {
  const state = createSandbox(0, { lava: world.lava, powersEnabled: false });
  state.tick = world.tick;
  if (world.enemies) {
    state.enemies = {
      ...createEnemies(),
      active: world.enemies.map((enemy) => {
        const { frozenUntil, ...visible } = enemy;
        const body = makeEnemy(
          enemy.id,
          enemy.kind,
          enemy.x,
          enemy.feet,
          enemy.until,
          enemy.spawnSerial,
        );
        body.fighter.frozenUntil = frozenUntil;
        return { ...body, ...visible };
      }),
      defeated: world.enemiesDefeated ?? 0,
      deaths: world.enemyDeaths ?? [],
    };
  }
  state.lobby = world.lobby;
  state.phase = world.phase;
  state.chaos.director = world.chaos.configuration?.difficulty;
  state.chaos.records = world.chaos.transitions;
  state.chaos.event = world.chaos.event;
  state.chaos.abandoned = world.chaos.abandoned;
  state.powers.nextAt = world.nextPower;
  state.powers.deferred = world.deferred;
  state.powers.peels = world.peels.map(({ x, y, landed }, id) => ({
    id,
    x,
    y,
    landed,
    owner: 0,
    vx: 0,
    vy: 0,
    direction: 1,
    expires: 0,
    ownerGraceUntil: 0,
  }));
  for (const [id, data] of world.bros.entries()) {
    const bro = state.bros[id];
    if (!data) {
      bro.life = "GHOST";
      continue;
    }
    const {
      connected: _,
      movementLockedUntil,
      frozenUntil,
      shieldUntil,
      swing,
      ...motion
    } = data;
    Object.assign(bro, motion);
    bro.fighter.movementLockedUntil = movementLockedUntil;
    bro.fighter.frozenUntil = frozenUntil;
    bro.fighter.shieldUntil = shieldUntil;
    bro.fighter.swing = swing ? { ...swing, hitIds: [] } : null;
    if (owner?.id === id) {
      bro.coyote = owner.coyote;
      bro.buffer = owner.buffer;
      bro.fighter.energy = owner.energy;
      bro.fighter.useLockedUntil = owner.useLockedUntil;
      bro.fighter.exhaustedUntil = owner.exhaustedUntil;
      state.powers.slots[id] = owner.slot;
    }
  }
  return state;
}

export function sampleLocal(
  state: ReturnType<typeof frameState>,
  owner: Owner,
  current: Input,
  pending: readonly Input[],
  steps: number,
  blocks?: Snapshot["terrain"]["blocks"],
) {
  const predicted = state.bros.map((bro) => ({ ...bro }));
  const { surfaces } = arenaTerrain(
    state.chaos,
    state.lava,
    state.lobby,
    blocks,
  );
  const edges = pending.filter((entry) => entry.jump && entry.seq > owner.ack);
  for (let i = 0; i < steps; i++) {
    const jump = i % 2 === 0 && i / 2 < edges.length;
    const intents = predicted.map((_, id) =>
      id === owner.id
        ? {
            move: current.move,
            jump,
            rise: current.fly === -1,
            down: current.fly === 1,
          }
        : neutralIntent,
    );
    advanceMotion(
      predicted,
      intents,
      state.tick + i + 1,
      surfaces,
      sandboxTuning,
      combatTuning,
      intents.map((intent) => intent.jump),
    );
  }
  return predicted[owner.id];
}
