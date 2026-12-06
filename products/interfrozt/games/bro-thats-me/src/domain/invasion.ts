import { overlaps, type Surface } from "./terrain";
import type { EnemyTarget } from "./combat";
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
  bodies?: readonly EnemyTarget[];
  surfaces?: readonly Surface[];
};

export function invasionSocketsFor(
  enemy: EnemyStatus | undefined,
  cap: number,
  tier: number,
  bros: readonly Bro[],
  lava: readonly Lava[],
  movement: MovementTuning,
  warned: readonly { x: number; feet: number }[] = invasionSockets,
) {
  if (!enemy || !Number.isSafeInteger(enemy.liveCount) || enemy.liveCount < 0)
    return [];
  const living = bros.filter(({ life }) => life === "ALIVE").length;
  const limit = Math.max(
    0,
    Math.min(2 + tier, living + 1, cap - enemy.liveCount),
  );
  return warned
    .filter(
      ({ x, feet }) =>
        (!enemy.surfaces ||
          enemy.surfaces.some(
            (surface) =>
              surface.y === feet &&
              surface.x <= x - 25 &&
              surface.x + surface.width >= x + 25,
          )) &&
        !enemy.surfaces?.some(
          (surface) =>
            overlaps(x - 25, x + 25, surface.x, surface.x + surface.width) &&
            overlaps(feet - 44, feet, surface.y, surface.y + surface.height),
        ) &&
        !enemy.bodies?.some(
          (body) =>
            overlaps(
              x - 25,
              x + 25,
              body.x - body.width / 2,
              body.x + body.width / 2,
            ) && overlaps(feet - 44, feet, body.feet - body.height, body.feet),
        ) &&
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
