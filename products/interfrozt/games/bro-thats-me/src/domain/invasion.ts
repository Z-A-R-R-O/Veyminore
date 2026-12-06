import type { Bro, Lava, MovementTuning } from "./movement";

export const invasionSockets = [
  { x: 320, feet: 448 },
  { x: 395, feet: 448 },
  { x: 610, feet: 448 },
  { x: 740, feet: 448 },
] as const;

export type EnemyStatus = {
  liveCount: number;
  completedSerial?: number;
};

export function invasionSocketsFor(
  enemy: EnemyStatus | undefined,
  cap: number,
  tier: number,
  bros: readonly Bro[],
  lava: readonly Lava[],
  movement: MovementTuning,
) {
  if (!enemy || !Number.isSafeInteger(enemy.liveCount) || enemy.liveCount < 0)
    return [];
  const living = bros.filter(({ life }) => life === "ALIVE").length;
  const limit = Math.max(
    0,
    Math.min(2 + tier, living + 1, cap - enemy.liveCount),
  );
  return invasionSockets
    .filter(
      ({ x, feet }) =>
        !lava.some(
          (tile) =>
            feet >= tile.y &&
            feet - movement.height < tile.y + 8 &&
            x + movement.width / 2 > tile.x &&
            x - movement.width / 2 < tile.x + tile.width,
        ) &&
        !bros.some(
          (bro) =>
            bro.life === "ALIVE" &&
            Math.abs(bro.x - x) < movement.width &&
            Math.abs(bro.feet - feet) < movement.height,
        ),
    )
    .slice(0, limit);
}

export function invasionRequest(
  event: import("./chaos").ChaosEvent | null,
  tick: number,
) {
  if (
    event?.id !== "C04" ||
    event.phase !== "ACTIVE" ||
    tick !== event.starts ||
    !event.spawn?.length
  )
    return null;
  return { serial: event.serial, tick, sockets: event.spawn };
}
