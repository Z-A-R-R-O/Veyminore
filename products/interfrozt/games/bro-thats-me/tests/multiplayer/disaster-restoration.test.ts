import { afterAll, beforeAll, expect, test } from "vitest";
import { startServer } from "../../server/start";
import { advanceChaos, chaosTuning } from "../../src/domain/chaos";
import { sandboxTuning } from "../../src/domain/movement";
import { disasterMatch, quickChaos } from "../fixtures/disaster-room";
import { disasterPeer, phase, privatePair } from "./disaster-peers";

const endpoint = "http://127.0.0.1:2675";
const suspended = { ...sandboxTuning, gravity: 0 };
let server: Awaited<ReturnType<typeof startServer>>;

beforeAll(async () => {
  server = await startServer(2675, "127.0.0.1", {
    countdownTicks: 8,
    loadingTicks: 5,
    movementRules: suspended,
    chaosRules: quickChaos,
    privateMatch() {
      const state = disasterMatch("C02", "east");
      const event = state.chaos.event!;
      advanceChaos(
        state.chaos,
        state.bros,
        state.mode,
        state.lava,
        event.starts,
        suspended,
        quickChaos,
      );
      state.tick = event.activeEnds - 60;
      // An occupant suspended in the already open insert by the fixture's zero gravity.
      Object.assign(state.bros[0], {
        x: 854,
        feet: 472,
        vy: 0,
        grounded: false,
      });
      return state;
    },
  });
});
afterAll(async () => {
  await server?.server.gracefullyShutdown(false);
});

test("live sockets keep occupied restoration open across reconnect and abandon it at three seconds", async () => {
  const { a, b, id } = await privatePair(endpoint);
  a.ready();
  b.ready();
  await phase(a, "RECOVERY");
  expect(a.world().terrain.blocks.east).toBe("RESTORING");
  const openRevision = a.world().terrain.revision;
  const deadline = a.world().chaos.event!.ends;
  expect(deadline - a.world().chaos.event!.activeEnds).toBe(
    chaosTuning.restoreWait * sandboxTuning.tickRate,
  );
  const saved = a.session();
  await a.close(false);
  const resumed = await disasterPeer(endpoint, id, {
    resume: saved.credential,
  });
  expect(resumed.session().id).toBe(saved.id);
  expect(resumed.world().terrain).toEqual({
    revision: openRevision,
    blocks: { west: "SOLID", east: "RESTORING" },
  });
  expect(resumed.world().chaos.event?.ends).toBe(deadline);
  expect(resumed.world().bros[0]).toMatchObject({
    x: 854,
    feet: 472,
    life: "ALIVE",
  });
  await expect
    .poll(() => b.world().chaos.abandoned, { timeout: 5000 })
    .toBe("east");
  expect(b.world().chaos.event?.result).toBe("left open");
  expect(b.world().terrain.blocks.east).toBe("OPEN");
  expect(b.world().terrain.revision).toBeGreaterThan(openRevision);
  await expect.poll(() => resumed.world().chaos.event).toBeNull();
  expect(resumed.world().terrain.blocks.east).toBe("OPEN");
  expect(resumed.world().bros[0]?.life).toBe("ALIVE");
  await Promise.all([b.close(), resumed.close()]);
}, 12_000);
