import { test, expect, type Page } from "@playwright/test";
async function setup(page: Page) {
  await page.clock.setFixedTime(new Date("2026-12-02T23:59:30"));
  await page.addInitScript(() =>
    localStorage.setItem("arowgo.tutorial.snake.v2", "seen"),
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/#home");
  await expect(
    page.getByRole("region", { name: "Daily challenge" }),
  ).toBeVisible();
}
async function start(page: Page) {
  await page
    .getByRole("region", { name: "Daily challenge" })
    .getByRole("button")
    .click();
}
async function solveDaily(page: Page, date: string) {
  const order: string[] = await page.evaluate(async (date) => {
    const d = "/src/storage/daily.ts",
      r = "/src/domain/rules.ts";
    const { getDailyLevel } = await import(d),
      { solve } = await import(r);
    return solve(getDailyLevel(date));
  }, date);
  for (const id of order) {
    const arrow = page.getByRole("button", {
      name: `Slide arrow ${id}`,
      exact: true,
    });
    await arrow.focus();
    await page.keyboard.press("Enter");
    await expect(arrow).toHaveCount(0);
    await page.waitForTimeout(400);
  }
}
const profile = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("arowgo.profile.v1")!));
test("midnight preserves active challenge and new entry loads new date; receipt survives rerenders", async ({
  page,
}) => {
  await setup(page);
  await start(page);
  await page.clock.setFixedTime(new Date("2026-12-03T00:01:00"));
  await solveDaily(page, "2026-12-02");
  await expect(page.locator(".daily-prize-reveal")).toContainText("+50");
  await expect(page.locator(".daily-prize-reveal")).toContainText("+5");
  await page.waitForTimeout(1200);
  expect((await profile(page)).dailyProgress.completedDates).toEqual([
    "2026-12-02",
  ]);
  expect((await profile(page)).gems).toBe(5);
  await page.getByRole("button", { name: "Main menu", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Daily challenge" }),
  ).toContainText("Dec 3, 2026");
  await start(page);
  await solveDaily(page, "2026-12-03");
  expect((await profile(page)).gems).toBe(10);
  expect((await profile(page)).dailyProgress.currentStreak).toBe(2);
  await page.reload();
  await expect(page.getByRole("heading", { name: /Daily/ })).toBeVisible();
  expect((await profile(page)).gems).toBe(10);
  await expect(page.locator(".daily-prize-reveal")).toHaveCount(0);
});
test("completed board recovers a failed reward write via retry without duplicate payout", async ({
  page,
}) => {
  await setup(page);
  await start(page);
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === "arowgo.profile.v1" && !(window as any).rewardFailed) {
        (window as any).rewardFailed = true;
        throw new DOMException("quota", "QuotaExceededError");
      }
      original.call(this, k, v);
    };
  });
  await solveDaily(page, "2026-12-02");
  await page.getByRole("button", { name: "Retry saving reward" }).click();
  await expect(page.locator(".daily-prize-reveal")).toContainText("+5");
  expect((await profile(page)).gems).toBe(5);
  await page.reload();
  await expect(page.getByRole("heading", { name: /Daily/ })).toBeVisible();
  expect((await profile(page)).gems).toBe(5);
});
test("two tabs completing the same challenge commit exactly one reward", async ({
  page,
  context,
}) => {
  await setup(page);
  await start(page);
  const other = await context.newPage();
  await setup(other);
  await start(other);
  await Promise.all([
    solveDaily(page, "2026-12-02"),
    solveDaily(other, "2026-12-02"),
  ]);
  await expect.poll(async () => (await profile(page)).gems).toBe(5);
  expect((await profile(other)).dailyProgress.completedDates).toHaveLength(1);
  await other.close();
});

test("reload on the next day recovers a completed prior-day board without paying twice", async ({
  page,
}) => {
  await setup(page);
  await start(page);
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === "arowgo.profile.v1") throw Error("interrupted");
      original.call(this, k, v);
    };
  });
  await solveDaily(page, "2026-12-02");
  await expect(
    page.getByRole("button", { name: "Retry saving reward" }),
  ).toBeVisible();
  await page.clock.setFixedTime(new Date("2026-12-03T09:00:00"));
  await page.reload();
  await expect.poll(async () => (await profile(page))?.gems).toBe(5);
  expect((await profile(page)).dailyProgress.completedDates).toEqual([
    "2026-12-02",
  ]);
  await page.reload();
  await expect(page.getByRole("heading", { name: /Daily/ })).toBeVisible();
  expect((await profile(page)).gems).toBe(5);
});
