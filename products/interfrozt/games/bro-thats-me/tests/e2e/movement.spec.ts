import { expect, test, type Page } from "@playwright/test";
import { room } from "../../src/domain/room";

async function locateBro(page: Page, id: number) {
  return page.locator("canvas").evaluate((canvas: HTMLCanvasElement, color) => {
    const context = canvas.getContext("2d")!;
    const { width, height } = canvas;
    const pixels = context.getImageData(0, 0, width, height).data;
    let count = 0;
    let x = 0;
    let y = 0;
    for (let pixel = 0; pixel < width * height; pixel++) {
      const offset = pixel * 4;
      if (
        pixels[offset] === color >> 16 &&
        pixels[offset + 1] === ((color >> 8) & 255) &&
        pixels[offset + 2] === (color & 255)
      ) {
        count++;
        x += pixel % width;
        y += Math.floor(pixel / width);
      }
    }
    return count ? { x: x / count, y: y / count } : null;
  }, room.cast[id].color);
}

async function expectStopped(page: Page, id: number) {
  await expect
    .poll(async () => {
      const before = await locateBro(page, id);
      // Observe over several frames, so an unreleased hold cannot pass on one sample.
      await page.waitForTimeout(160);
      const after = await locateBro(page, id);
      return before && after ? Math.abs(after.x - before.x) : Infinity;
    })
    .toBeLessThan(2);
}

async function ready(page: Page) {
  await page.goto("/");
  await expect(page.locator("canvas")).toBeVisible();
  await expect.poll(() => locateBro(page, 0)).not.toBeNull();
  await expect(page.getByRole("button", { name: "USE Punch" })).toBeEnabled();
}

test("keyboard moves both directions, jumps in stride and clears a hold on blur", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Desktop keyboard path");
  await ready(page);
  const start = (await locateBro(page, 0))!;
  await page.keyboard.down("ArrowRight");
  await expect
    .poll(async () => (await locateBro(page, 0))?.x ?? 0, { intervals: [25] })
    .toBeGreaterThan(start.x + 18);
  const takeoff = (await locateBro(page, 0))!;
  await page.keyboard.press("Space");
  await expect
    .poll(async () => (await locateBro(page, 0))?.y ?? Infinity, {
      intervals: [25],
    })
    .toBeLessThan(start.y - 35);
  expect((await locateBro(page, 0))!.x).toBeGreaterThan(takeoff.x + 6);
  await page.screenshot({ path: testInfo.outputPath("desktop-jump.png") });
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect
    .poll(async () => Math.abs(((await locateBro(page, 0))?.y ?? 0) - start.y))
    .toBeLessThan(5);
  await expectStopped(page, 0);
  const stopped = (await locateBro(page, 0))!;
  await page.keyboard.up("ArrowRight");
  await page.keyboard.down("KeyA");
  await expect
    .poll(async () => (await locateBro(page, 0))?.x ?? Infinity, {
      intervals: [25],
    })
    .toBeLessThan(stopped.x - 22);
  await page.keyboard.up("KeyA");
});

test("local characters can stack and move together, and the gap eliminates a fall", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "Uses local keyboard character switching",
  );
  await ready(page);

  await page.keyboard.press("4");
  await page.keyboard.down("ArrowRight");
  await expect
    .poll(async () => (await locateBro(page, 3))?.x ?? 0, { intervals: [20] })
    .toBeGreaterThan(850);
  await page.keyboard.up("ArrowRight");

  await page.keyboard.press("3");
  await expect(
    page.getByRole("button", { name: "Control Pink" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.down("ArrowRight");
  await expect
    .poll(async () => (await locateBro(page, 2))?.x ?? 0, { intervals: [20] })
    .toBeGreaterThan(851);
  await page.keyboard.up("ArrowRight");
  await expect
    .poll(async () => {
      const pink = await locateBro(page, 2);
      const blue = await locateBro(page, 3);
      return pink && blue ? Math.abs(blue.y - pink.y - 74) : Infinity;
    })
    .toBeLessThan(6);

  const stacked = (await locateBro(page, 2))!;
  const support = (await locateBro(page, 3))!;
  await page.keyboard.press("4");
  await page.keyboard.down("ArrowRight");
  await expect
    .poll(async () => (await locateBro(page, 2))?.x ?? 0, { intervals: [20] })
    .toBeGreaterThan(stacked.x + 25);
  await page.keyboard.up("ArrowRight");
  const carried = (await locateBro(page, 2))!;
  expect(Math.abs(carried.y - stacked.y)).toBeLessThan(5);
  expect((await locateBro(page, 3))!.x).toBeGreaterThan(support.x + 25);
  await page.screenshot({ path: testInfo.outputPath("local-stack.png") });

  await page.keyboard.press("2");
  await page.keyboard.down("ArrowRight");
  await expect
    .poll(async () => (await locateBro(page, 1))?.y ?? 0, { intervals: [20] })
    .toBeGreaterThan(470);
  await page.keyboard.up("ArrowRight");
  await expect(
    page.getByRole("button", { name: "Control Green" }),
  ).toHaveAttribute("data-life", "GHOST");
  await expect(page.getByRole("button", { name: "Ghost down" })).toBeVisible();
});

test("landscape touch holds move, jump and USE together and touchcancel stops movement", async ({
  page,
  context,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "landscape phone",
    "Landscape touch path",
  );
  await ready(page);
  const session = await context.newCDPSession(page);
  const point = async (name: string, id: number) => {
    const bounds = (await page
      .getByRole("button", { name, exact: true })
      .boundingBox())!;
    return {
      x: bounds.x + bounds.width / 2,
      y: bounds.y + bounds.height / 2,
      id,
    };
  };
  const right = await point("Move right", 1);
  const jump = await point("Jump", 2);
  const use = await point("USE Punch", 3);
  const start = (await locateBro(page, 0))!;
  await session.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [right],
  });
  await expect
    .poll(async () => (await locateBro(page, 0))?.x ?? 0, { intervals: [25] })
    .toBeGreaterThan(start.x + 15);
  const takeoff = (await locateBro(page, 0))!;
  await session.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [right, jump, use],
  });
  await expect
    .poll(async () => (await locateBro(page, 0))?.y ?? Infinity, {
      intervals: [25],
    })
    .toBeLessThan(start.y - 35);
  expect((await locateBro(page, 0))!.x).toBeGreaterThan(takeoff.x + 6);
  await expect(page.getByLabel("Punch energy")).toHaveAttribute("value", "80");
  await session.send("Input.dispatchTouchEvent", {
    type: "touchCancel",
    touchPoints: [],
  });
  await page.screenshot({ path: testInfo.outputPath("touch-jump.png") });
  await expect
    .poll(async () => Math.abs(((await locateBro(page, 0))?.y ?? 0) - start.y))
    .toBeLessThan(5);
  await expectStopped(page, 0);
  await session.detach();
});
