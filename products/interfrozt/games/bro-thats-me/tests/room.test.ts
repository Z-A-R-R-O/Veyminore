import { expect, test } from "vitest";
import { room } from "../src/domain/room";

test("all terrain stays inside the fixed landscape room", () => {
  expect(room.width / room.height).toBe(16 / 9);
  for (const surface of room.surfaces) {
    expect(surface.width).toBeGreaterThan(0);
    expect(surface.height).toBeGreaterThan(0);
    expect(surface.x).toBeGreaterThanOrEqual(0);
    expect(surface.y).toBeGreaterThanOrEqual(0);
    expect(surface.x + surface.width).toBeLessThanOrEqual(room.width);
    expect(surface.y + surface.height).toBeLessThanOrEqual(room.height);
  }
});

test("each of the four distinct placeholders stands fully on a surface", () => {
  expect(room.cast).toHaveLength(4);
  expect(new Set(room.cast.map(({ color }) => color)).size).toBe(4);
  for (const { x, feet } of room.cast) {
    expect(feet).toBeGreaterThan(78);
    expect(
      room.surfaces.some(
        (surface) =>
          feet === surface.y &&
          x - 37 >= surface.x &&
          x + 37 <= surface.x + surface.width,
      ),
    ).toBe(true);
  }
});
