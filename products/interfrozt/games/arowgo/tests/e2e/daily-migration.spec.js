import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { guest } from "../../src/storage/profile";
test("daily migration review exports net currency once and preserves source history", async ({
  page,
}) => {
  const h = {
    lastCompletedDate: "2026-12-02",
    currentStreak: 2,
    maxStreak: 2,
    completedDates: ["2026-12-01", "2026-12-02"],
  };
  const profile = JSON.stringify({
    ...guest(),
    gems: 7,
    spent: 40,
    dailyProgress: h,
  });
  const legacy = JSON.stringify(h);
  await page.addInitScript(
    ({ profile, legacy }) => {
      if (!localStorage.getItem("arowgo.profile.v1")) {
        localStorage.setItem("arowgo.profile.v1", profile);
        localStorage.setItem("arowgo.daily.v1", legacy);
      }
    },
    { profile, legacy },
  );
  await page.route("**/api/arowgo/v1/account/**", (route) =>
    route.fulfill({
      json: route.request().url().endsWith("/session")
        ? {
            schemaVersion: 1,
            account: {
              id: "ABC",
              kind: "linked",
              providers: ["google"],
              revision: 0,
            },
            csrfToken: "a".repeat(32),
            expiresAt: "2030-01-01T00:00:00Z",
          }
        : { migration: null },
    }),
  );
  await page.goto("http://localhost:4173/economy.html");
  await expect(page.locator("#summary")).toContainText("60 coins", {
    timeout: 30000,
  });
  await expect(page.locator("#summary")).toContainText("7 gems");
  await expect(
    page.getByRole("button", { name: "Use reviewed account wallet" }),
  ).toBeDisabled();
  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download migration review" }).click();
  const download = await downloadEvent;
  const packet = JSON.parse(await readFile(await download.path(), "utf8"));
  expect(packet.manifest).toMatchObject({ coins: 60, gems: 7 });
  expect(packet.backup.entries).toContainEqual({
    key: "arowgo.daily.v1",
    raw: legacy,
  });
  expect(
    await page.evaluate(() => localStorage.getItem("arowgo.profile.v1")),
  ).toBe(profile);
  expect(
    await page.evaluate(() =>
      localStorage.getItem("arowgo.economy.binding.v1"),
    ),
  ).toBeNull();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
