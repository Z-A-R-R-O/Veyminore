import { expect, test, type Page } from "@playwright/test";

const dev = Boolean(process.env.BTM_DEV_FIXTURES);

async function open(page: Page, drill: string) {
  await page.goto(`/?drill=${drill}`);
  await expect(page.locator("canvas")).toBeVisible();
  return page.getByLabel("Disaster and challenge");
}

async function pixel(page: Page, x: number, y: number) {
  return page
    .locator("canvas")
    .evaluate(
      (canvas: HTMLCanvasElement, [x, y]) =>
        Array.from(
          canvas.getContext("2d")!.getImageData(x, y, 1, 1).data,
        ).slice(0, 3),
      [x, y],
    );
}

test("Lights Out draws only white eyes and leaves touch and private USE available", async ({
  page,
}, info) => {
  test.skip(
    !dev || info.project.name !== "landscape phone",
    "Landscape developer fixture",
  );
  const card = await open(page, "blackout");
  await expect(card).toHaveAttribute("data-phase", "WARNING");
  await expect(page.getByLabel("Your power")).toContainText("Banana Bro");
  await expect(page.locator("main")).toHaveAttribute("data-blackout", "true");
  await expect(card).toContainText("Eyes only");
  await expect(page.getByLabel("Punch energy")).toBeVisible();
  await page.screenshot({ path: info.outputPath("lights-out-with-power.png") });
  await page.getByRole("button", { name: "USE Banana Bro" }).tap();
  await expect(page.getByRole("button", { name: "USE Punch" })).toBeVisible();
  expect(
    await page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
      const pixels = canvas
        .getContext("2d")!
        .getImageData(0, 0, canvas.width, canvas.height).data;
      let white = 0;
      let color = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] !== pixels[i + 1] || pixels[i + 1] !== pixels[i + 2])
          color++;
        if (pixels[i] === 255 && pixels[i + 1] === 255 && pixels[i + 2] === 255)
          white++;
      }
      return { color, eyes: white > 100 };
    }),
  ).toEqual({ color: 0, eyes: true });
  await page.screenshot({ path: info.outputPath("lights-out.png") });
  await expect(page.locator("main")).toHaveAttribute("data-blackout", "false", {
    timeout: 8500,
  });
  await expect.poll(() => pixel(page, 130, 200)).not.toEqual([0, 0, 0]);
});

test("Floor Betrayal paints its warning, opens the tile and safely restores it", async ({
  page,
}, info) => {
  test.skip(
    !dev || info.project.name !== "desktop",
    "Desktop developer fixture",
  );
  const card = await open(page, "floor-gap");
  await expect(card).toHaveAttribute("data-phase", "WARNING");
  await expect(card).toContainText("East floor");
  await expect.poll(() => pixel(page, 848, 454)).toEqual([255, 215, 101]);
  await page.screenshot({ path: info.outputPath("floor-warning.png") });
  await expect(card).toHaveAttribute("data-phase", "ACTIVE");
  await expect.poll(() => pixel(page, 848, 454)).not.toEqual([255, 215, 101]);
  const openPixel = await pixel(page, 848, 454);
  await page.screenshot({ path: info.outputPath("floor-open.png") });
  await expect(card).toHaveAttribute("data-phase", "RECOVERY", {
    timeout: 7500,
  });
  await expect(card).toContainText("All clear");
  await expect.poll(() => pixel(page, 848, 454)).not.toEqual(openPixel);
});

test("Floor Lottery marks the floor before lava eliminates Blue and reset rewinds the warning", async ({
  page,
}, info) => {
  test.skip(
    !dev || info.project.name !== "landscape phone",
    "Landscape developer fixture",
  );
  const card = await open(page, "floor-lava");
  const blue = page.getByRole("button", { name: "Control Blue" });
  await expect(card).toHaveAttribute("data-phase", "WARNING");
  await expect(blue).toHaveAttribute("data-life", "ALIVE");
  await expect(card).toHaveAttribute("data-phase", "ACTIVE");
  await expect(blue).toHaveAttribute("data-life", "GHOST");
  await expect.poll(() => pixel(page, 848, 452)).toEqual([255, 200, 88]);
  await page.screenshot({ path: info.outputPath("floor-lottery.png") });
  await page.getByRole("button", { name: "Reset room" }).tap();
  await expect(card).toHaveAttribute("data-phase", "WARNING");
  await expect(blue).toHaveAttribute("data-life", "ALIVE");
});

test("Everybody Jump displays a shared cue, defuses on a synchronized trace and fails a staggered trace", async ({
  page,
}, info) => {
  test.skip(
    !dev || info.project.name !== "desktop",
    "Desktop scripted input fixture",
  );
  let card = await open(page, "jump-success");
  await expect(card).toContainText("Wait for the jump cue");
  await expect(card).toContainText("USE lock, squad bump, or Lights Out");
  await expect(card).toContainText("GO!");
  await expect(card).toContainText("Bomb defused!");
  await expect(page.getByLabel("Synchronized jumps")).toHaveText("4/4");
  await page.screenshot({
    path: info.outputPath("everybody-jump-success.png"),
  });

  card = await open(page, "jump-staggered");
  await expect(card).toContainText("GO!");
  await expect(page.getByLabel("Synchronized jumps")).toHaveText("1/4");
  await expect(card).toContainText("ABSOLUTE CHAOS!", { timeout: 8500 });
  await page.screenshot({
    path: info.outputPath("everybody-jump-failure.png"),
  });
});

test("the built sandbox omits scripted disaster drills", async ({ page }) => {
  test.skip(dev, "Built app only");
  await page.goto("/?drill=jump-success");
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.getByLabel("Local developer drill")).toHaveCount(0);
  await expect(page.getByLabel("Disaster and challenge")).toHaveCount(0);
});
