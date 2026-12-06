import { difficultyRules, intensity, type Difficulty } from "./difficulty";
import { invasionSocketsFor, type EnemyStatus } from "./invasion";
import { room } from "./room";
import { applyImpulse, type CombatTuning } from "./combat";
import type { Bro, Lava, MovementTuning, Sandbox } from "./movement";
import { powerIds, type PowerId } from "./power-catalog";
import {
  blockIds,
  collisionSurfaces,
  mutableBlocks,
  overlaps,
  solidBlocks,
  type BlockId,
  type BlockState,
  type Surface,
} from "./terrain";

export const chaosTuning = {
  interval: 25,
  warning: 4,
  blackout: 6,
  gap: 5,
  lava: 5,
  recovery: 2,
  restoreWait: 3,
  retry: 1,
  jumpWindow: 5,
  stillWindow: 6,
  stillSeconds: 3,
  stillTolerance: 4,
  invasionWindow: 8,
  synchronization: 0.5,
  usePenalty: 0.75,
  pulse: 100,
  pulseMargin: 48,
  historyLimit: 24,
};
export type ChaosTuning = typeof chaosTuning;
export const chaosCatalog = {
  C01: {
    name: "Lights Out",
    warning: "Get your bearings. The lights are going out.",
  },
  C02: { name: "Floor Betrayal", warning: "Move off the marked floor." },
  C03: {
    name: "Floor Lottery",
    warning: "Move off the striped floor. Lava incoming.",
  },
  C04: { name: "Enemy Invasion", warning: "Clear the marked spawn points." },
  C06: {
    name: "Nobody Move",
    warning: "Get grounded. Hold still when GO appears.",
  },
  C05: {
    name: "Everybody Jump",
    warning: "Get grounded. Jump together when GO appears.",
  },
};
export type ChaosId = keyof typeof chaosCatalog;
const roomDisasters: readonly ChaosId[] = ["C01", "C02", "C03"];
export const failureOptions = [
  "USE lock",
  "Squad bump",
  "Lights Out warning",
] as const;
export type Consequence = (typeof failureOptions)[number];

// A single public event owns the arena. Personal power effects remain compatible.
export const compatibility: Readonly<
  Record<ChaosId, { overlaps: readonly ChaosId[]; powers: readonly PowerId[] }>
> = {
  C01: { overlaps: [], powers: powerIds },
  C02: { overlaps: [], powers: powerIds },
  C03: { overlaps: [], powers: powerIds },
  C04: { overlaps: [], powers: powerIds },
  C06: { overlaps: [], powers: powerIds },
  C05: { overlaps: [], powers: powerIds },
};

type Phase = "WARNING" | "ACTIVE" | "RECOVERY";
type Result =
  | "held still"
  | "unavailable"
  | "defused"
  | "expired"
  | "participant lost"
  | "left open";
export type ChaosEvent = {
  id: ChaosId;
  serial: number;
  phase: Phase;
  announced: number;
  starts: number;
  activeEnds: number;
  ends: number;
  block: BlockId | null;
  restored: boolean;
  participants: number[];
  jumps: (number | null)[];
  result: Result | null;
  consequence: Consequence | null;
  stillTicks?: number;
  stillCount?: number;
  spawn?: { x: number; feet: number }[];
  sourceSerial?: number;
};
export type EventRecord = {
  id: ChaosId;
  serial: number;
  tick: number;
  phase: Phase | "COMPLETE" | "CANCELLED";
  block: BlockId | null;
  result: Result | null;
  consequence: Consequence | null;
  sourceSerial?: number;
};
export type ChaosState = {
  director?: Difficulty;
  lastEvent?: ChaosId;
  failureOrigin?: number;
  anchors?: { x: number; feet: number }[];
  voluntary?: boolean[];
  rng: number;
  event: ChaosEvent | null;
  nextAt: number | null;
  serial: number;
  abandoned: BlockId | null;
  followOn: boolean;
  jumpHeld: boolean[];
  records: EventRecord[];
};

export function createChaos(
  seed: number,
  count: number,
  nextAt: number | null,
): ChaosState {
  return {
    rng: (seed ^ 0x9e3779b9) >>> 0,
    event: null,
    nextAt,
    serial: 0,
    abandoned: null,
    followOn: false,
    jumpHeld: Array<boolean>(count).fill(false),
    records: [],
  };
}

export function cloneChaos(state: ChaosState): ChaosState {
  const { event } = state;
  return {
    ...state,
    event: event ? { ...event, jumps: [...event.jumps] } : null,
    records: [...state.records],
    anchors: state.anchors?.slice(),
    voluntary: state.voluntary?.slice(),
  };
}

export const chaosTicks = (seconds: number, rate: number) =>
  Math.ceil(seconds * rate);

function draw(chaos: ChaosState, size: number) {
  chaos.rng = (Math.imul(chaos.rng, 1664525) + 1013904223) >>> 0;
  return Math.floor((chaos.rng / 4294967296) * size);
}

function record(
  chaos: ChaosState,
  event: ChaosEvent,
  phase: EventRecord["phase"],
  tick: number,
  rules: ChaosTuning,
) {
  chaos.records.push({
    id: event.id,
    serial: event.serial,
    tick,
    phase,
    block: event.block,
    result: event.result,
    consequence: event.consequence,
    ...(event.sourceSerial === undefined
      ? {}
      : { sourceSerial: event.sourceSerial }),
  });
  if (chaos.records.length > rules.historyLimit) chaos.records.shift();
}

export function blockStates(
  chaos: ChaosState,
): Readonly<Record<BlockId, BlockState>> {
  const { event, abandoned } = chaos;
  if (!event?.block && !abandoned) return solidBlocks;
  const states: Record<BlockId, BlockState> = { ...solidBlocks };
  if (abandoned) states[abandoned] = "OPEN";
  if (event?.block) {
    if (event.phase === "WARNING") states[event.block] = "WARNING";
    if (event.phase === "ACTIVE")
      states[event.block] = event.id === "C02" ? "OPEN" : "LAVA";
    if (
      event.phase === "RECOVERY" &&
      event.id === "C02" &&
      !event.restored &&
      !abandoned
    )
      states[event.block] = "RESTORING";
  }
  return states;
}

export function arenaTerrain(
  chaos: ChaosState,
  baseLava: readonly Lava[],
  lobby = false,
  states = blockStates(chaos),
) {
  const dynamic = blockIds.filter((id) => states[id] === "LAVA");
  return {
    states,
    surfaces: lobby
      ? [
          ...room.surfaces.slice(2),
          { x: 0, y: 448, width: room.width, height: 42 },
        ]
      : collisionSurfaces(states),
    lava: dynamic.length
      ? [
          ...baseLava,
          ...dynamic.map((id) => ({
            ...mutableBlocks[id],
            hazard: {
              event: "C03" as const,
              serial: chaos.event!.serial,
              block: id,
            },
          })),
        ]
      : baseLava,
  };
}

export function isBlackout(chaos: ChaosState) {
  return chaos.event?.id === "C01" && chaos.event.phase === "ACTIVE";
}

function groundedOpportunity(
  bros: readonly Bro[],
  id: number,
  surfaces: readonly Surface[],
  lava: readonly Lava[],
  tick: number,
  movement: MovementTuning,
) {
  const bro = bros[id];
  if (!bro.grounded || tick < bro.fighter.movementLockedUntil) return false;
  const left = bro.x - movement.width / 2;
  const right = bro.x + movement.width / 2;
  const top = bro.feet - movement.height;
  if (
    top < 12 ||
    lava.some(
      (tile) =>
        bro.feet >= tile.y &&
        top < tile.y + 8 &&
        overlaps(left, right, tile.x, tile.x + tile.width),
    )
  )
    return false;
  const overhead = surfaces.some(
    ({ x, y, width, height }) =>
      overlaps(left, right, x, x + width) &&
      overlaps(top - 12, top, y, y + height),
  );
  return (
    !overhead &&
    bros.every(
      (other, otherId) =>
        otherId === id ||
        other.life === "GHOST" ||
        !overlaps(
          left,
          right,
          other.x - movement.width / 2,
          other.x + movement.width / 2,
        ) ||
        !overlaps(top - 12, top, other.feet - movement.height, other.feet),
    )
  );
}

export function canStart(
  chaos: ChaosState,
  id: ChaosId,
  bros: readonly Bro[],
  mode: Sandbox["mode"],
  lava: readonly Lava[],
  tick: number,
  movement: MovementTuning,
  enemy?: EnemyStatus,
  connected?: readonly (boolean | null)[],
) {
  if (chaos.event && !compatibility[id].overlaps.includes(chaos.event.id))
    return false;
  if (chaos.abandoned && id !== "C05") return false;
  const living = bros.flatMap((bro, index) =>
    bro.life === "ALIVE" ? [index] : [],
  );
  if (!living.length) return false;
  if (id === "C04") {
    return (
      !!chaos.director &&
      invasionSocketsFor(
        enemy,
        difficultyRules[chaos.director].enemyCap,
        intensity(tick, movement.tickRate),
        bros,
        lava,
        movement,
      ).length > 0
    );
  }
  if (id === "C05" || id === "C06") {
    return (
      mode === "cooperative" &&
      living.length >= 2 &&
      living.every((index) => !connected || connected[index] === true) &&
      living.every(
        (index) =>
          (id !== "C06" || Math.abs(bros[index].knockX) < 1) &&
          groundedOpportunity(
            bros,
            index,
            collisionSurfaces(blockStates(chaos)),
            lava,
            tick,
            movement,
          ),
      )
    );
  }
  // The inner refuges are outside either mutable block and the authored lava strip.
  return (
    id === "C01" ||
    [345, 650].every(
      (x) =>
        !lava.some(
          (tile) =>
            tile.y === 448 &&
            overlaps(
              x - movement.width / 2,
              x + movement.width / 2,
              tile.x,
              tile.x + tile.width,
            ),
        ),
    )
  );
}

export function announceChaos(
  chaos: ChaosState,
  id: ChaosId,
  bros: readonly Bro[],
  mode: Sandbox["mode"],
  lava: readonly Lava[],
  tick: number,
  movement: MovementTuning,
  rules: ChaosTuning,
  preferredBlock?: BlockId,
  enemy?: EnemyStatus,
  connected?: readonly (boolean | null)[],
) {
  if (!canStart(chaos, id, bros, mode, lava, tick, movement, enemy, connected))
    return false;
  const block =
    id === "C02" || id === "C03"
      ? (preferredBlock ?? blockIds[draw(chaos, blockIds.length)])
      : null;
  const starts = tick + chaosTicks(rules.warning, movement.tickRate);
  const duration = {
    C01: rules.blackout,
    C02: rules.gap,
    C03: rules.lava,
    C04: rules.invasionWindow,
    C05: rules.jumpWindow,
    C06: rules.stillWindow,
  }[id];
  const activeEnds = starts + chaosTicks(duration, movement.tickRate);
  const event: ChaosEvent = {
    id,
    serial: ++chaos.serial,
    phase: "WARNING",
    announced: tick,
    starts,
    activeEnds,
    ends: activeEnds,
    block,
    restored: false,
    participants:
      id === "C05" || id === "C06"
        ? bros.flatMap((bro, index) => (bro.life === "ALIVE" ? [index] : []))
        : [],
    jumps: Array<number | null>(bros.length).fill(null),
    result: null,
    consequence: null,
  };
  if (id === "C04")
    event.spawn = invasionSocketsFor(
      enemy,
      difficultyRules[chaos.director!].enemyCap,
      intensity(tick, movement.tickRate),
      bros,
      lava,
      movement,
    );
  if (id === "C06") {
    event.stillTicks = 0;
    event.stillCount = 0;
    chaos.anchors = undefined;
    chaos.voluntary = bros.map(() => false);
  }
  chaos.event = event;
  chaos.lastEvent = id;
  record(chaos, event, "WARNING", tick, rules);
  return true;
}

function recovery(
  chaos: ChaosState,
  event: ChaosEvent,
  tick: number,
  movement: MovementTuning,
  rules: ChaosTuning,
) {
  event.phase = "RECOVERY";
  event.ends =
    tick +
    chaosTicks(
      event.id === "C02" && !event.restored
        ? rules.restoreWait
        : rules.recovery,
      movement.tickRate,
    );
  record(chaos, event, "RECOVERY", tick, rules);
}

export function advanceChaos(
  chaos: ChaosState,
  bros: readonly Bro[],
  mode: Sandbox["mode"],
  lava: readonly Lava[],
  tick: number,
  movement: MovementTuning,
  rules: ChaosTuning,
  enemy?: EnemyStatus,
  connected?: readonly (boolean | null)[],
): BlockId | null {
  const event = chaos.event;
  const tier = intensity(tick, movement.tickRate);
  if (event?.id === "C04" && !enemy && event.phase !== "RECOVERY") {
    cancelEvent(chaos, event, tick, rules);
    return null;
  }
  if (
    event?.id === "C04" &&
    event.phase === "WARNING" &&
    tick >= event.starts
  ) {
    const allowed = invasionSocketsFor(
      enemy,
      difficultyRules[chaos.director!].enemyCap,
      tier,
      bros,
      lava,
      movement,
      event.spawn ?? [],
    );
    event.spawn = event.spawn?.filter((socket) =>
      allowed.some(({ x, feet }) => x === socket.x && feet === socket.feet),
    );
    if (!event.spawn?.length) {
      cancelEvent(chaos, event, tick, rules);
      return null;
    }
  }
  let restored: BlockId | null = null;
  if (event?.phase === "WARNING" && tick >= event.starts) {
    event.phase = "ACTIVE";
    event.activeEnds = event.ends;
    record(chaos, event, "ACTIVE", tick, rules);
  }
  if (
    event?.phase === "ACTIVE" &&
    event.id !== "C05" &&
    event.id !== "C06" &&
    (tick >= event.ends ||
      (event.id === "C04" && enemy?.completedSerial === event.serial))
  ) {
    recovery(chaos, event, tick, movement, rules);
  }
  if (
    event?.phase === "RECOVERY" &&
    event.id === "C02" &&
    event.block &&
    !event.restored &&
    !chaos.abandoned
  ) {
    const block = mutableBlocks[event.block];
    const occupied = bros.some(
      (bro) =>
        bro.life === "ALIVE" &&
        overlaps(
          bro.x - movement.width / 2,
          bro.x + movement.width / 2,
          block.x,
          block.x + block.width,
        ) &&
        overlaps(
          bro.feet - movement.height,
          bro.feet,
          block.y,
          block.y + block.height,
        ),
    );
    const enemyOccupies = enemy?.bodies?.some(
      (body) =>
        overlaps(
          body.x - body.width / 2,
          body.x + body.width / 2,
          block.x,
          block.x + block.width,
        ) &&
        overlaps(
          body.feet - body.height,
          body.feet,
          block.y,
          block.y + block.height,
        ),
    );
    if (!occupied && !enemyOccupies) {
      event.restored = true;
      restored = event.block;
      event.ends = tick + chaosTicks(rules.recovery, movement.tickRate);
    } else if (tick >= event.ends) {
      chaos.abandoned = event.block;
      event.result = "left open";
      event.ends = tick + chaosTicks(rules.recovery, movement.tickRate);
    }
  }
  if (event?.phase === "RECOVERY" && tick >= event.ends) {
    record(chaos, event, "COMPLETE", tick, rules);
    chaos.event = null;
  }
  if (
    !chaos.event &&
    (chaos.followOn || (chaos.nextAt !== null && tick >= chaos.nextAt))
  ) {
    const follow = chaos.followOn;
    chaos.followOn = false;
    const candidates: readonly ChaosId[] = follow
      ? ["C01"]
      : chaos.director
        ? [...roomDisasters, "C04", "C05", "C06"]
        : roomDisasters;
    const eligible = candidates.filter((id) =>
      canStart(chaos, id, bros, mode, lava, tick, movement, enemy, connected),
    );
    const alternatives = eligible.filter((id) => id !== chaos.lastEvent);
    const choices =
      chaos.director && alternatives.length ? alternatives : eligible;
    const started =
      choices.length > 0 &&
      announceChaos(
        chaos,
        choices[draw(chaos, choices.length)],
        bros,
        mode,
        lava,
        tick,
        movement,
        rules,
        undefined,
        enemy,
        connected,
      );
    if (started && follow && chaos.event) {
      const event = chaos.event as ChaosEvent;
      event.sourceSerial = chaos.failureOrigin;
      chaos.records.at(-1)!.sourceSerial = chaos.failureOrigin;
    }
    if (chaos.nextAt !== null)
      chaos.nextAt =
        tick +
        chaosTicks(
          started
            ? rules.interval * (chaos.director ? 1 - 0.12 * tier : 1)
            : rules.retry,
          movement.tickRate,
        );
  }
  return restored;
}

export function synchronizedCount(
  event: ChaosEvent,
  tick: number,
  rate: number,
  rules: ChaosTuning,
) {
  return event.participants.filter((id) => {
    const jump = event.jumps[id];
    return (
      jump !== null && tick - jump <= chaosTicks(rules.synchronization, rate)
    );
  }).length;
}

export function cancelEvent(
  chaos: ChaosState,
  event: ChaosEvent,
  tick: number,
  rules: ChaosTuning,
) {
  event.result = "unavailable";
  record(chaos, event, "CANCELLED", tick, rules);
  chaos.event = null;
}

export function resolveChallenge(
  chaos: ChaosState,
  bros: Bro[],
  accepted: readonly boolean[],
  lava: readonly Lava[],
  tick: number,
  movement: MovementTuning,
  combat: CombatTuning,
  rules: ChaosTuning,
  intents?: readonly { move: number; jump: boolean }[],
  connected?: readonly (boolean | null)[],
  external: ReadonlySet<number> = new Set(),
) {
  const event = chaos.event;
  if (
    !event ||
    (event.id !== "C05" && event.id !== "C06") ||
    event.phase === "RECOVERY"
  )
    return;
  if (event.participants.some((id) => connected?.[id] === null)) {
    cancelEvent(chaos, event, tick, rules);
    return;
  }
  const dead = event.participants.some((id) => bros[id].life === "GHOST");
  if (!dead && event.phase !== "ACTIVE") return;
  const missing = event.participants.some((id) => connected?.[id] === false);
  if (missing && !dead) {
    event.jumps.fill(null);
    event.stillTicks = 0;
    event.stillCount = 0;
    chaos.anchors = undefined;
    if (tick >= event.ends) cancelEvent(chaos, event, tick, rules);
    return;
  }
  let success = false;
  let missed: number[] = [];
  if (event.id === "C05") {
    if (!dead && tick < event.ends)
      for (const id of event.participants) {
        if (accepted[id]) event.jumps[id] = tick;
      }
    success =
      synchronizedCount(event, tick, movement.tickRate, rules) ===
      event.participants.length;
    missed = event.participants.filter(
      (id) =>
        event.jumps[id] === null ||
        tick - event.jumps[id]! >
          chaosTicks(rules.synchronization, movement.tickRate),
    );
  } else {
    chaos.anchors ??= bros.map(({ x, feet }) => ({ x, feet }));
    const moving = event.participants.filter(
      (id) => !!(intents?.[id]?.move || intents?.[id]?.jump),
    );
    for (const id of moving) chaos.voluntary![id] = true;
    const still = event.participants.filter((id) => {
      const bro = bros[id];
      const anchor = chaos.anchors![id];
      return (
        !moving.includes(id) &&
        !external.has(id) &&
        bro.grounded &&
        Math.abs(bro.knockX) < 1 &&
        Math.hypot(bro.x - anchor.x, bro.feet - anchor.feet) <=
          rules.stillTolerance
      );
    });
    const lateExternalReset =
      !dead &&
      tick < event.ends &&
      tick + chaosTicks(rules.stillSeconds, movement.tickRate) > event.ends &&
      event.participants.some(
        (id) =>
          !moving.includes(id) &&
          !still.includes(id) &&
          (Math.abs(bros[id].knockX) >= 1 || !chaos.voluntary?.[id]),
      );
    if (
      lateExternalReset ||
      (!dead &&
        tick + chaosTicks(rules.stillSeconds, movement.tickRate) > event.ends &&
        event.participants.some((id) => external.has(id)))
    ) {
      cancelEvent(chaos, event, tick, rules);
      return;
    }
    event.stillCount = still.length;
    if (still.length === event.participants.length)
      event.stillTicks = (event.stillTicks ?? 0) + 1;
    else {
      event.stillTicks = 0;
      chaos.anchors = undefined;
    }
    success =
      event.stillTicks! >= chaosTicks(rules.stillSeconds, movement.tickRate);
    missed = event.participants.filter((id) => chaos.voluntary?.[id]);
    if (!dead && !success && tick >= event.ends && !missed.length) {
      cancelEvent(chaos, event, tick, rules);
      return;
    }
  }
  if (!dead && success)
    event.result = event.id === "C05" ? "defused" : "held still";
  else if (dead || tick >= event.ends) {
    event.result = dead ? "participant lost" : "expired";
    const chosen = failureOptions[draw(chaos, failureOptions.length)];
    const living = event.participants.filter((id) => bros[id].life === "ALIVE");
    missed = missed.filter((id) => bros[id].life === "ALIVE");
    const eligibleFollow = !chaos.abandoned && !chaos.followOn;
    if (chosen === "Lights Out warning" && eligibleFollow) {
      chaos.followOn = true;
      chaos.failureOrigin = event.serial;
      event.consequence = chosen;
    } else if (chosen !== "Squad bump" && missed.length) {
      const fighter = bros[missed[0]].fighter;
      fighter.useLockedUntil = Math.max(
        fighter.useLockedUntil,
        tick + chaosTicks(rules.usePenalty, movement.tickRate),
      );
      event.consequence = "USE lock";
    } else {
      event.consequence = "Squad bump";
      for (const id of living) {
        const bro = bros[id];
        // Only bump grounded participants on the inner refuges. Near edges or
        // hazards, the visible pop is cosmetic.
        const refuge =
          bro.x > 300 && bro.x < 420
            ? 345
            : bro.x > 570 && bro.x < 780
              ? 675
              : null;
        if (
          refuge !== null &&
          bro.grounded &&
          bro.feet === 448 &&
          Math.abs(refuge - bro.x) > 1 &&
          !lava.some((tile) =>
            overlaps(
              bro.x - rules.pulseMargin,
              bro.x + rules.pulseMargin,
              tile.x,
              tile.x + tile.width,
            ),
          )
        ) {
          applyImpulse(bro, Math.sign(refuge - bro.x) * rules.pulse, 0, combat);
        }
      }
    }
  } else return;
  recovery(chaos, event, tick, movement, rules);
}

export function cancelChaos(
  chaos: ChaosState,
  tick: number,
  rules: ChaosTuning,
) {
  if (chaos.event) record(chaos, chaos.event, "CANCELLED", tick, rules);
  chaos.event = null;
  chaos.followOn = false;
  chaos.nextAt = null;
  chaos.abandoned = null;
}
