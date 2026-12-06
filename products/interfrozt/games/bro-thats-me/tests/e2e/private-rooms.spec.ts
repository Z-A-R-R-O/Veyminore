import { devices, expect, test } from "@playwright/test";

test("independent browsers create, join and ready in a private room", async ({
  browser,
  baseURL,
}, info) => {
  test.skip(!process.env.BTM_NETWORK_E2E, "Requires the real room server");
  const viewport =
    info.project.name === "desktop"
      ? { viewport: { width: 1280, height: 720 } }
      : { ...devices["Pixel 7 landscape"] };
  const [a, b] = await Promise.all([
    browser.newContext({ ...viewport, baseURL }),
    browser.newContext({ ...viewport, baseURL }),
  ]);
  try {
    const [host, guest] = await Promise.all([a.newPage(), b.newPage()]);
    await Promise.all([host.goto("/?rooms"), guest.goto("/?rooms")]);
    await host.getByRole("button", { name: "Create Room" }).click();
    const invite = host.getByLabel("Invite code");
    await expect(invite).toHaveText(/^[A-Z2-9]{6}$/);
    const code = (await invite.innerText()).trim();
    if (info.project.name === "desktop") {
      await a.grantPermissions(["clipboard-read", "clipboard-write"]);
      await host.bringToFront();
      await host.getByRole("button", { name: "Copy room code" }).click();
      await expect(host.getByText("Copied", { exact: true })).toBeVisible();
      expect(await host.evaluate(() => navigator.clipboard.readText())).toBe(
        code,
      );
    }
    await expect(host.getByLabel("Players")).toContainText("Gold (you) · Host");
    await host.screenshot({ path: info.outputPath("room-created.png") });

    await guest.getByLabel("Room code", { exact: true }).fill("ZZZZZZ");
    await guest.getByRole("button", { name: "Join Room" }).click();
    await expect(guest.getByLabel("Network status")).toHaveText(
      "Room code invalid or expired",
    );
    await guest.getByLabel("Room code", { exact: true }).fill(code);
    await guest.getByRole("button", { name: "Join Room" }).click();
    await expect(guest.getByLabel("Players")).toContainText("Green (you)");
    await expect(host.getByLabel("Players")).toContainText("Green");
    await expect(guest.getByLabel("Mode", { exact: true })).toBeDisabled();

    await guest.getByLabel("Color", { exact: true }).selectOption("2");
    await expect(host.getByLabel("Players")).toContainText("Pink");
    await host.getByLabel("Mode", { exact: true }).selectOption("sparring");
    await host.getByLabel("Difficulty", { exact: true }).selectOption("cooked");
    await expect(guest.getByLabel("Mode", { exact: true })).toHaveValue(
      "sparring",
    );
    await expect(guest.getByLabel("Difficulty", { exact: true })).toHaveValue(
      "cooked",
    );
    await host.getByRole("button", { name: "Ready", exact: true }).click();
    await expect(guest.getByLabel("Players")).toContainText(
      "Gold · Host · Ready",
    );
    await expect(host.getByLabel("Room phase")).toContainText("Waiting");
    await guest.getByRole("button", { name: "Ready", exact: true }).click();
    await expect(host.getByLabel("Room phase")).toContainText("Starting in");
    await expect(guest.getByLabel("Room phase")).toContainText("Starting in");
    await Promise.all([
      host.screenshot({ path: info.outputPath("host-ready.png") }),
      guest.screenshot({ path: info.outputPath("guest-ready.png") }),
    ]);
    await guest.getByRole("button", { name: "Unready", exact: true }).click();
    await expect(host.getByLabel("Room phase")).toContainText("Waiting");
    await guest.getByRole("button", { name: "Ready", exact: true }).click();
    await expect(host.getByLabel("Room phase")).toHaveText("Playing", {
      timeout: 12000,
    });
    await expect(guest.getByLabel("Room phase")).toHaveText("Playing");
    await expect(host.getByLabel("Next power countdown")).toContainText(
      /1[45]s/,
    );
    await host.screenshot({ path: info.outputPath("cooked-match-clock.png") });
    await guest.getByRole("button", { name: "Leave room" }).click();
    await expect(
      guest.getByRole("button", { name: "Create Room" }),
    ).toBeVisible();
    await expect(host.getByLabel("Players")).not.toContainText("Pink");
  } finally {
    await Promise.all([a.close(), b.close()]);
  }
});

test("four independent versus browsers get four distinct private powers", async ({
  browser,
  baseURL,
}, info) => {
  test.skip(
    !process.env.BTM_NETWORK_E2E || info.project.name !== "desktop",
    "Requires production private rooms",
  );
  test.setTimeout(55_000);
  const contexts = await Promise.all(
    Array.from({ length: 4 }, () => browser.newContext({ baseURL })),
  );
  try {
    const [host, ...guests] = await Promise.all(
      contexts.map((context) => context.newPage()),
    );
    const pages = [host, ...guests];
    await Promise.all(pages.map((page) => page.goto("/?rooms")));
    await host.getByRole("button", { name: "Create Room" }).click();
    await expect(host.getByLabel("Invite code")).toHaveText(/^[A-Z2-9]{6}$/);
    const code = (await host.getByLabel("Invite code").innerText()).trim();
    for (const guest of guests) {
      await guest.getByLabel("Room code", { exact: true }).fill(code);
      await guest.getByRole("button", { name: "Join Room" }).click();
      await expect(guest.getByLabel("Invite code")).toHaveText(code);
    }
    await host.getByLabel("Mode", { exact: true }).selectOption("sparring");
    await host.getByLabel("Difficulty", { exact: true }).selectOption("cooked");
    await Promise.all(
      pages.map((page) =>
        page.getByRole("button", { name: "Ready", exact: true }).click(),
      ),
    );
    await Promise.all(
      pages.map((page) =>
        expect(page.getByLabel("Your power")).toBeVisible({ timeout: 30_000 }),
      ),
    );
    const buttons = await Promise.all(
      pages.map((page) =>
        page.getByRole("button", { name: /^USE / }).getAttribute("aria-label"),
      ),
    );
    expect(new Set(buttons).size).toBe(4);
    expect(buttons).not.toContain("USE Group Hug");
    await Promise.all(
      pages.map((page, id) =>
        page.screenshot({ path: info.outputPath(`versus-${id + 1}.png`) }),
      ),
    );
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});
