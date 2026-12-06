import { afterAll, beforeAll, expect, test } from "vitest";
import { startServer } from "../../server/start";
import { privatePair } from "./disaster-peers";

const ordinaryPort = 2680;
let server: Awaited<ReturnType<typeof startServer>>;
beforeAll(async () => {
  server = await startServer(ordinaryPort, "127.0.0.1", {
    seedSource: () => 1536,
    countdownTicks: 8,
    loadingTicks: 5,
  });
});
afterAll(async () => {
  await server?.server.gracefullyShutdown(false);
});

test("ordinary private matches schedule and consume live C04 at Cooked timing", async () => {
  const { a, b } = await privatePair(`http://127.0.0.1:${ordinaryPort}`);
  expect(a.world().enemies).toBeUndefined();
  a.room.send("lobby-action", { type: "mode", value: "sparring" });
  a.room.send("lobby-action", { type: "difficulty", value: "cooked" });
  await expect.poll(() => b.lobby().difficulty).toBe("cooked");
  a.ready();
  b.ready();
  try {
    await expect
      .poll(() => a.world().enemies, { timeout: 26_000 })
      .toHaveLength(2);
    expect(
      b.trace.find(({ snapshot }) => snapshot.chaos.event?.id === "C04")
        ?.snapshot.chaos.event,
    ).toMatchObject({ starts: 2520, announced: 2160, phase: "WARNING" });
    expect(a.world().enemies?.map(({ kind }) => kind)).toEqual(["E01", "E02"]);
    await expect
      .poll(() => b.world().enemies?.map(({ id }) => id))
      .toEqual([1, 2]);
    await expect.poll(() => a.world().chaos.event?.phase).toBe("RECOVERY");
    expect(a.world().enemies).toHaveLength(2);
  } finally {
    await Promise.all([a.close(), b.close()]);
  }
}, 32_000);
