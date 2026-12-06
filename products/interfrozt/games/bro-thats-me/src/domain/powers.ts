import type { Bro, Intent, Lava, MovementTuning, Sandbox } from "./movement";
import {
  powerCatalog,
  powerIds,
  type ActivationPolicy,
  type PowerId,
} from "./power-catalog";
import { applyImpulse, type CombatTuning } from "./combat";
import { room } from "./room";
import type { Surface } from "./terrain";

export const powerTuning = {
  intervalSeconds: 20,
  windowSeconds: 14,
  warningSeconds: 3,
  megaReach: 88,
  megaHalfHeight: 25,
  megaHorizontal: 360,
  megaVertical: 145,
  hugHorizontal: 230,
  hugVertical: 125,
  fallbackHop: 125,
  rocketHorizontal: 380,
  rocketVertical: 95,
  peelThrowSpeed: 290,
  peelLift: 115,
  peelGravity: 1050,
  peelMaxFallSpeed: 700,
  peelRadius: 7,
  peelCap: 4,
  peelLifetimeSeconds: 6,
  peelOwnerGraceSeconds: 0.25,
  slipSeconds: 0.55,
  slipImmunitySeconds: 0.8,
  slipImpulse: 155,
  slipTraction: 0.18,
};

export type PowerTuning = typeof powerTuning;
export type PowerSlot = {
  id: PowerId;
  issued: number;
  expires: number;
  nonce: number;
};
export type Peel = {
  id: number;
  owner: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  direction: -1 | 1;
  expires: number;
  ownerGraceUntil: number;
  landed: boolean;
};
export type PowerEvent = {
  id: PowerId;
  owner: number;
  nonce: number;
  mode: "manual" | "forced";
  x: number;
  y: number;
  direction: -1 | 1;
  targets: readonly number[];
  fallback: boolean;
};
export type SlipEvent = {
  victim: number;
  x: number;
  y: number;
  direction: -1 | 1;
};
export type PowerState = {
  slots: (PowerSlot | null)[];
  previous: (PowerId | null)[];
  rng: number;
  nextNonce: number;
  nextAt: number | null;
  deferred: boolean;
  peels: Peel[];
  slippedUntil: number[];
  slipImmuneUntil: number[];
  events: PowerEvent[];
  slips: SlipEvent[];
};

export const toTicks = (seconds: number, rate: number) =>
  Math.ceil(seconds * rate);

export function createPowers(
  seed: number,
  count: number,
  nextAt: number | null,
): PowerState {
  return {
    slots: Array<PowerSlot | null>(count).fill(null),
    previous: Array<PowerId | null>(count).fill(null),
    rng: seed >>> 0,
    nextNonce: 1,
    nextAt,
    deferred: false,
    peels: [],
    slippedUntil: Array<number>(count).fill(0),
    slipImmuneUntil: Array<number>(count).fill(0),
    events: [],
    slips: [],
  };
}

export function clonePowers(before: PowerState): PowerState {
  return {
    ...before,
    slots: [...before.slots],
    previous: [...before.previous],
    peels: before.peels.map((peel) => ({ ...peel })),
    slippedUntil: [...before.slippedUntil],
    slipImmuneUntil: [...before.slipImmuneUntil],
    events: [],
    slips: [],
  };
}

export function projectPower(
  state: Pick<Sandbox, "powers" | "tick" | "phase" | "bros">,
  owner: number,
) {
  const slot =
    state.phase === "playing" && state.bros[owner]?.life === "ALIVE"
      ? state.powers.slots[owner]
      : null;
  return {
    own: slot ? { ...slot } : null,
    nextAt: state.phase === "playing" ? state.powers.nextAt : null,
    deferred: state.phase === "playing" && state.powers.deferred,
  };
}

export function issuePower(
  powers: PowerState,
  owner: number,
  id: PowerId,
  tick: number,
  duration: number,
) {
  if (powers.slots[owner]) return false;
  powers.slots[owner] = {
    id,
    issued: tick,
    expires: tick + duration,
    nonce: powers.nextNonce++,
  };
  powers.previous[owner] = id;
  return true;
}

function livingFriends(bros: readonly Bro[], owner: number) {
  return bros.flatMap((bro, id) =>
    id !== owner &&
    bro.life === "ALIVE" &&
    bro.fighter.team === bros[owner].fighter.team
      ? [id]
      : [],
  );
}

export function eligiblePower(
  id: PowerId,
  bros: readonly Bro[],
  owner: number,
  mode: Sandbox["mode"],
) {
  return (
    bros[owner]?.life === "ALIVE" &&
    (powerCatalog[id].eligibility === "living" ||
      (mode === "cooperative" && livingFriends(bros, owner).length > 0))
  );
}

export function distributePowers(
  powers: PowerState,
  bros: readonly Bro[],
  tick: number,
  mode: Sandbox["mode"],
  rate: number,
  rules: PowerTuning,
  catalog: readonly PowerId[] = powerIds,
) {
  if (powers.nextAt === null || tick < powers.nextAt) return;
  if (powers.slots.some(Boolean)) return;
  const owners = bros.flatMap((bro, id) => (bro.life === "ALIVE" ? [id] : []));
  const shuffled = [...new Set(catalog)];
  for (let i = shuffled.length - 1; i > 0; i--) {
    powers.rng = (Math.imul(powers.rng, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((powers.rng / 4294967296) * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const eligible = bros.map((_, id) =>
    shuffled.filter((power) => eligiblePower(power, bros, id, mode)),
  );
  const assigned = new Map<PowerId, number>();
  // Find an injective matching. Try without repeats before permitting them.
  function place(
    owner: number,
    seen: Set<PowerId>,
    allowRepeat: boolean,
  ): boolean {
    for (const power of eligible[owner]) {
      if (seen.has(power) || (!allowRepeat && powers.previous[owner] === power))
        continue;
      seen.add(power);
      const displaced = assigned.get(power);
      if (displaced === undefined || place(displaced, seen, allowRepeat)) {
        assigned.set(power, owner);
        return true;
      }
    }
    return false;
  }
  if (!owners.every((owner) => place(owner, new Set(), false))) {
    assigned.clear();
    for (const owner of owners) {
      if (!place(owner, new Set(), true)) {
        assigned.clear();
        break;
      }
    }
  }
  powers.deferred = owners.length > 0 && assigned.size !== owners.length;
  powers.nextAt = tick + toTicks(rules.intervalSeconds, rate);
  if (powers.deferred) return;
  for (const [power, owner] of [...assigned].sort((a, b) => a[1] - b[1])) {
    issuePower(powers, owner, power, tick, toTicks(rules.windowSeconds, rate));
  }
}

export function resolvePolicy(
  policy: ActivationPolicy,
  forced: boolean,
  candidates: readonly number[],
  manualTarget?: number,
): { targets: readonly number[]; fallback: boolean } | null {
  switch (policy) {
    case "TARGET":
      if (!forced)
        return manualTarget !== undefined && candidates.includes(manualTarget)
          ? { targets: [manualTarget], fallback: false }
          : null;
      return candidates.length
        ? { targets: [candidates[0]], fallback: false }
        : { targets: [], fallback: true };
    case "GLOBAL":
      return { targets: candidates, fallback: candidates.length === 0 };
    case "SELF":
      return { targets: candidates, fallback: false };
    case "FREE":
      return { targets: [], fallback: false };
  }
}

export function activatePowers(
  powers: PowerState,
  bros: Bro[],
  intents: readonly Intent[],
  tick: number,
  movement: MovementTuning,
  rules: PowerTuning,
) {
  for (const [owner, bro] of bros.entries()) {
    const slot = powers.slots[owner];
    if (bro.life === "GHOST") {
      powers.slots[owner] = null;
      powers.slippedUntil[owner] = 0;
      powers.slipImmuneUntil[owner] = 0;
      continue;
    }
    if (!slot) continue;
    const { fighter } = bro;
    const intent = intents[owner];
    const canUse =
      intent?.use &&
      intent.powerNonce === slot.nonce &&
      fighter.energy > 1e-8 &&
      tick >=
        Math.max(
          fighter.useLockedUntil,
          fighter.cooldownUntil,
          fighter.exhaustedUntil,
        ) &&
      (!fighter.swing || tick >= fighter.swing.endsAt);
    const { policy } = powerCatalog[slot.id];
    const candidates =
      policy === "GLOBAL"
        ? livingFriends(bros, owner)
        : policy === "SELF"
          ? [owner]
          : [];
    const manual = canUse ? resolvePolicy(policy, false, candidates) : null;
    const plan =
      manual ??
      (tick >= slot.expires ? resolvePolicy(policy, true, candidates) : null);
    if (!plan) continue;

    const direction = bro.facing;
    const y = bro.feet - movement.height / 2;
    const event: PowerEvent = {
      id: slot.id,
      owner,
      nonce: slot.nonce,
      mode: manual ? "manual" : "forced",
      x: bro.x,
      y,
      direction,
      ...plan,
    };
    powers.slots[owner] = null;
    powers.events.push(event);
    if (powerCatalog[slot.id].effect === "throw-peel" && rules.peelCap > 0) {
      if (powers.peels.length >= rules.peelCap)
        powers.peels.splice(0, powers.peels.length - rules.peelCap + 1);
      powers.peels.push({
        id: slot.nonce,
        owner,
        x: bro.x,
        y,
        direction,
        landed: false,
        vx: direction * rules.peelThrowSpeed,
        vy: -rules.peelLift,
        expires: tick + toTicks(rules.peelLifetimeSeconds, movement.tickRate),
        ownerGraceUntil:
          tick + toTicks(rules.peelOwnerGraceSeconds, movement.tickRate),
      });
    }
  }
}

export function stepPeels(
  powers: PowerState,
  bros: Bro[],
  lava: readonly Lava[],
  tick: number,
  movement: MovementTuning,
  rules: PowerTuning,
  surfaces: readonly Surface[] = room.surfaces,
) {
  const radius = rules.peelRadius;
  const dt = 1 / movement.tickRate;
  const overlaps = (a: number, b: number, c: number, d: number) =>
    Math.min(b, d) > Math.max(a, c);
  powers.peels = powers.peels.filter((peel) => {
    if (tick >= peel.expires) return false;
    if (
      peel.landed &&
      !surfaces.some(
        ({ x, y, width }) =>
          Math.abs(y - peel.y - radius) < 1e-7 &&
          overlaps(peel.x - radius, peel.x + radius, x, x + width),
      )
    ) {
      peel.landed = false;
    }
    if (!peel.landed) {
      const oldX = peel.x;
      const oldY = peel.y;
      peel.x = Math.max(
        radius,
        Math.min(room.width - radius, peel.x + peel.vx * dt),
      );
      for (const { x, y, width, height } of surfaces) {
        if (!overlaps(oldY - radius, oldY + radius, y, y + height)) continue;
        if (oldX + radius <= x && peel.x + radius >= x) peel.x = x - radius;
        if (oldX - radius >= x + width && peel.x - radius <= x + width)
          peel.x = x + width + radius;
      }
      if (Math.abs(peel.x - oldX - peel.vx * dt) > 1e-7) peel.vx = 0;
      peel.vy = Math.min(
        rules.peelMaxFallSpeed,
        peel.vy + rules.peelGravity * dt,
      );
      peel.y = Math.max(radius, peel.y + peel.vy * dt);
      for (const { x, y, width, height } of surfaces) {
        if (!overlaps(peel.x - radius, peel.x + radius, x, x + width)) continue;
        if (oldY + radius <= y && peel.y + radius >= y) {
          peel.y = y - radius;
          peel.landed = true;
        }
        if (oldY - radius >= y + height && peel.y - radius <= y + height) {
          peel.y = y + height + radius;
          peel.vy = 0;
        }
      }
      if (peel.landed) peel.vx = peel.vy = 0;
    }
    if (
      peel.y - radius >= room.height ||
      lava.some(
        (tile) =>
          peel.y + radius >= tile.y &&
          peel.y - radius < tile.y + 8 &&
          overlaps(
            peel.x - radius,
            peel.x + radius,
            tile.x,
            tile.x + tile.width,
          ),
      )
    )
      return false;

    const victim = bros.findIndex(
      (bro, id) =>
        bro.life === "ALIVE" &&
        (id !== peel.owner || tick >= peel.ownerGraceUntil) &&
        tick >= powers.slipImmuneUntil[id] &&
        Math.abs(bro.x - peel.x) < movement.width / 2 + radius &&
        overlaps(
          bro.feet - movement.height,
          bro.feet,
          peel.y - radius,
          peel.y + radius,
        ),
    );
    if (victim === -1) return true;
    powers.slippedUntil[victim] =
      tick + toTicks(rules.slipSeconds, movement.tickRate);
    powers.slipImmuneUntil[victim] =
      powers.slippedUntil[victim] +
      toTicks(rules.slipImmunitySeconds, movement.tickRate);
    powers.slips.push({
      victim,
      x: peel.x,
      y: peel.y,
      direction: peel.direction,
    });
    return false;
  });
}

// Position never changes here. The shared movement solver sweeps these velocities next tick.
export function applyPowerMotion(
  powers: PowerState,
  bros: Bro[],
  combat: CombatTuning,
  rules: PowerTuning,
) {
  const impulses = bros.map(() => ({ x: 0, up: 0, down: 0 }));
  for (const event of powers.events) {
    const impulse = impulses[event.owner];
    const { effect } = powerCatalog[event.id];
    if (event.fallback) impulse.up += rules.fallbackHop;
    if (effect === "attract-friends") {
      for (const target of event.targets) {
        const dx = event.x - bros[target].x;
        const dy = bros[event.owner].feet - bros[target].feet;
        const distance = Math.hypot(dx, dy) || 1;
        impulses[target].x += (dx / distance) * rules.hugHorizontal;
        impulses[target].up += Math.max(
          0,
          (-dy / distance) * rules.hugVertical,
        );
        impulses[target].down += Math.max(
          0,
          (dy / distance) * rules.hugVertical,
        );
      }
    } else if (effect === "launch") {
      impulse.x += event.direction * rules.rocketHorizontal;
      impulse.up += rules.rocketVertical;
    }
  }
  for (const slip of powers.slips)
    impulses[slip.victim].x += slip.direction * rules.slipImpulse;
  for (const [id, impulse] of impulses.entries()) {
    const bro = bros[id];
    if (impulse.x || impulse.up)
      applyImpulse(bro, impulse.x, impulse.up, combat);
    if (impulse.down) {
      bro.vy += Math.min(
        impulse.down,
        Math.max(0, combat.maxVerticalImpulse - bro.vy),
      );
    }
  }
}
