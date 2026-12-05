import { expect, test } from "@playwright/test";

test.skip(
  !process.env.BTM_DEV_FIXTURES,
  "Drills are available in the developer sandbox",
);

test("a deterministic trade locks both local fighters and a stack drill shows impact", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "Desktop developer-drill path");
  await page.goto("/?drill=trade");
  const drill = page.getByRole("combobox", { name: "Local developer drill" });
  await expect(drill).toHaveValue("trade");
  await page.keyboard.press("j");
  await expect(page.getByText("USE LOCKED")).toBeVisible();
  await page.getByRole("button", { name: "Control Green" }).click();
  await expect(page.getByLabel("Punch energy")).toHaveAttribute("value", "80");
  await expect(page.getByText("USE LOCKED")).toBeVisible();

  await drill.selectOption("stack");
  await page
    .locator("canvas")
    .last()
    .click({ position: { x: 300, y: 120 } });
  await expect(
    page.getByRole("button", { name: "Control Gold" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("j");
  await expect(page.getByText("USE LOCKED")).toBeVisible();
  await page.screenshot({ path: info.outputPath("stack-impact.png") });
});

test("lava creates a ghost with up and down pads, then the wipe drill ends immediately", async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== "landscape phone",
    "Landscape developer-drill path",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?drill=lava");
  await expect(page.locator("canvas")).toBeVisible();
  const touch = await page.context().newCDPSession(page);
  async function startTouch(button: ReturnType<typeof page.getByRole>) {
    const rect = (await button.boundingBox())!;
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [
        { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 },
      ],
    });
  }
  const endTouch = () =>
    touch.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });

  await startTouch(page.getByRole("button", { name: "Move left" }));
  await expect(
    page.getByRole("button", { name: "Control Gold" }),
  ).toHaveAttribute("data-life", "GHOST");
  await endTouch();
  await expect(page.getByRole("button", { name: "USE Punch" })).toHaveCount(0);
  const down = page.getByRole("button", { name: "Ghost down" });
  const up = page.getByRole("button", { name: "Ghost up" });
  await expect(down).toBeEnabled();
  await expect(up).toBeEnabled();

  async function hold(button: typeof up) {
    await startTouch(button);
    await page.waitForTimeout(400);
    await endTouch();
  }
  const crop = () =>
    page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
      const ctx = canvas.getContext("2d")!;
      const bytes = ctx.getImageData(255, 285, 90, 160).data;
      // The translucent off-white ghost changes the amount of bright paint in the crop.
      let bright = 0;
      for (let i = 0; i < bytes.length; i += 4)
        if (bytes[i] > 225 && bytes[i + 1] > 235 && bytes[i + 2] > 225)
          bright++;
      return bright;
    });
  await page.waitForTimeout(240);
  const before = await crop();
  await hold(up);
  await expect.poll(crop).toBeGreaterThan(before + 200);
  await page.screenshot({ path: info.outputPath("landscape-ghost.png") });
  const above = await crop();
  await hold(down);
  await expect.poll(crop).toBeLessThan(above - 200);
  await touch.detach();

  const drill = page.getByRole("combobox", { name: "Local developer drill" });
  await drill.selectOption("wipe");
  await expect(
    page.getByRole("heading", { name: "SQUAD WIPED!" }),
  ).toBeVisible();
  await expect(page.locator('button[data-life="GHOST"]')).toHaveCount(4);
  await page.screenshot({ path: info.outputPath("cooperative-defeat.png") });
  await drill.selectOption("free");
  await expect(page.getByRole("heading", { name: "SQUAD WIPED!" })).toHaveCount(
    0,
  );
  await expect(page.getByLabel("Punch energy")).toHaveAttribute("value", "100");
});
