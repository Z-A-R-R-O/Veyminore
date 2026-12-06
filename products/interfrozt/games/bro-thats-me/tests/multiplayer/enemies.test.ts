import { appendFileSync } from "node:fs";
import { issuePower } from "../../src/domain/powers";
import { afterAll, beforeAll, expect, test } from "vitest";
import { matchMaker } from "@colyseus/core";
import { startServer } from "../../server/start";
import type { SandboxRoom } from "../../server/sandbox-room";
import { createEnemies } from "../../src/domain/enemies";
import { configureDifficulty, createSandbox } from "../../src/domain/movement";
import { disasterPeer, privatePair } from "./disaster-peers";
import { relay } from "./tcp-relay";

const port = 2679;
const endpoint = `http://127.0.0.1:${port}`;
let server: Awaited<ReturnType<typeof startServer>>;

beforeAll(async () => {
  server = await startServer(port, "127.0.0.1", {
    countdownTicks: 8,
    loadingTicks: 5,
    privateMatch() {
      const state = createSandbox(1536, { lava: [] });
      state.enemies = createEnemies();
      configureDifficulty(state, "cooked");
      state.chaos.nextAt = 24;
      issuePower(state.powers, 0, "P01", 0, 950);
      Object.assign(state.bros[0], { x: 326, feet: 448, facing: 1 });
      Object.assign(state.bros[1], { x: 580, feet: 448, facing: 1 });
      return state;
    },
  });
});
afterAll(async () => {
  await server?.server.gracefullyShutdown(false);
});

test.each([
  [0, 0],
  [50, 0],
  [100, 30],
  [200, 30],
])(
  "invasion and telegraphs converge through %i ms RTT / %i ms jitter",
  async (rtt, jitter) => {
    const route = rtt ? await relay(port, rtt, jitter) : null;
    const peerEndpoint = route?.endpoint ?? endpoint;
    const { a, b, id } = await privatePair(endpoint, peerEndpoint);
    const isolated = rtt === 0 ? await privatePair(endpoint) : null;
    try {
      a.room.send("lobby-action", { type: "mode", value: "sparring" });
      await expect.poll(() => b.lobby().mode).toBe("sparring");
      a.ready();
      b.ready();
      await expect
        .poll(() => a.world().enemies?.length, { timeout: 7_000 })
        .toBe(2);
      await expect.poll(() => b.world().enemies?.length).toBe(2);
      await expect
        .poll(
          () =>
            b.trace.find(({ snapshot }) =>
              snapshot.enemies?.some(({ state }) => state === "TELEGRAPH"),
            ),
          { timeout: 4000 },
        )
        .toBeDefined();
      const warning = (peer: typeof a) =>
        peer.trace.find(
          ({ snapshot }) => snapshot.chaos.event?.phase === "WARNING",
        )!;
      const spawned = (peer: typeof a) =>
        peer.trace.find(({ snapshot }) => snapshot.enemies?.length === 2)!;
      expect(warning(a).snapshot.chaos.event).toEqual(
        warning(b).snapshot.chaos.event,
      );
      expect(
        spawned(a).snapshot.enemies?.map(({ id, kind, spawnSerial }) => ({
          id,
          kind,
          spawnSerial,
        })),
      ).toEqual(
        spawned(b).snapshot.enemies?.map(({ id, kind, spawnSerial }) => ({
          id,
          kind,
          spawnSerial,
        })),
      );
      for (const { snapshot } of a.trace) {
        const same = b.trace.find(
          (frame) => frame.snapshot.clock === snapshot.clock,
        );
        if (same) expect(same.snapshot.enemies).toEqual(snapshot.enemies);
      }
      expect(JSON.stringify(b.world())).not.toMatch(
        /freezeImmuneUntil|nonce|rng|lastHit/,
      );
      if (isolated) expect(isolated.a.world().enemies).toBeUndefined();

      const slot = a.owner().slot;
      expect(slot?.id).toBe("P01");
      a.intent({ use: true, nonce: slot?.nonce });
      await expect.poll(() => a.world().enemyDeaths?.length).toBe(1);
      await expect.poll(() => b.world().enemyDeaths?.length).toBe(1);
      expect(a.world().enemyDeaths).toEqual(b.world().enemyDeaths);
      expect(a.world().enemyDeaths?.[0]).toMatchObject({
        actor: 0,
        cause: "punch",
        kind: "E01",
      });

      let reconnectMs: number | null = null;
      if (rtt === 200) {
        const start = performance.now();
        const session = b.session();
        await b.close(false);
        await expect.poll(() => a.world().bros[1]?.connected).toBe(false);
        const resumed = await disasterPeer(peerEndpoint, id, {
          resume: session.credential,
        });
        reconnectMs = Math.round(performance.now() - start);
        expect(resumed.session().id).toBe(session.id);
        expect(resumed.world().enemies?.map(({ id }) => id)).toEqual([2]);
        expect(resumed.world().enemyDeaths).toEqual(a.world().enemyDeaths);
        await resumed.close();
      }
      const samples = a.trace
        .filter(({ snapshot }) => snapshot.enemies?.length)
        .map(({ snapshot }) => Buffer.byteLength(JSON.stringify(snapshot)));
      const measured = (
        matchMaker.getLocalRoomById(id) as SandboxRoom
      ).measurements
        .slice()
        .sort((x, y) => x - y);
      const p95 = measured[Math.ceil(measured.length * 0.95) - 1];
      expect(p95).toBeLessThan(33);
      const telegraph = (peer: typeof a) =>
        peer.trace.find(({ snapshot }) =>
          snapshot.enemies?.some(({ state }) => state === "TELEGRAPH"),
        )!;
      const sample = {
        rtt,
        jitter,
        reconnectMs,
        spawnSkew: Math.round(spawned(b).at - spawned(a).at),
        warningSkew: Math.round(warning(b).at - warning(a).at),
        telegraphSkew: Math.round(telegraph(b).at - telegraph(a).at),
        averageJsonSnapshotBytes: Math.round(
          samples.reduce((sum, size) => sum + size, 0) / samples.length,
        ),
        p95: +p95.toFixed(3),
      };
      if (process.env.BTM_ENEMY_METRICS)
        appendFileSync(
          process.env.BTM_ENEMY_METRICS,
          JSON.stringify(sample) + "\n",
        );
    } finally {
      await Promise.all([
        a.close(),
        ...(rtt === 200 ? [] : [b.close()]),
        ...(isolated ? [isolated.a.close(), isolated.b.close()] : []),
      ]);
      route?.close();
    }
  },
  12000,
);
