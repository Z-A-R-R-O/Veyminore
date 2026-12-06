import { expect, test, type Browser, type Page } from "@playwright/test";

async function connect(page: Page, name?: string) {
  await page.goto("/?network");
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(page.getByText(name ? `You: ${name}` : /^You: /)).toBeVisible();
  await page.getByText("Squad voice · Mic off", { exact: true }).click();
}

async function syntheticContext(
  browser: Browser,
  url: string,
  mode: "synthetic-device" | "denied" | "cleanup-stub" = "synthetic-device",
) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Browser.setPermission", {
    permission: { name: "microphone" },
    setting: mode === "denied" ? "denied" : "granted",
    origin: new URL(url).origin,
  });
  await page.addInitScript((mode) => {
    const native = navigator.mediaDevices.getUserMedia.bind(
      navigator.mediaDevices,
    );
    const probe = { requests: 0, tracks: [] as MediaStreamTrack[] };
    Object.assign(window, { voiceProbe: probe });
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      probe.requests++;
      const stream =
        mode === "cleanup-stub"
          ? new AudioContext().createMediaStreamDestination().stream
          : await native(constraints);
      probe.tracks.push(...stream.getAudioTracks());
      return stream;
    };
  }, mode);
  return { context, page };
}

const microphone = (page: Page) =>
  page.evaluate(() => {
    const probe = (
      window as Window & {
        voiceProbe?: { requests: number; tracks: MediaStreamTrack[] };
      }
    ).voiceProbe;
    return {
      requests: probe?.requests,
      live: probe?.tracks.filter((track) => track.readyState === "live").length,
    };
  });

test("two independent LiveKit browsers opt in, receive audio, mute locally and leave", async ({
  browser,
  baseURL,
}, info) => {
  test.skip(
    !process.env.BTM_VOICE_E2E || info.project.name !== "desktop",
    "Requires local LiveKit and a synthetic Chromium microphone",
  );
  const a = await syntheticContext(browser, baseURL!);
  const b = await syntheticContext(browser, baseURL!);
  try {
    await connect(a.page, "Gold");
    await connect(b.page, "Green");
    expect(await microphone(a.page)).toEqual({ requests: 0, live: 0 });
    expect(await microphone(b.page)).toEqual({ requests: 0, live: 0 });
    const started = Date.now();
    await a.page.getByRole("button", { name: "Enable microphone" }).click();
    await expect(
      a.page.getByRole("button", { name: "Mute microphone" }),
    ).toBeVisible({ timeout: 15_000 });
    const goldPublishMs = Date.now() - started;
    await b.page.getByRole("button", { name: "Enable microphone" }).click();
    await expect(
      b.page.getByRole("button", { name: "Mute microphone" }),
    ).toBeVisible({ timeout: 15_000 });
    const trackPlaying = (page: Page) =>
      page
        .locator("audio")
        .evaluateAll((nodes) =>
          nodes.some((node) => (node as HTMLAudioElement).currentTime > 0.1),
        );
    for (const { page } of [a, b]) {
      const playback = page.getByRole("button", { name: "Enable playback" });
      if (await playback.isVisible()) await playback.click();
      await expect.poll(() => trackPlaying(page)).toBe(true);
    }
    console.log(
      "LiveKit synthetic audio",
      JSON.stringify({ goldPublishMs, bothPlayingMs: Date.now() - started }),
    );
    await a.page.getByRole("button", { name: "Mute Green" }).click();
    await expect
      .poll(() =>
        a.page
          .locator("audio")
          .evaluate((node: HTMLAudioElement) => node.muted),
      )
      .toBe(true);
    expect(
      await b.page
        .locator("audio")
        .evaluate((node: HTMLAudioElement) => node.muted),
    ).toBe(false);
    await a.page.getByRole("button", { name: "Unmute Green" }).click();
    await a.page.getByLabel("Mute all playback").check();
    await expect
      .poll(() =>
        a.page
          .locator("audio")
          .evaluate((node: HTMLAudioElement) => node.muted),
      )
      .toBe(true);
    await a.page.getByLabel("Mute all playback").uncheck();
    await a.page.getByRole("button", { name: "Mute microphone" }).click();
    await expect
      .poll(() => microphone(a.page))
      .toEqual({ requests: 1, live: 0 });
    await expect(b.page.locator("audio")).toHaveCount(0);
    await a.page.getByRole("button", { name: "Unmute microphone" }).click();
    await expect
      .poll(() => microphone(a.page))
      .toEqual({ requests: 2, live: 1 });
    await a.page
      .getByRole("button", { name: "Disconnect", exact: true })
      .click();
    await expect
      .poll(() => microphone(a.page))
      .toEqual({ requests: 2, live: 0 });
    await expect(b.page.locator("audio")).toHaveCount(0);
    await a.page
      .getByRole("button", { name: "Reconnect", exact: true })
      .click();
    await expect(a.page.getByText("You: Gold")).toBeVisible();
    await expect(a.page.getByText("Squad voice · Mic off")).toBeVisible();
    expect(await microphone(a.page)).toEqual({ requests: 2, live: 0 });
    await b.page.getByRole("button", { name: "Leave voice" }).click();
    await expect
      .poll(() => microphone(b.page))
      .toEqual({ requests: 1, live: 0 });
    await expect(b.page.getByLabel("Network status")).toHaveText("Connected");
  } finally {
    await Promise.all([a.context.close(), b.context.close()]);
  }
});

test("denied microphone permission leaves the game connected", async ({
  browser,
  baseURL,
}, info) => {
  test.skip(
    !process.env.BTM_VOICE_E2E || info.project.name !== "desktop",
    "Requires local LiveKit",
  );
  const { page, context } = await syntheticContext(browser, baseURL!, "denied");
  try {
    await connect(page);
    await page.getByRole("button", { name: "Enable microphone" }).click();
    await expect(page.getByText(/Microphone permission denied/)).toBeVisible({
      timeout: 15_000,
    });
    expect(await microphone(page)).toEqual({ requests: 1, live: 0 });
    await expect(page.getByLabel("Network status")).toHaveText("Connected");
    await expect(page.getByText("Squad voice · Mic off")).toBeVisible();
  } finally {
    await context.close();
  }
});

test("unconfigured voice never requests the microphone or interrupts the game", async ({
  page,
}, info) => {
  test.skip(
    !process.env.BTM_NETWORK_E2E ||
      !!process.env.BTM_VOICE_E2E ||
      info.project.name !== "desktop",
    "Requires the private-room server without voice configuration",
  );
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => {
      throw new Error("Microphone may not be requested");
    };
  });
  await page.goto("/?rooms");
  await page.getByRole("button", { name: "Create Room" }).click();
  await expect(page.getByLabel("Invite code")).toHaveText(/^[A-Z2-9]{6}$/);
  await page.getByText("Squad voice · Mic off").click();
  await page.getByRole("button", { name: "Enable microphone" }).click();
  await expect(
    page.getByText("Voice unavailable. Gameplay is still connected."),
  ).toBeVisible();
  await expect(page.getByLabel("Network status")).toHaveText("Connected");
  await expect(page.getByRole("button", { name: "Jump" })).toBeVisible();
});

test("an unreachable voice service releases the opted-in track and gameplay continues", async ({
  browser,
  baseURL,
}, info) => {
  test.skip(
    !process.env.BTM_VOICE_FAILURE_E2E || info.project.name !== "desktop",
    "Requires an unreachable LiveKit endpoint",
  );
  const { page, context } = await syntheticContext(
    browser,
    baseURL!,
    "cleanup-stub",
  );
  try {
    await connect(page, "Gold");
    await page.getByRole("button", { name: "Enable microphone" }).click();
    await expect(
      page.getByText("Voice unavailable. Gameplay is still connected."),
    ).toBeVisible({ timeout: 18_000 });
    expect(await microphone(page)).toEqual({ requests: 1, live: 0 });
    await expect(page.getByLabel("Network status")).toHaveText("Connected");
  } finally {
    await context.close();
  }
});
