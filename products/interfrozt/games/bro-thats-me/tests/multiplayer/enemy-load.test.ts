import { appendFileSync } from "node:fs";
import { matchMaker } from "@colyseus/core";
import { afterAll, beforeAll, expect, test } from "vitest";
import { startServer } from "../../server/start";
import type { SandboxRoom } from "../../server/sandbox-room";
import { createEnemies, makeEnemy } from "../../src/domain/enemies";
import { configureDifficulty, createSandbox } from "../../src/domain/movement";
import { privatePair } from "./disaster-peers";

const port = 2681;
let server: Awaited<ReturnType<typeof startServer>>;
beforeAll(async () => {
  server = await startServer(port, "127.0.0.1", {
    countdownTicks: 8,
    loadingTicks: 5,
    privateMatch() {
      const state = createSandbox(31, { lava: [], powersEnabled: false });
      configureDifficulty(state, "cooked");
      state.enemies = createEnemies();
      const points = [
        [106, 448],
        [190, 448],
        [275, 448],
        [392, 448],
        [554, 448],
        [642, 448],
        [736, 448],
        [850, 448],
        [155, 322],
        [307, 322],
        [590, 264],
        [771, 264],
      ];
      state.enemies.active = points.map(([x, feet], id) =>
        makeEnemy(id + 1, id % 2 ? "E02" : "E01", x, feet, 0, 0),
      );
      state.enemies.nextId = 13;
      return state;
    },
  });
});
afterAll(async () => {
  await server?.server.gracefullyShutdown(false);
});

test("maximum Cooked population stays bounded under real two-peer snapshots", async () => {
  const { a, b, id } = await privatePair(`http://127.0.0.1:${port}`);
  try {
    a.ready();
    b.ready();
    await expect
      .poll(() => b.world().tick, { timeout: 4000 })
      .toBeGreaterThan(120);
    expect(b.world().enemies).toHaveLength(12);
    const worlds = b.trace.filter(
      ({ snapshot }) => snapshot.enemies?.length === 12,
    );
    expect(worlds.length).toBeGreaterThan(12);
    const elapsed = (worlds.at(-1)!.at - worlds[0].at) / 1000;
    const jsonBytes = worlds.reduce(
      (sum, { snapshot }) => sum + Buffer.byteLength(JSON.stringify(snapshot)),
      0,
    );
    const ticks = (matchMaker.getLocalRoomById(id) as SandboxRoom).measurements
      .slice()
      .sort((a, b) => a - b);
    const p95 = ticks[Math.ceil(ticks.length * 0.95) - 1];
    expect(p95).toBeLessThan(33);
    if (process.env.BTM_ENEMY_METRICS)
      appendFileSync(
        process.env.BTM_ENEMY_METRICS,
        JSON.stringify({
          enemies: 12,
          p95: +p95.toFixed(3),
          snapshots: worlds.length,
          hertz: +(worlds.length / elapsed).toFixed(1),
          averageJsonSnapshotBytes: Math.round(jsonBytes / worlds.length),
          jsonBytesPerSecond: Math.round(jsonBytes / elapsed),
        }) + "\n",
      );
  } finally {
    await Promise.all([a.close(), b.close()]);
  }
});
