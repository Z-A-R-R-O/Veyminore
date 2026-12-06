import { expect, test } from "@playwright/test";

test("keyboard Punch spends energy on a miss, holding Use does not repeat, and reset refills", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "Desktop keyboard path");
  await page.goto("/");
  const energy = page.getByLabel("Punch energy");
  await expect(energy).toHaveAttribute("value", "100");
  await page.keyboard.down("j");
  await expect(energy).toHaveAttribute("value", "80");
  await page.waitForTimeout(500);
  await expect(energy).toHaveAttribute("value", "80");
  await page.keyboard.up("j");
  await page.getByRole("button", { name: "Reset room" }).click();
  await expect(energy).toHaveAttribute("value", "100");
});
