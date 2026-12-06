import { room } from "./room";

export type Surface = { x: number; y: number; width: number; height: number };
export const mutableBlocks = {
  west: { x: 64, y: 448, width: 72, height: 42, label: "West floor" },
  east: { x: 818, y: 448, width: 72, height: 42, label: "East floor" },
} as const satisfies Record<string, Surface & { label: string }>;
export type BlockId = keyof typeof mutableBlocks;
export type BlockState = "SOLID" | "WARNING" | "LAVA" | "OPEN" | "RESTORING";
export const blockIds = Object.keys(mutableBlocks) as BlockId[];
export const solidBlocks: Readonly<Record<BlockId, BlockState>> = {
  west: "SOLID",
  east: "SOLID",
};

export const overlaps = (a: number, b: number, c: number, d: number) =>
  Math.min(b, d) - Math.max(a, c) > 1e-7;

export function collisionSurfaces(
  states: Readonly<Record<BlockId, BlockState>>,
): readonly Surface[] {
  let solids: readonly Surface[] = room.surfaces;
  for (const id of blockIds) {
    if (states[id] !== "OPEN" && states[id] !== "RESTORING") continue;
    const block = mutableBlocks[id];
    solids = solids.flatMap((surface) => {
      if (
        surface.y !== block.y ||
        !overlaps(
          surface.x,
          surface.x + surface.width,
          block.x,
          block.x + block.width,
        )
      ) {
        return [surface];
      }
      return [
        { ...surface, width: block.x - surface.x },
        {
          ...surface,
          x: block.x + block.width,
          width: surface.x + surface.width - block.x - block.width,
        },
      ].filter(({ width }) => width > 0);
    });
  }
  return solids;
}
