import { expect, test } from "vitest";
import { acceptsWorld } from "../src/network/view";

const world = (clock: number, revision: number) => ({
  clock,
  terrain: {
    revision,
    blocks: { west: "OPEN" as const, east: "SOLID" as const },
  },
});

test("stale clock or terrain revisions cannot replace a newer arena", () => {
  const previous = world(22, 5);
  expect(acceptsWorld(previous, world(21, 5))).toBe(false);
  expect(acceptsWorld(previous, world(24, 4))).toBe(false);
  expect(acceptsWorld(previous, world(24, 5))).toBe(true);
  expect(acceptsWorld(previous, world(26, 6))).toBe(true);
  expect(acceptsWorld(undefined, world(30, 2))).toBe(true);
});
