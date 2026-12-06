import { afterAll, beforeAll, expect, test } from "vitest";
import { startServer } from "../../server/start";
import { issuePower } from "../../src/domain/powers";
import { disasterMatch, quickChaos } from "../fixtures/disaster-room";
import { disasterPeer, invite, phase, privatePair } from "./disaster-peers";

const endpoint = "http://127.0.0.1:2676";
let server: Awaited<ReturnType<typeof startServer>>;

beforeAll(async () => {
  server = await startServer(2676, "127.0.0.1", {
    countdownTicks: 8,
    loadingTicks: 5,
    chaosRules: quickChaos,
    privateMatch: () =>
      disasterMatch("C02", "east", (state) => {
        Object.assign(state.bros[0], { x: 849, feet: 374 });
        Object.assign(state.bros[1], { x: 849, feet: 448 });
        Object.assign(state.bros[2], { x: 640, feet: 448 });
        issuePower(state.powers, 0, "P04", 0, 900);
        issuePower(state.powers, 1, "P02", 0, 900);
      }),
  });
});
afterAll(async () => {
  await server?.server.gracefullyShutdown(false);
});

test("stack, banana toss and Group Hug share the opening's actual collision state", async () => {
  const { a, b, id } = await privatePair(endpoint);
  const c = await disasterPeer(
    endpoint,
    id,
    await invite(endpoint, a.lobby().code),
  );
  a.ready();
  b.ready();
  c.ready();
  await phase(a, "WARNING");
  await expect.poll(() => b.world().bros[0]?.support).toBe(1);
  a.intent({ use: true, nonce: a.owner().slot!.nonce });
  await expect.poll(() => c.world().peels.length).toBe(1);
  await phase(b, "ACTIVE");
  b.intent({ use: true, nonce: b.owner().slot!.nonce });
  await expect
    .poll(() =>
      [...c.effects.values()].some(
        (event) => event.kind === "power" && event.data.id === "P02",
      ),
    )
    .toBe(true);
  await expect.poll(() => c.world().terrain.blocks.east).toBe("OPEN");
  await expect.poll(() => c.world().bros[1]?.feet).toBeGreaterThan(448);
  await expect
    .poll(() => a.world().terrain.blocks.east, { timeout: 4000 })
    .toBe("SOLID");
  await expect.poll(() => c.world().terrain.blocks.east).toBe("SOLID");
  expect(c.world().bros[2]?.life).toBe("ALIVE");
  await Promise.all([a.close(), b.close(), c.close()]);
}, 12_000);
