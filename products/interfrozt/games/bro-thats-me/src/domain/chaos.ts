import { room } from "./room";
import { applyImpulse, type CombatTuning } from "./combat";
import type { Bro, Lava, MovementTuning, Sandbox } from "./movement";
import type { PowerId } from "./power-catalog";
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
  C01: { overlaps: [], powers: ["P01", "P02", "P03", "P04"] },
  C02: { overlaps: [], powers: ["P01", "P02", "P03", "P04"] },
  C03: { overlaps: [], powers: ["P01", "P02", "P03", "P04"] },
  C05: { overlaps: [], powers: ["P01", "P02", "P03", "P04"] },
};

type Phase = "WARNING" | "ACTIVE" | "RECOVERY";
type Result = "defused" | "expired" | "participant lost" | "left open";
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
};
export type EventRecord = {
  id: ChaosId;
  serial: number;
  tick: number;
  phase: Phase | "COMPLETE" | "CANCELLED";
  block: BlockId | null;
  result: Result | null;
  consequence: Consequence | null;
};
export type ChaosState = {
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
) {
  if (chaos.event && !compatibility[id].overlaps.includes(chaos.event.id))
    return false;
  if (chaos.abandoned && id !== "C05") return false;
  const living = bros.flatMap((bro, index) =>
    bro.life === "ALIVE" ? [index] : [],
  );
  if (!living.length) return false;
  if (id === "C05") {
    return (
      mode === "cooperative" &&
      living.length >= 2 &&
      living.every((index) =>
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
) {
  if (!canStart(chaos, id, bros, mode, lava, tick, movement)) return false;
  const block =
    id === "C02" || id === "C03"
      ? (preferredBlock ?? blockIds[draw(chaos, blockIds.length)])
      : null;
  const starts = tick + chaosTicks(rules.warning, movement.tickRate);
  const duration = {
    C01: rules.blackout,
    C02: rules.gap,
    C03: rules.lava,
    C05: rules.jumpWindow,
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
      id === "C05"
        ? bros.flatMap((bro, index) => (bro.life === "ALIVE" ? [index] : []))
        : [],
    jumps: Array<number | null>(bros.length).fill(null),
    result: null,
    consequence: null,
  };
  chaos.event = event;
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
): BlockId | null {
  const event = chaos.event;
  let restored: BlockId | null = null;
  if (event?.phase === "WARNING" && tick >= event.starts) {
    event.phase = "ACTIVE";
    event.activeEnds = event.ends;
    record(chaos, event, "ACTIVE", tick, rules);
  }
  if (event?.phase === "ACTIVE" && event.id !== "C05" && tick >= event.ends) {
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
    if (!occupied) {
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
    const choices = (follow ? ["C01" as const] : roomDisasters).filter((id) =>
      canStart(chaos, id, bros, mode, lava, tick, movement),
    );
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
      );
    if (chaos.nextAt !== null)
      chaos.nextAt =
        tick +
        chaosTicks(started ? rules.interval : rules.retry, movement.tickRate);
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

export function resolveChallenge(
  chaos: ChaosState,
  bros: Bro[],
  accepted: readonly boolean[],
  lava: readonly Lava[],
  tick: number,
  movement: MovementTuning,
  combat: CombatTuning,
  rules: ChaosTuning,
) {
  const event = chaos.event;
  if (!event || event.id !== "C05" || event.phase === "RECOVERY") return;
  const dead = event.participants.some((id) => bros[id].life === "GHOST");
  if (!dead && event.phase !== "ACTIVE") return;
  if (!dead && tick < event.ends) {
    for (const id of event.participants)
      if (accepted[id]) event.jumps[id] = tick;
  }
  const synchronized = synchronizedCount(event, tick, movement.tickRate, rules);
  if (!dead && synchronized === event.participants.length)
    event.result = "defused";
  else if (dead || tick >= event.ends) {
    event.result = dead ? "participant lost" : "expired";
    const chosen = failureOptions[draw(chaos, failureOptions.length)];
    const living = event.participants.filter((id) => bros[id].life === "ALIVE");
    const missed = living.filter(
      (id) =>
        event.jumps[id] === null ||
        tick - event.jumps[id]! >
          chaosTicks(rules.synchronization, movement.tickRate),
    );
    const eligibleFollow = !chaos.abandoned && !chaos.followOn;
    if (chosen === "Lights Out warning" && eligibleFollow) {
      chaos.followOn = true;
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
