import { expect, test } from "@playwright/test";
import { room } from "../../src/domain/room";

test("loads the full painted fixed room in the viewport", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "BRO, THAT’S ME!" }),
  ).toBeVisible();
  await expect(page.getByText("THE BOX")).toBeVisible();

  const canvas = page.locator("canvas");
  await expect(canvas).toHaveCount(1);
  const samples = room.cast.map(({ x, feet, color }) => ({
    x,
    y: feet - 19,
    rgba: [color >> 16, (color >> 8) & 255, color & 255, 255],
  }));
  await expect
    .poll(() =>
      canvas.evaluate((node: HTMLCanvasElement, points) => {
        const context = node.getContext("2d")!;
        return points.map(({ x, y }) =>
          Array.from(context.getImageData(x, y, 1, 1).data),
        );
      }, samples),
    )
    .toEqual(samples.map(({ rgba }) => rgba));

  const bounds = (await canvas.boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(bounds.width / bounds.height).toBeCloseTo(16 / 9, 2);
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height);
  expect(errors).toEqual([]);
  const path = test.info().outputPath("local-room.png");
  await page.screenshot({ path });
  await test.info().attach("local-room", {
    path,
    contentType: "image/png",
  });
});
