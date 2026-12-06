import { expect, test, type Page } from "@playwright/test";

const colors = (page: Page) =>
  page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
    const { width, height } = canvas;
    const ctx = canvas.getContext("2d")!;
    const data = ctx.getImageData(0, 0, width, height).data;
    let eyes = 0;
    let backdrop = 0;
    for (let offset = 0; offset < data.length; offset += 4) {
      const [r, g, b] = [data[offset], data[offset + 1], data[offset + 2]];
      if (r === 255 && g === 255 && b === 255) eyes++;
      if (r === 189 && g === 223 && b === 214) backdrop++;
    }
    return { eyes, backdrop };
  });

test("two private clients see eyes-only blackout and reconnect without a terrain flash", async ({
  browser,
  baseURL,
}, info) => {
  test.skip(
    !process.env.BTM_DISASTER_E2E ||
      process.env.BTM_DISASTER_KIND === "gap" ||
      info.project.name !== "desktop",
    "Uses the operator-side disaster fixture",
  );
  const contexts = await Promise.all([
    browser.newContext({ baseURL }),
    browser.newContext({ baseURL }),
  ]);
  const [a, b] = await Promise.all(
    contexts.map((context) => context.newPage()),
  );
  try {
    await Promise.all([a.goto("/?rooms"), b.goto("/?rooms")]);
    await a.getByRole("button", { name: "Create Room" }).click();
    const roomCode = await a.getByLabel("Invite code").innerText();
    await b.getByLabel("Room code", { exact: true }).fill(roomCode.trim());
    await b.getByRole("button", { name: "Join Room" }).click();
    await expect(b.getByLabel("Players")).toContainText("Green (you)");
    await a.getByRole("button", { name: "Ready", exact: true }).click();
    await b.getByRole("button", { name: "Ready", exact: true }).click();
    const warnings = [a, b].map(async (page) => {
      await expect(page.getByLabel("Disaster and challenge")).toHaveAttribute(
        "data-phase",
        "WARNING",
      );
      return performance.now();
    });
    const warningReceipts = await Promise.all(warnings);
    const receipts = await Promise.all(
      [a, b].map(async (page) => {
        await expect(page.getByLabel("Disaster and challenge")).toHaveAttribute(
          "data-phase",
          "ACTIVE",
        );
        return performance.now();
      }),
    );
    for (const page of [a, b]) {
      await expect
        .poll(async () => (await colors(page)).eyes)
        .toBeGreaterThan(80);
      expect((await colors(page)).backdrop).toBe(0);
      await expect(page.getByRole("button", { name: "Jump" })).toBeVisible();
    }
    await expect(b.getByLabel("Your power")).toContainText("Banana");
    await Promise.all([
      a.screenshot({ path: info.outputPath("gold-blackout.png") }),
      b.screenshot({ path: info.outputPath("green-blackout.png") }),
    ]);

    const resumedAt = performance.now();
    await b.addInitScript(() => {
      const flashes = { frames: 0, normalTerrain: 0 };
      Object.assign(window, { blackoutReconnectProbe: flashes });
      const observe = () => {
        const canvas = document.querySelector("canvas");
        if (canvas?.height) {
          const probe = canvas.getContext("2d")?.getImageData(4, 4, 1, 1).data;
          if (probe) {
            flashes.frames++;
            if (probe[0] === 189 && probe[1] === 223 && probe[2] === 214)
              flashes.normalTerrain++;
          }
        }
        requestAnimationFrame(observe);
      };
      requestAnimationFrame(observe);
    });
    await b.reload();
    await expect(a.getByLabel("Players")).toContainText("Green · Reconnecting");
    await b.getByRole("button", { name: "Reconnect" }).click();
    await expect(b.getByLabel("Players")).toContainText("Green (you)");
    await expect(b.getByLabel("Disaster and challenge")).toHaveAttribute(
      "data-phase",
      "ACTIVE",
    );
    await expect.poll(async () => (await colors(b)).eyes).toBeGreaterThan(80);
    const painted = await b.evaluate(
      () =>
        (
          window as Window & {
            blackoutReconnectProbe?: { frames: number; normalTerrain: number };
          }
        ).blackoutReconnectProbe,
    );
    if (!painted) throw new Error("Reconnect canvas probe missing");
    expect(painted.frames).toBeGreaterThan(0);
    expect(painted.normalTerrain).toBe(0);
    const reconnectMs = performance.now() - resumedAt;
    await expect(b.getByLabel("Your power")).toContainText("Banana");
    await a.keyboard.down("ArrowLeft");
    await expect(a.getByLabel("Disaster and challenge")).toHaveAttribute(
      "data-phase",
      "RECOVERY",
    );
    await a.keyboard.up("ArrowLeft");
    await expect
      .poll(async () => (await colors(a)).backdrop)
      .toBeGreaterThan(100);
    const correction = await a.evaluate(() => {
      const metrics = (
        window as Window & { btmNetMetrics?: { corrections: number[] } }
      ).btmNetMetrics;
      return metrics?.corrections ?? [];
    });
    const sorted = correction.slice().sort((x, y) => x - y);
    const p95 = sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)];
    console.log(
      "BTM-007 browser",
      JSON.stringify({
        rtt: Number(process.env.BTM_DISASTER_RTT ?? 0),
        warningReceiptSkewMs: Math.abs(warningReceipts[1] - warningReceipts[0]),
        activationReceiptSkewMs: Math.abs(receipts[1] - receipts[0]),
        reconnectMs,
        correctionCount: sorted.length,
        correctionP95: p95,
        correctionMax: sorted.at(-1),
        cleanReconnectFrames: painted.frames,
      }),
    );
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});

test("private room browsers reconcile a falling player when the collider opens", async ({
  browser,
  baseURL,
}, info) => {
  test.skip(
    !process.env.BTM_DISASTER_E2E ||
      process.env.BTM_DISASTER_KIND !== "gap" ||
      info.project.name !== "desktop",
    "Uses the operator-side gap fixture",
  );
  const contexts = await Promise.all([
    browser.newContext({ baseURL }),
    browser.newContext({ baseURL }),
  ]);
  const [a, b] = await Promise.all(
    contexts.map((context) => context.newPage()),
  );
  try {
    await Promise.all([a.goto("/?rooms"), b.goto("/?rooms")]);
    await a.getByRole("button", { name: "Create Room" }).click();
    const code = await a.getByLabel("Invite code").innerText();
    await b.getByLabel("Room code", { exact: true }).fill(code.trim());
    await b.getByRole("button", { name: "Join Room" }).click();
    await expect(b.getByLabel("Players")).toContainText("Green (you)");
    await a.getByRole("button", { name: "Ready", exact: true }).click();
    await b.getByRole("button", { name: "Ready", exact: true }).click();
    const warning = b.getByLabel("Disaster and challenge");
    await expect(warning).toHaveAttribute("data-phase", "WARNING");
    await expect(warning).toContainText("East floor");
    const start = await b.evaluate(
      () =>
        (
          window as Window & {
            btmNetMetrics?: { corrections: number[] };
          }
        ).btmNetMetrics?.corrections.length ?? 0,
    );
    await expect(warning).toHaveAttribute("data-phase", "ACTIVE");
    await expect(a.getByLabel("Disaster and challenge")).toHaveAttribute(
      "data-phase",
      "ACTIVE",
    );
    await expect(b.getByRole("button", { name: "Ghost down" })).toBeVisible();
    await b.screenshot({ path: info.outputPath("east-gap-ghost.png") });
    await expect(warning).toHaveAttribute("data-phase", "RECOVERY");
    const correction = await b.evaluate(
      (offset) =>
        (
          window as Window & {
            btmNetMetrics?: { corrections: number[] };
          }
        ).btmNetMetrics?.corrections.slice(offset) ?? [],
      start,
    );
    expect(correction.length).toBeGreaterThan(0);
    const sorted = correction.sort((x, y) => x - y);
    console.log(
      "BTM-007 gap prediction",
      JSON.stringify({
        rtt: Number(process.env.BTM_DISASTER_RTT ?? 0),
        samples: sorted.length,
        p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
        max: sorted.at(-1),
        above85: sorted.filter((distance) => distance > 85).length,
      }),
    );
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});
