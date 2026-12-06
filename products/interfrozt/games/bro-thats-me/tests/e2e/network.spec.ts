import { expect, test, type Page } from "@playwright/test";

async function center(page: Page, rgb: number[]) {
  return page.locator("canvas").evaluate((canvas: HTMLCanvasElement, rgb) => {
    const { width, height } = canvas;
    const data = canvas
      .getContext("2d")!
      .getImageData(0, 0, width, height).data;
    let total = 0;
    let x = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (
        data[i] === rgb[0] &&
        data[i + 1] === rgb[1] &&
        data[i + 2] === rgb[2]
      ) {
        total++;
        x += (i / 4) % width;
      }
    }
    return total > 100 ? x / total : -1;
  }, rgb);
}

test("independent browser contexts control Gold and Green in one authoritative room", async ({
  browser,
}, info) => {
  test.skip(
    !process.env.BTM_NETWORK_E2E || info.project.name !== "desktop",
    "Dedicated network server run",
  );
  const contexts = await Promise.all([
    browser.newContext(),
    browser.newContext(),
  ]);
  const [a, b] = await Promise.all(
    contexts.map((context) => context.newPage()),
  );
  try {
    const captures: Buffer[][] = [[], []];
    for (const [id, page] of [a, b].entries()) {
      page.on("websocket", (socket) =>
        socket.on("framereceived", ({ payload }) => {
          if (Buffer.isBuffer(payload)) captures[id].push(payload);
        }),
      );
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.goto("http://127.0.0.1:4175/?network");
      await page.getByRole("button", { name: "Connect", exact: true }).click();
      await expect(
        page.getByText(id ? "You: Green" : "You: Gold"),
      ).toBeVisible();
    }
    const gold = [250, 189, 73];
    const green = [145, 215, 143];
    await expect.poll(() => center(a, gold)).toBeGreaterThan(600);
    await expect.poll(() => center(a, green)).toBeGreaterThan(730);
    const origin = await center(a, gold);
    await a.keyboard.down("ArrowLeft");
    await expect.poll(() => center(b, gold)).toBeLessThan(origin - 28);
    await a.keyboard.up("ArrowLeft");
    const originGreen = await center(b, green);
    await b.keyboard.down("ArrowRight");
    await expect.poll(() => center(a, green)).toBeGreaterThan(originGreen + 25);
    await b.keyboard.up("ArrowRight");

    await expect
      .poll(async () =>
        Math.abs((await center(a, green)) - (await center(b, green))),
      )
      .toBeLessThan(7);
    await a.screenshot({ path: info.outputPath("client-gold.png") });
    await b.screenshot({ path: info.outputPath("client-green.png") });
    for (const raw of captures) {
      expect(raw.some((frame) => frame.includes(Buffer.from("world")))).toBe(
        true,
      );
      expect(raw.some((frame) => frame.includes(Buffer.from("owner")))).toBe(
        true,
      );
      expect(
        raw
          .filter((frame) => frame.includes(Buffer.from("world")))
          .every(
            (frame) =>
              !frame.includes(Buffer.from("energy")) &&
              !frame.includes(Buffer.from("seed")),
          ),
      ).toBe(true);
    }
    if (process.env.BTM_DEV_FIXTURES) {
      const metrics = await a.evaluate(
        () =>
          (
            window as Window & {
              btmNetMetrics?: {
                acknowledgements: number[];
                corrections: number[];
              };
            }
          ).btmNetMetrics,
      );
      expect(metrics?.acknowledgements.length).toBeGreaterThan(0);
      expect(metrics?.corrections.length).toBeGreaterThan(0);
      console.log("Browser prediction probe", JSON.stringify(metrics));
    }
    await a.getByRole("button", { name: "Disconnect", exact: true }).click();
    await a.getByRole("button", { name: "Reconnect", exact: true }).click();
    await expect(a.getByText("You: Gold")).toBeVisible();
    await expect(a.getByLabel("Network status")).toHaveText("Connected");
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});
