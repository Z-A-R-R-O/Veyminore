import { expect, test } from "@playwright/test";

for (const variant of ["jump", "still"] as const) {
  for (const success of [true, false]) {
    const outcome = success ? "success" : "failure";
    test(`private squad ${variant} ${outcome} with voice off`, async ({
      browser,
      baseURL,
    }, info) => {
      test.skip(
        process.env.BTM_CHALLENGE !== variant ||
          info.project.name !== "desktop",
        "Operator-side challenge fixture",
      );
      const contexts = await Promise.all([
        browser.newContext({ baseURL }),
        browser.newContext({ baseURL }),
      ]);
      const [host, guest] = await Promise.all(
        contexts.map((context) => context.newPage()),
      );
      try {
        await Promise.all([host.goto("/?rooms"), guest.goto("/?rooms")]);
        await host.getByRole("button", { name: "Create Room" }).click();
        const code = await host.getByLabel("Invite code").innerText();
        await guest.getByLabel("Room code", { exact: true }).fill(code.trim());
        await guest.getByRole("button", { name: "Join Room" }).click();
        await expect(guest.getByText("Squad voice · Mic off")).toBeVisible();
        await host.getByRole("button", { name: "Ready", exact: true }).click();
        await guest.getByRole("button", { name: "Ready", exact: true }).click();
        const hud = host.getByLabel("Disaster and challenge");
        await expect(hud).toContainText(
          variant === "jump" ? "Everybody Jump" : "Nobody Move",
        );
        await expect(hud).toContainText("USE lock, squad bump, or Lights Out");
        await expect(hud).toHaveAttribute("data-phase", "ACTIVE");
        const otherHud = guest.getByLabel("Disaster and challenge");
        await expect(otherHud).toHaveAttribute("data-phase", "ACTIVE");
        if (variant === "jump" && success) {
          await Promise.all([
            host.keyboard.press("ArrowUp"),
            guest.keyboard.press("ArrowUp"),
          ]);
        } else if (variant === "still" && !success) {
          for (let index = 0; index < 14; index++) {
            if ((await otherHud.getAttribute("data-phase")) !== "ACTIVE") break;
            const key = index % 2 ? "ArrowRight" : "ArrowLeft";
            await guest.keyboard.down(key);
            await new Promise((resolve) => setTimeout(resolve, 390));
            await guest.keyboard.up(key);
          }
        }
        const result = success
          ? variant === "jump"
            ? "Bomb defused!"
            : "Perfectly still!"
          : "ABSOLUTE CHAOS!";
        await expect(hud).toContainText(result, { timeout: 8000 });
        await expect(otherHud).toContainText(result);
        if (!success)
          await expect(hud).toContainText(
            /USE lock|Squad bump|Lights Out warning/,
          );
        await Promise.all([
          host.screenshot({
            path: info.outputPath(`${variant}-${outcome}-host.png`),
          }),
          guest.screenshot({
            path: info.outputPath(`${variant}-${outcome}-guest.png`),
          }),
        ]);
      } finally {
        await Promise.all(contexts.map((context) => context.close()));
      }
    });
  }
}
