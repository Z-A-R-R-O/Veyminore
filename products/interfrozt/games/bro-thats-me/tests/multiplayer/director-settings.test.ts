import { afterAll, beforeAll, test, expect } from "vitest";
import { startServer } from "../../server/start";
import { privatePair } from "./disaster-peers";

let server: Awaited<ReturnType<typeof startServer>>;
beforeAll(async () => {
  server = await startServer(2678, "127.0.0.1", {
    countdownTicks: 8,
    loadingTicks: 5,
  });
});
afterAll(async () => {
  await server?.server.gracefullyShutdown(false);
});

test("private host sets the frozen production director and actual power clock", async () => {
  const { a, b } = await privatePair("http://127.0.0.1:2678");
  b.room.send("lobby-action", { type: "difficulty", value: "chill" });
  a.room.send("lobby-action", { type: "difficulty", value: "cooked" });
  await expect.poll(() => b.lobby().difficulty).toBe("cooked");
  a.ready();
  b.ready();
  await expect.poll(() => b.world().round).toBe(1);
  expect(b.world().chaos.configuration).toEqual({
    difficulty: "cooked",
    powerInterval: 15,
    powerExpiry: 10,
    interval: 18,
    warning: 3,
    enemyCap: 12,
  });
  expect(b.world().nextPower).toBe(1800);
  a.room.send("lobby-action", { type: "difficulty", value: "normal" });
  const clock = b.world().clock;
  await expect.poll(() => b.world().clock).toBeGreaterThan(clock + 3);
  expect(b.world().chaos.configuration?.difficulty).toBe("cooked");
  expect(JSON.stringify(b.world().chaos)).not.toMatch(/rng|nonce/);
  const other = await privatePair("http://127.0.0.1:2678");
  other.a.room.send("lobby-action", { type: "difficulty", value: "chill" });
  await expect.poll(() => other.b.lobby().difficulty).toBe("chill");
  other.a.ready();
  other.b.ready();
  await expect.poll(() => other.b.world().round).toBe(1);
  expect(other.b.world().nextPower).toBe(3000);
  expect(b.world().nextPower).toBe(1800);
  await Promise.all([a.close(), b.close(), other.a.close(), other.b.close()]);
});
