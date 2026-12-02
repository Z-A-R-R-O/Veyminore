import { test, expect } from "@playwright/test";
import { randomUUID, createHash } from "node:crypto";
import { openWalletLedger } from "../../server/economy/wallet.mjs";
import { validateSnapshot } from "../../server/account/cloud.mjs";
import { guest } from "../../src/storage/profile";

test("account daily: two devices, server date, lost response recovery and guest save isolation", async ({
  browser,
}) => {
  test.setTimeout(180000);
  const w = openWalletLedger(":memory:", {
    now: () => Date.parse("2026-12-02T23:59:00Z"),
  });
  const profile = JSON.stringify({
    ...guest(),
    name: "Keeper",
    gems: 20,
    gemGiftClaimed: true,
    welcomeClaimed: true,
  });
  const backup = validateSnapshot({
    schemaVersion: 1,
    gameId: "arowgo",
    trust: "unverified-local",
    entries: [{ key: "arowgo.profile.v1", raw: profile }],
  });
  const manifest = {
    accountId: "ABC",
    approvalId: randomUUID(),
    backupHash: createHash("sha256")
      .update(JSON.stringify(backup))
      .digest("hex"),
    coins: 100,
    gems: 20,
    cleared: [],
    owned: ["classic"],
    gemGiftClaimed: true,
    welcomeClaimed: true,
  };
  w.importReviewedLegacy("ABC", manifest.approvalId, manifest, backup);
  const level = w.dailyStart("ABC", randomUUID()).level;
  const contexts = [];
  let loseResponse = true;
  try {
    for (let i = 0; i < 2; i++) {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        reducedMotion: "reduce",
      });
      contexts.push(context);
      await context.route("**/api/arowgo/v1/account/**", async (route) => {
        if (route.request().url().endsWith("/session"))
          return route.fulfill({
            json: {
              schemaVersion: 1,
              account: {
                id: "ABC",
                kind: "linked",
                providers: ["google"],
                revision: 0,
              },
              csrfToken: "a".repeat(32),
              expiresAt: "2050-01-01T00:00:00Z",
            },
          });
        const b = route.request().postDataJSON();
        try {
          let result;
          if (b.action === "wallet")
            result = { ...w.overview("ABC"), transactions: w.history("ABC") };
          else if (b.action === "daily-start")
            result = w.dailyStart("ABC", b.operationId);
          else if (b.action === "daily-complete") {
            result = w.dailyComplete("ABC", b.operationId, b.date, b.moves);
            if (loseResponse) {
              loseResponse = false;
              return route.abort();
            }
          } else throw Error("invalid-action");
          return route.fulfill({ json: result });
        } catch (e) {
          return route.fulfill({ status: 409, json: { error: e.message } });
        }
      });
      const page = await context.newPage();
      await page.clock.setFixedTime(new Date("2040-04-10T12:00:00Z"));
      await page.goto("http://127.0.0.1:4173/");
      await page.evaluate((profile) => {
        localStorage.setItem("arowgo.economy.binding.v1", "ABC");
        localStorage.setItem(
          "arowgo.economy.ABC.save.arowgo.profile.v1",
          profile,
        );
        localStorage.setItem(
          "arowgo.economy.ABC.save.arowgo.tutorial.snake.v2",
          "seen",
        );
        localStorage.setItem("arowgo.profile.v1", profile);
      }, profile);
      await page.goto("http://127.0.0.1:4173/#daily");
      await page.reload();
      await expect(
        page.getByRole("heading", { name: /Daily.*Dec 2, 2026.*UTC/ }),
      ).toBeVisible({ timeout: 30000 });
      for (const id of level.solution) {
        const arrow = page.getByRole("button", {
          name: `Slide arrow ${id}`,
          exact: true,
        });
        await arrow.focus();
        await page.keyboard.press("Enter");
        await expect(arrow).toHaveCount(0);
        await page.waitForTimeout(400);
      }
      if (i === 0) {
        await expect(
          page.getByRole("button", { name: "Retry saving reward" }),
        ).toBeVisible({ timeout: 30000 });
        expect(w.get("ABC")).toMatchObject({ coins: 150, gems: 25 });
        await page.reload();
        await expect(page.locator(".daily-prize-reveal")).toContainText("+50");
      } else {
        await expect(
          page.getByText("Streak preserved", { exact: true }),
        ).toBeVisible({ timeout: 30000 });
        await expect(page.locator(".daily-prize-reveal")).toHaveCount(0);
      }
      expect(
        await page.evaluate(() => localStorage.getItem("arowgo.profile.v1")),
      ).toBe(profile);
      expect(w.get("ABC")).toMatchObject({ coins: 150, gems: 25 });
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              Object.keys(localStorage).filter((k) =>
                k.includes(".daily-completion."),
              ).length,
          ),
        )
        .toBe(0);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    expect(
      w.history("ABC").filter((r) => r.reason.startsWith("daily:")),
    ).toHaveLength(1);
  } finally {
    for (const c of contexts) await c.close();
    w.close();
  }
});
