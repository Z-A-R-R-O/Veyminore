import { appendFileSync } from "node:fs";
import { matchMaker } from "@colyseus/core";
import { afterAll, beforeAll, expect, test } from "vitest";
import { startServer } from "../../server/start";
import type { SandboxRoom } from "../../server/sandbox-room";
import { challengeMatch, challengeRules } from "../fixtures/challenge-room";
import {
  disasterPeer,
  invite,
  phase,
  privatePair,
  type Peer,
} from "./disaster-peers";
import { relay } from "./tcp-relay";

const port = 2677;
const endpoint = `http://127.0.0.1:${port}`;
const codes = [
  "AAAAAA",
  "BBBBBB",
  "CCCCCC",
  "DDDDDD",
  "EEEEEE",
  "FFFFFF",
  "GGGGGG",
  "HHHHHH",
];
const arrivals = new Map<string, Map<number, number>>();
let server: Awaited<ReturnType<typeof startServer>>;
beforeAll(async () => {
  server = await startServer(port, "127.0.0.1", {
    codeSource: () => codes.shift()!,
    privateMatch: (code, roster) =>
      challengeMatch(code < "EEEEEE" ? "C05" : "C06", roster),
    observeInput(room, player, input, received) {
      if (!input.jump) return;
      const accepted = arrivals.get(room) ?? new Map();
      if (!accepted.has(player)) accepted.set(player, received);
      arrivals.set(room, accepted);
    },
    countdownTicks: 8,
    loadingTicks: 5,
    chaosRules: challengeRules,
  });
});
afterAll(async () => {
  await server?.server.gracefullyShutdown(false);
});

async function resume(
  peer: Peer,
  observer: Peer,
  roomId: string,
  address = endpoint,
) {
  const session = peer.session();
  await peer.close(false);
  await expect
    .poll(() => observer.world().bros[session.id]?.connected, { interval: 16 })
    .toBe(false);
  const restored = await disasterPeer(address, roomId, {
    resume: session.credential,
  });
  expect(restored.session()).toMatchObject({
    id: session.id,
    epoch: session.epoch + 1,
  });
  return restored;
}

test.each([
  [0, 0, 4],
  [50, 0, 3],
  [100, 30, 2],
  [200, 30, 2],
])(
  "S01 converges at %i ms RTT, %i jitter, %i clients",
  async (rtt, jitter, count) => {
    const path = rtt ? await relay(port, rtt, jitter) : null;
    const address = path?.endpoint ?? endpoint;
    const { a, b, id } = await privatePair(endpoint, address);
    const peers = [a, b];
    try {
      while (peers.length < count)
        peers.push(
          await disasterPeer(
            endpoint,
            id,
            await invite(endpoint, a.lobby().code),
          ),
        );
      peers.forEach((peer) => peer.ready());
      await Promise.all(peers.map((peer) => phase(peer, "WARNING")));
      const warnings = peers.map(
        (peer) =>
          peer.trace.find(
            ({ snapshot }) => snapshot.chaos.event?.phase === "WARNING",
          )!.at,
      );
      await Promise.all(peers.map((peer) => phase(peer, "ACTIVE")));
      const deadline = a.world().chaos.event!.activeEnds;
      expect(deadline - a.world().chaos.event!.starts).toBe(600);
      let reconnectMs: number | null = null;
      if (rtt === 200) {
        const start = performance.now();
        peers[1] = await resume(b, a, id, address);
        reconnectMs = Math.round(performance.now() - start);
        expect(peers[1].world().chaos.event).toMatchObject({
          phase: "ACTIVE",
          activeEnds: deadline,
        });
      }
      peers.forEach((peer) => peer.intent({ jump: true }));
      // Duplicate sequence and a forged field cannot create another edge.
      a.room.send("intent", {
        seq: 1,
        epoch: a.session().epoch,
        move: 0,
        fly: 0,
        jump: true,
        use: false,
      });
      a.room.send("intent", {
        seq: 2,
        epoch: a.session().epoch,
        move: 0,
        fly: 0,
        jump: true,
        use: false,
        time: deadline - 600,
      });
      await Promise.all(peers.map((peer) => phase(peer, "RECOVERY")));
      const outcome = a.world().chaos.event!;
      const jumps = outcome.jumps.filter(
        (tick): tick is number => tick !== null,
      );
      expect(outcome.result).toBe("defused");
      expect(jumps).toHaveLength(count);
      expect(Math.max(...jumps) - Math.min(...jumps)).toBeLessThanOrEqual(60);
      expect(a.owner().ack).toBe(1);
      for (const peer of peers)
        expect(peer.world().chaos.event).toMatchObject({
          result: "defused",
          participants: outcome.participants,
          jumps: outcome.jumps,
        });
      const authority = matchMaker.getLocalRoomById(id) as SandboxRoom;
      const ticks = authority.measurements.slice().sort((a, b) => a - b);
      const observed = [...arrivals.get(id)!.values()];
      expect(observed).toHaveLength(count);
      const metrics = {
        challenge: "S01",
        serverInputSpreadMs: Math.round(
          Math.max(...observed) - Math.min(...observed),
        ),
        rtt,
        jitter,
        count,
        warningSkewMs: Math.round(
          Math.max(...warnings) - Math.min(...warnings),
        ),
        acceptedTicks: jumps,
        arrivalSpreadTicks: Math.max(...jumps) - Math.min(...jumps),
        reconnectMs,
        serverP95Ms: Number(ticks[Math.floor(ticks.length * 0.95)].toFixed(3)),
      };
      if (process.env.BTM_CHALLENGE_METRICS)
        appendFileSync(
          process.env.BTM_CHALLENGE_METRICS,
          JSON.stringify(metrics) + "\n",
        );
    } finally {
      await Promise.allSettled(peers.map((peer) => peer.close()));
      path?.close();
    }
  },
  14000,
);

test.each([
  [0, 0],
  [50, 0],
  [100, 30],
  [200, 30],
])(
  "S02 converges at %i ms RTT with %i jitter",
  async (rtt, jitter) => {
    const path = rtt ? await relay(port, rtt, jitter) : null;
    const address = path?.endpoint ?? endpoint;
    const pair = await privatePair(endpoint, address);
    const { a, id } = pair;
    let b = pair.b;
    try {
      a.ready();
      b.ready();
      await Promise.all([phase(a, "WARNING"), phase(b, "WARNING")]);
      const warningAt = [a, b].map(
        (peer) =>
          peer.trace.find(
            ({ snapshot }) => snapshot.chaos.event?.phase === "WARNING",
          )!.at,
      );
      await phase(a, "ACTIVE");
      await expect
        .poll(() => a.world().chaos.event?.stillTicks)
        .toBeGreaterThan(45);
      const before = a.world().chaos.event!;
      let reconnectMs: number | null = null;
      if (rtt === 50) {
        await b.close();
        await expect
          .poll(() => a.world().chaos.transitions.at(-1))
          .toMatchObject({
            id: "C06",
            phase: "CANCELLED",
            consequence: null,
          });
        expect(a.world().chaos.event).toBeNull();
      } else {
        if (rtt === 0 || rtt === 200) {
          const start = performance.now();
          b = await resume(b, a, id, address);
          reconnectMs = Math.round(performance.now() - start);
          expect(b.world().chaos.event).toMatchObject({
            activeEnds: before.activeEnds,
            serial: before.serial,
            participants: before.participants,
          });
          expect(b.world().chaos.event!.stillTicks!).toBeLessThan(
            before.stillTicks!,
          );
        }
        await Promise.all([phase(a, "RECOVERY"), phase(b, "RECOVERY")]);
        expect(a.world().chaos.event).toMatchObject({
          result: "held still",
          stillTicks: 360,
        });
        expect(b.world().chaos.event).toMatchObject({
          result: "held still",
          stillTicks: 360,
          serial: before.serial,
        });
      }
      if (process.env.BTM_CHALLENGE_METRICS)
        appendFileSync(
          process.env.BTM_CHALLENGE_METRICS,
          JSON.stringify({
            challenge: "S02",
            rtt,
            jitter,
            warningSkewMs: Math.round(Math.abs(warningAt[1] - warningAt[0])),
            reconnectMs,
            result: rtt === 50 ? "cancelled on leave" : "held still",
          }) + "\n",
        );
    } finally {
      await Promise.allSettled([a.close(), b.close()]);
      path?.close();
    }
  },
  16000,
);
