import { expect, test, type Page } from "@playwright/test";

const dev = Boolean(process.env.BTM_DEV_FIXTURES);

async function openDrill(page: Page, drill: string) {
  await page.goto(`/?drill=${drill}`);
  await expect(page.locator("canvas")).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: "Local developer drill" }),
  ).toHaveValue(drill);
}

test("built game shows the shared timer and excludes developer drills", async ({
  page,
}) => {
  test.skip(dev, "Production surface check");
  await page.goto("/?drill=mega");
  await expect(page.getByLabel("Next power countdown")).toContainText(
    "NEXT POWER",
  );
  await expect(page.getByRole("button", { name: "USE Punch" })).toBeVisible();
  await expect(page.getByLabel("Local developer drill")).toHaveCount(0);
  await expect(page.getByLabel("Your power")).toHaveCount(0);
});

test("assigns four private powers and shows only the current character's slot", async ({
  page,
}, info) => {
  test.skip(
    !dev || info.project.name !== "desktop",
    "Desktop developer fixture",
  );
  await openDrill(page, "power-batch");
  const card = page.getByLabel("Your power");
  const names = new Set<string>();
  for (const character of ["Gold", "Green", "Pink", "Blue"]) {
    await page.getByRole("button", { name: `Control ${character}` }).click();
    await expect(card).toHaveCount(1);
    const buttonLabel = await page
      .getByRole("button", {
        name: /^USE (Mega|Group|Rocket|Banana|Wrong|Chill|Not Today|Everybody)/,
      })
      .getAttribute("aria-label");
    expect(buttonLabel).toBeTruthy();
    names.add(buttonLabel!);
    if (character === "Gold") {
      await page.screenshot({ path: info.outputPath("private-power-hud.png") });
    }
    expect(await page.getByRole("status").count()).toBe(0);
  }
  expect(names.size).toBe(4);
  await expect(page.getByLabel("Next power countdown")).toContainText(
    "NEXT POWER",
  );
});

test("manual Mega Punch shows impact, restores Punch and advertises a deliberate empty swing", async ({
  page,
}, info) => {
  test.skip(
    !dev || info.project.name !== "desktop",
    "Desktop developer fixture",
  );
  await openDrill(page, "mega");
  await expect(page.getByLabel("Your power")).toContainText("Face a target");
  await page.keyboard.press("j");
  await expect(page.getByRole("status")).toHaveText("Mega Punch");
  await expect(page.getByRole("button", { name: "USE Punch" })).toBeVisible();
  await expect(page.getByLabel("Punch energy")).toHaveAttribute("value", "100");
  await page.screenshot({ path: info.outputPath("mega-punch.png") });

  await openDrill(page, "mega-miss");
  await page.keyboard.press("j");
  await expect(page.getByRole("status")).toHaveText("Mega Punch · Empty swing");
  await page.screenshot({ path: info.outputPath("mega-smart-waste.png") });
});

test("Group Hug activates by touch in landscape and immediately returns USE to Punch", async ({
  page,
}, info) => {
  test.skip(
    !dev || info.project.name !== "landscape phone",
    "Landscape touch fixture",
  );
  await openDrill(page, "hug");
  await page.getByRole("button", { name: "USE Group Hug" }).tap();
  await expect(page.getByRole("status")).toHaveText("Group Hug");
  await expect(page.getByRole("button", { name: "USE Punch" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("group-hug.png") });
});

test("Rocket auto-activates with zero energy, and the expiry-tick input wins in the scripted drill", async ({
  page,
}, info) => {
  test.skip(
    !dev || info.project.name !== "desktop",
    "Desktop developer fixture",
  );
  await openDrill(page, "power-exhausted");
  await expect(page.getByLabel("Your power")).toHaveAttribute(
    "data-urgent",
    "true",
  );
  await expect(page.getByLabel("Punch energy")).toHaveAttribute("value", "0");
  await page.keyboard.press("j");
  await expect(page.getByLabel("Your power")).toContainText("Rocket Bro");
  await expect(page.getByRole("status")).toHaveText("AUTO · Rocket Bro");
  await page.screenshot({ path: info.outputPath("rocket-auto.png") });

  await openDrill(page, "power-tiebreak");
  await expect(page.getByRole("status")).toHaveText("Rocket Bro");
  await expect(page.getByRole("button", { name: "USE Punch" })).toBeVisible();
});

test("Banana appears in flight and reset restores a fresh slot", async ({
  page,
}, info) => {
  test.skip(
    !dev || info.project.name !== "landscape phone",
    "Landscape touch fixture",
  );
  await openDrill(page, "banana-gap");
  await page.getByRole("button", { name: "USE Banana Bro" }).tap();
  await expect(page.getByRole("status")).toHaveText("Banana Bro");
  await page.waitForTimeout(225);
  await page.screenshot({ path: info.outputPath("banana-gap-toss.png") });

  await openDrill(page, "power-reset");
  await page.getByRole("button", { name: "USE Banana Bro" }).tap();
  await expect(page.getByRole("status")).toHaveText("Banana Bro");
  await page.getByRole("button", { name: "Reset room" }).click();
  await expect(
    page.getByRole("button", { name: "USE Banana Bro" }),
  ).toBeVisible();
  await expect(page.getByRole("status")).toHaveCount(0);
});

for (const [drill, name] of [
  ["swap", "Wrong Place"],
  ["freeze", "Chill Bro"],
  ["shield", "Not Today"],
  ["power-jump", "Everybody Jump!"],
] as const) {
  test(`expanded power activates in the ${drill} drill`, async ({
    page,
  }, info) => {
    test.skip(
      !dev || info.project.name !== "desktop",
      "Desktop developer fixture",
    );
    await openDrill(page, drill);
    await expect(page.getByLabel("Your power")).toContainText(name);
    await page.keyboard.press("j");
    await expect(page.getByRole("status")).toHaveText(name);
    await expect(page.getByRole("button", { name: "USE Punch" })).toBeVisible();
    await page.screenshot({ path: info.outputPath(`${drill}.png`) });
  });
}

test("invalid swap stays equipped until the forced fallback", async ({
  page,
}, info) => {
  test.skip(
    !dev || info.project.name !== "desktop",
    "Desktop developer fixture",
  );
  await openDrill(page, "swap-fallback");
  await page.keyboard.press("j");
  await expect(page.getByLabel("Your power")).toContainText("Wrong Place");
  await expect(page.getByRole("status")).toContainText(/AUTO.*Wrong Place/i);
  await page.screenshot({ path: info.outputPath("swap-fallback.png") });
});
