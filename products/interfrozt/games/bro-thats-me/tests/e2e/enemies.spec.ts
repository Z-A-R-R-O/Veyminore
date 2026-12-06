import { expect, test, type Page } from "@playwright/test";

function pixels(page: Page, color: readonly number[]) {
  return page.locator("canvas").evaluate(
    (canvas: HTMLCanvasElement, color) => {
      const data = canvas
        .getContext("2d")!
        .getImageData(0, 0, canvas.width, canvas.height).data;
      let count = 0;
      for (let i = 0; i < data.length; i += 4)
        if (
          data[i] === color[0] &&
          data[i + 1] === color[1] &&
          data[i + 2] === color[2]
        )
          count++;
      return count;
    },
    [...color],
  );
}

const smol = [220, 124, 129];
const zoomie = [182, 132, 221];
const frozen = [143, 221, 246];
const red = [255, 67, 78];
const telegraph = [165, 42, 53];
const pip = [255, 241, 163];

test("dev arena renders Smol chase, Zoomie windup/dash, freeze, hazard death and blackout eyes", async ({
  page,
}, info) => {
  test.skip(!process.env.BTM_DEV_FIXTURES || info.project.name !== "desktop");
  const shot = (name: string) =>
    page.screenshot({ path: info.outputPath(`${name}.png`) });
  await page.goto("/?drill=enemy-smol");
  await expect.poll(() => pixels(page, smol)).toBeGreaterThan(100);
  await shot("smol-chase");

  await page.goto("/?drill=enemy-zoomie");
  await expect.poll(() => pixels(page, telegraph)).toBeGreaterThan(180);
  await shot("zoomie-telegraph");
  await expect
    .poll(() => pixels(page, telegraph), {
      intervals: [30, 30, 40, 45],
      timeout: 2500,
    })
    .toBeGreaterThan(625);
  await shot("zoomie-dash");

  await page.goto("/?drill=enemy-freeze");
  await expect(page.getByLabel("Your power")).toContainText("Chill Bro");
  await page.keyboard.press("j");
  await expect.poll(() => pixels(page, frozen)).toBeGreaterThan(120);
  await shot("frozen-zoomie");
  await expect.poll(() => pixels(page, zoomie)).toBeGreaterThan(120);

  await page.goto("/?drill=enemy-lava");
  await expect.poll(() => pixels(page, smol)).toBeGreaterThan(100);
  await page.keyboard.press("j");
  await expect.poll(() => pixels(page, smol)).toBe(0);
  await shot("enemy-lava-death");

  await page.goto("/?drill=enemy-dark");
  await expect(page.locator("main")).toHaveAttribute("data-blackout", "true");
  await expect.poll(() => pixels(page, red)).toBeGreaterThan(50);
  expect(await pixels(page, smol)).toBe(0);
  await shot("enemy-blackout-eyes");
});

for (const scenario of ["ordinary", "combat"] as const) {
  test(`two independent browsers verify enemy ${scenario}`, async ({
    browser,
    baseURL,
  }, info) => {
    test.skip(
      process.env.BTM_ENEMY_E2E !== scenario || info.project.name !== "desktop",
    );
    test.setTimeout(50_000);
    const contexts = await Promise.all([
      browser.newContext({ baseURL }),
      browser.newContext({ baseURL }),
    ]);
    try {
      const [a, b] = await Promise.all(
        contexts.map((context) => context.newPage()),
      );
      await Promise.all([a.goto("/?rooms"), b.goto("/?rooms")]);
      await a.getByRole("button", { name: "Create Room" }).click();
      await expect(a.getByLabel("Invite code")).toHaveText(/^[A-Z2-9]{6}$/);
      await b
        .getByLabel("Room code", { exact: true })
        .fill((await a.getByLabel("Invite code").innerText()).trim());
      await b.getByRole("button", { name: "Join Room" }).click();
      await expect(b.getByLabel("Invite code")).toBeVisible();
      if (scenario === "ordinary") {
        await a.getByLabel("Mode", { exact: true }).selectOption("sparring");
        await a
          .getByLabel("Difficulty", { exact: true })
          .selectOption("cooked");
      }
      await Promise.all(
        [a, b].map((page) =>
          page.getByRole("button", { name: "Ready", exact: true }).click(),
        ),
      );
      if (scenario === "ordinary") {
        await expect(a.getByLabel("Disaster and challenge")).toContainText(
          "Enemy Invasion",
          { timeout: 25_000 },
        );
        await expect(b.getByLabel("Disaster and challenge")).toHaveAttribute(
          "data-phase",
          "WARNING",
        );
        await a.screenshot({ path: info.outputPath("invasion-warning.png") });
        await expect.poll(() => pixels(b, zoomie)).toBeGreaterThan(100);
        await expect.poll(() => pixels(a, smol)).toBeGreaterThan(100);
        await b.screenshot({ path: info.outputPath("invasion-live.png") });
      } else {
        await expect.poll(() => pixels(a, pip)).toBeGreaterThan(30);
        await a.screenshot({ path: info.outputPath("smol-two-pips.png") });
        await a.keyboard.press("j");
        await expect
          .poll(() => pixels(a, pip), { intervals: [20, 20, 25] })
          .toBeLessThan(32);
        expect(await pixels(a, pip)).toBeGreaterThan(0);
        await a.screenshot({ path: info.outputPath("smol-one-pip.png") });
        await b.keyboard.press("j");
        await expect.poll(() => pixels(b, pip)).toBe(0);
        await expect.poll(() => pixels(a, pip)).toBe(0);
        await b.screenshot({
          path: info.outputPath("two-clients-smol-defeat.png"),
        });
      }
    } finally {
      await Promise.all(contexts.map((context) => context.close()));
    }
  });
}
