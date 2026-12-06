import { appendFileSync } from "node:fs";
import { matchMaker } from "@colyseus/core";
import { afterAll, beforeAll, expect, test } from "vitest";
import { startServer } from "../../server/start";
import type { SandboxRoom } from "../../server/sandbox-room";
import { chaosTuning } from "../../src/domain/chaos";
import { createSandbox } from "../../src/domain/movement";
import { issuePower } from "../../src/domain/powers";
import {
  blackoutFixture,
  disasterMatch,
  quickChaos,
} from "../fixtures/disaster-room";
import { disasterPeer, phase, privatePair, type Peer } from "./disaster-peers";
import { relay } from "./tcp-relay";

const port = 2674;
const endpoint = `http://127.0.0.1:${port}`;
const allocated = [
  "AAAAAA",
  "BBBBBB",
  "CCCCCC",
  "DDDDDD",
  "EEEEEE",
  "FFFFFF",
  "GGGGGG",
  "HHHHHH",
];
let server: Awaited<ReturnType<typeof startServer>>;

function privateMatch(code: string) {
  if (code === "AAAAAA") return blackoutFixture();
  if (code === "BBBBBB")
    return disasterMatch("C02", "east", (state) => {
      Object.assign(state.bros[0], { x: 615, facing: 1 });
      Object.assign(state.bros[1], { x: 852 });
      issuePower(state.powers, 0, "P03", 0, 850);
    });
  if (code === "CCCCCC")
    return disasterMatch("C03", "east", (state) => {
      state.bros[0].x = 837;
      state.bros[1].x = 894;
    });
  if (code === "DDDDDD") {
    const state = createSandbox(4, { chaosEnabled: true });
    state.tick = 2940;
    return state;
  }
  return disasterMatch("C03", "east", (state) => {
    Object.assign(state.bros[0], { x: 690, facing: 1 });
    state.bros[1].x = 745;
    issuePower(state.powers, 0, "P01", 0, 1000);
  });
}

beforeAll(async () => {
  server = await startServer(port, "127.0.0.1", {
    privateMatch,
    codeSource: () => allocated.shift() ?? "JJJJJJ",
    chaosRules: quickChaos,
    countdownTicks: 8,
    loadingTicks: 5,
  });
});
afterAll(async () => {
  await server?.server.gracefullyShutdown(false);
});

function start(a: Peer, b: Peer) {
  a.ready();
  b.ready();
}

async function reconnect(
  peer: Peer,
  observer: Peer,
  id: string,
  address = endpoint,
) {
  const session = peer.session();
  await peer.close(false);
  await expect
    .poll(() => observer.world().bros[session.id]?.connected, {
      interval: 16,
    })
    .toBe(false);
  const next = await disasterPeer(address, id, { resume: session.credential });
  expect(next.session()).toMatchObject({
    id: session.id,
    epoch: session.epoch + 1,
  });
  return next;
}

function assertTrace(peer: Peer) {
  for (let index = 1; index < peer.trace.length; index++) {
    const { snapshot: current } = peer.trace[index];
    const { snapshot: previous } = peer.trace[index - 1];
    expect(current.clock).toBeGreaterThanOrEqual(previous.clock);
    expect(current.terrain.revision).toBeGreaterThanOrEqual(
      previous.terrain.revision,
    );
    const serialized = JSON.stringify(current.chaos);
    expect(serialized).not.toMatch(/"rng"|"nonce"|"seed"/);
  }
}

test("blackout preserves the current phase through warning and active reconnects, with concealed forced activation", async () => {
  const pair = await privatePair(endpoint);
  let a = pair.a;
  const { b, id } = pair;
  expect(a.world().chaos.transitions).toEqual([]);
  expect(a.world().lobby).toBe(true);
  start(a, b);
  await phase(a, "WARNING");
  const warning = a.world().chaos.event!;
  expect(warning).toMatchObject({ id: "C01", starts: 180, activeEnds: 480 });
  const slot = a.owner().slot;
  expect(slot?.id).toBe("P03");
  a = await reconnect(a, b, id);
  expect(a.world().chaos.event?.phase).toBe("WARNING");
  expect(a.owner().slot).toEqual(slot);
  await phase(b, "ACTIVE");
  await a.close(false);
  await expect
    .poll(() => b.effects.get([...b.effects.keys()].at(-1)!)?.concealed)
    .toBe(true);
  const forced = [...b.effects.values()].filter(({ kind }) => kind === "power");
  expect(forced).toEqual([
    expect.objectContaining({
      tick: 220,
      concealed: true,
      data: expect.objectContaining({ id: "P03", mode: "forced" }),
    }),
  ]);
  a = await disasterPeer(endpoint, id, { resume: a.session().credential });
  expect(a.world().chaos.event).toMatchObject({
    id: "C01",
    phase: "ACTIVE",
    serial: warning.serial,
    activeEnds: 480,
  });
  expect(a.owner().slot).toBeNull();
  expect(b.owner().slot?.id).toBe("P04");
  expect(a.world().terrain.blocks).toEqual({ west: "SOLID", east: "SOLID" });
  await phase(a, "RECOVERY");
  await expect
    .poll(() => a.world().chaos.transitions.at(-1)?.phase)
    .toBe("COMPLETE");
  assertTrace(b);
  await Promise.all([a.close(), b.close()]);
}, 14_000);

test("betrayal warning and gap reconnect retain the revision, rocket and a single fall", async () => {
  const pair = await privatePair(endpoint);
  let a = pair.a;
  const { b, id } = pair;
  start(a, b);
  await phase(a, "WARNING");
  expect(a.world().terrain.blocks.east).toBe("WARNING");
  a = await reconnect(a, b, id);
  expect(a.world().terrain.blocks.east).toBe("WARNING");
  expect(a.owner().slot?.id).toBe("P03");
  await phase(b, "ACTIVE");
  a = await reconnect(a, b, id);
  expect(a.world().terrain.blocks.east).toBe("OPEN");
  expect(a.world().chaos.event?.phase).toBe("ACTIVE");
  a.intent({ use: true, nonce: a.owner().slot!.nonce });
  await expect
    .poll(() =>
      [...b.effects.values()].some(
        (event) => event.kind === "power" && event.data.id === "P03",
      ),
    )
    .toBe(true);
  await expect.poll(() => a.world().bros[1]?.life).toBe("GHOST");
  expect(
    [...b.effects.values()].filter(({ kind }) => kind === "death"),
  ).toEqual([
    expect.objectContaining({
      data: expect.objectContaining({ id: 1, cause: "gap" }),
    }),
  ]);
  await expect
    .poll(() => a.world().terrain.blocks.east, { timeout: 4000 })
    .toBe("SOLID");
  expect(
    a.trace.some(
      ({ snapshot }) =>
        snapshot.chaos.event?.restored &&
        snapshot.terrain.blocks.east === "SOLID",
    ),
  ).toBe(true);
  assertTrace(b);
  await Promise.all([a.close(), b.close()]);
}, 12_000);

test("a private wipe cancels active lava and an independent lobby starts its own normal clock", async () => {
  const { a, b } = await privatePair(endpoint);
  const isolated = await privatePair(endpoint);
  start(a, b);
  await expect.poll(() => b.world().phase, { timeout: 5000 }).toBe("defeat");
  expect(b.world().chaos.event).toBeNull();
  expect(b.world().chaos.transitions.at(-1)?.phase).toBe("CANCELLED");
  expect(b.world().terrain.blocks.east).toBe("SOLID");
  const wipeDeaths = [...b.effects.values()].filter(
    ({ kind }) => kind === "death",
  );
  expect(wipeDeaths.map(({ tick }) => tick)).toEqual([180, 180]);
  expect(isolated.a.world().chaos.transitions).toEqual([]);
  expect(isolated.a.world().lobby).toBe(true);
  start(isolated.a, isolated.b);
  await expect.poll(() => isolated.a.world().round).toBe(1);
  expect(isolated.a.world().chaos.event).toBeNull();
  expect(isolated.a.world().chaos.transitions).toEqual([]);
  await phase(isolated.a, "WARNING");
  expect(isolated.a.world().chaos.event).toMatchObject({
    announced: 3000,
    serial: 1,
  });
  expect(isolated.a.world().chaos.event?.id).toMatch(/^C0[123]$/);
  const pregame = isolated.a.trace.filter(({ snapshot }) => snapshot.lobby);
  expect(pregame.length).toBeGreaterThan(0);
  for (const { snapshot } of pregame) {
    expect(snapshot.chaos.transitions).toEqual([]);
    expect(snapshot.terrain.blocks).toEqual({ west: "SOLID", east: "SOLID" });
    expect(snapshot.lava).toEqual([]);
  }
  expect(b.world().chaos.event).toBeNull();
  await Promise.all([
    a.close(),
    b.close(),
    isolated.a.close(),
    isolated.b.close(),
  ]);
});

test.each([
  [0, 0],
  [50, 0],
  [100, 30],
  [200, 30],
])(
  "lava converges at %i ms RTT with %i ms jitter spread",
  async (rtt, jitter) => {
    const route = rtt ? await relay(port, rtt, jitter) : null;
    const address = route?.endpoint ?? endpoint;
    const pair = await privatePair(endpoint, address);
    let b = pair.b;
    const { a, id } = pair;
    try {
      start(a, b);
      await phase(b, "WARNING");
      const original = b.world().chaos.event!;
      const bWarning = b.trace.find(
        ({ snapshot }) => snapshot.chaos.event?.phase === "WARNING",
      )!;
      expect(b.world().bros[1]?.life).toBe("ALIVE");
      const began = performance.now();
      b = await reconnect(b, a, id, address);
      const reconnectMs = performance.now() - began;
      expect(b.world().chaos.event).toMatchObject({
        serial: original.serial,
        phase: "WARNING",
      });
      a.intent({ use: true, nonce: a.owner().slot!.nonce });
      await expect
        .poll(() =>
          [...b.effects.values()].find(
            (event) => event.kind === "power" && event.data.id === "P01",
          ),
        )
        .toMatchObject({ data: { targets: [1] } });
      await phase(b, "ACTIVE");
      expect(b.world().terrain.blocks.east).toBe("LAVA");
      const bActive = b.trace.find(
        ({ snapshot }) => snapshot.chaos.event?.phase === "ACTIVE",
      )!;
      const aActive = a.trace.find(
        ({ snapshot }) => snapshot.chaos.event?.phase === "ACTIVE",
      )!;
      const aWarning = a.trace.find(
        ({ snapshot }) => snapshot.chaos.event?.phase === "WARNING",
      )!;
      expect(bActive.snapshot.terrain).toEqual(aActive.snapshot.terrain);
      expect(bActive.snapshot.chaos.transitions).toEqual(
        aActive.snapshot.chaos.transitions,
      );
      expect(bActive.snapshot.chaos.transitions.at(-1)?.tick).toBe(
        original.starts,
      );
      await expect.poll(() => b.world().bros[1]?.life).toBe("GHOST");
      const death = [...b.effects.values()].find(
        ({ kind }) => kind === "death",
      );
      expect(death).toMatchObject({
        data: {
          id: 1,
          cause: "lava",
          hazard: { serial: original.serial, block: "east" },
        },
      });
      expect(a.effects.get(death!.seq)).toEqual(death);
      b = await reconnect(b, a, id, address);
      expect(b.world().chaos.event?.phase).toBe("ACTIVE");
      expect(b.world().bros[1]?.life).toBe("GHOST");
      await phase(b, "RECOVERY");
      expect(b.world().terrain.blocks.east).toBe("SOLID");
      expect(
        [...a.effects.values()].filter(({ kind }) => kind === "death"),
      ).toHaveLength(1);
      assertTrace(a);
      assertTrace(b);
      const authority = matchMaker.getLocalRoomById(id) as SandboxRoom;
      const durations = authority.measurements.slice().sort((x, y) => x - y);
      const metrics = {
        rtt,
        jitter,
        warningReceiptDeltaMs: Math.round(bWarning.at - aWarning.at),
        activationReceiptDeltaMs: Math.round(bActive.at - aActive.at),
        activationTickDelta: bActive.snapshot.tick - aActive.snapshot.tick,
        revision: bActive.snapshot.terrain.revision,
        reconnectMs: Math.round(reconnectMs),
        serverP95Ms: Number(
          durations[Math.floor(durations.length * 0.95)].toFixed(3),
        ),
      };
      if (process.env.BTM_DISASTER_METRICS)
        appendFileSync(
          process.env.BTM_DISASTER_METRICS,
          JSON.stringify(metrics) + "\n",
        );
    } finally {
      await Promise.allSettled([a.close(), b.close()]);
      route?.close();
    }
  },
  14_000,
);

test("Normal disaster tuning remains unchanged", () => {
  expect(chaosTuning).toMatchObject({
    interval: 25,
    warning: 4,
    blackout: 6,
    gap: 5,
    lava: 5,
    restoreWait: 3,
  });
});
