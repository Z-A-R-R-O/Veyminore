import { appendFileSync } from "node:fs";
import { announceChaos, chaosTuning } from "../../src/domain/chaos";
import { sandboxTuning } from "../../src/domain/movement";
import { Client, type Room } from "@colyseus/sdk";
import { matchMaker } from "@colyseus/core";
import { afterAll, beforeAll, expect, test } from "vitest";
import { relay } from "./tcp-relay";
import { startServer } from "../../server/start";
import type { VoiceService } from "../../server/voice";
import { SandboxRoom, type SandboxOptions } from "../../server/sandbox-room";
import { IntentBuffer } from "../../server/intent-buffer";
import { createSandbox } from "../../src/domain/movement";
import { issuePower } from "../../src/domain/powers";
import type {
  Input,
  Owner,
  Session,
  Snapshot,
} from "../../src/network/protocol";

const port = 2671;
const endpoint = `http://127.0.0.1:${port}`;
let service: Awaited<ReturnType<typeof startServer>>;
const joined = new Set<Room>();

beforeAll(async () => {
  service = await startServer(port);
}, 15_000);
afterAll(async () => {
  await Promise.allSettled([...joined].map((room) => room.leave()));
  await service?.server.gracefullyShutdown(false);
});

async function createRoom(options: SandboxOptions = {}) {
  const created = await matchMaker.createRoom("sandbox", options);
  return created.roomId;
}

async function join(id: string, url = endpoint, resume?: string) {
  const room = await new Client(url).joinById(id, resume ? { resume } : {});
  room.reconnection.enabled = false;
  joined.add(room);
  const raw: Buffer[] = [];
  const transport = room.connection.events;
  const decode = transport.onmessage;
  transport.onmessage = (event) => {
    raw.push(Buffer.from(event.data as ArrayBuffer));
    decode?.(event);
  };
  let session!: Session;
  let own!: Owner;
  let world!: Snapshot;
  let seq = 0;
  let snapshots = 0;
  const effects = new Map<number, Snapshot["effects"][number]>();
  room.onMessage<Session>("session", (value) => {
    session = value;
  });
  room.onMessage<Owner>("owner", (value) => {
    own = value;
  });
  room.onMessage<Snapshot>("world", (value) => {
    world = value;
    snapshots++;
    for (const effect of value.effects) effects.set(effect.seq, effect);
  });
  await expect.poll(() => Boolean(session && world && own)).toBe(true);
  return {
    room,
    raw,
    effects,
    session: () => session,
    world: () => world,
    own: () => own,
    count: () => snapshots,
    send(patch: Partial<Input> = {}) {
      const packet: Input = {
        seq: ++seq,
        epoch: session.epoch,
        move: 0,
        fly: 0,
        jump: false,
        use: false,
        ...patch,
      };
      room.send("intent", packet);
      return packet.seq;
    },
    async close() {
      await room.leave();
      joined.delete(room);
    },
  };
}

const position = (peer: Awaited<ReturnType<typeof join>>, id: number) =>
  peer.world().bros[id]!;
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
const p95 = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return (
    Math.round((sorted[Math.ceil(sorted.length * 0.95) - 1] ?? 0) * 100) / 100
  );
};

function onFloor(x1 = 625, x2 = 752) {
  const state = createSandbox(372, { lava: [] });
  Object.assign(state.bros[0], { x: x1, feet: 448, facing: 1 });
  Object.assign(state.bros[1], { x: x2, feet: 448, facing: -1 });
  Object.assign(state.bros[3], { x: 374, feet: 448, facing: -1 });
  return state;
}

test("input buffer coalesces movement, preserves edges and rejects invalid, replay and stale frames", () => {
  const input = new IntentBuffer(3);
  const first: Input = {
    seq: 1,
    epoch: 3,
    move: -1,
    fly: 0,
    jump: true,
    use: false,
  };
  expect(input.receive(first, 1)).toBe("accepted");
  expect(input.receive(first, 2)).toBe("stale");
  expect(input.receive({ ...first, seq: 2, epoch: 2 }, 2)).toBe("stale");
  expect(input.receive({ ...first, seq: 2, playerId: 1 }, 2)).toBe("invalid");
  expect(input.receive({ ...first, seq: 2, move: 4 }, 2)).toBe("invalid");
  expect(input.receive({ ...first, seq: 2, jump: false, use: true }, 3)).toBe(
    "accepted",
  );
  expect(input.receive({ ...first, seq: 3, move: 1, jump: false }, 4)).toBe(
    "accepted",
  );
  expect(input.take(5)).toMatchObject({ jump: true, use: false, move: 1 });
  expect(input.ack).toBe(1);
  expect(input.take(6)).toMatchObject({ jump: false, use: true, move: 1 });
  expect(input.ack).toBe(3);
  expect(input.take(255).move).toBe(0);
  let limited = 0;
  for (let seq = 4; seq < 80; seq++)
    if (input.receive({ ...first, seq, jump: false }, 260) === "limited")
      limited++;
  expect(limited).toBeGreaterThan(40);
});

test("four real connections receive distinct private slots, reject capacity and isolate room credentials", async () => {
  const id = await createRoom({
    initial() {
      const state = onFloor();
      state.powers.nextAt = 240;
      return state;
    },
  });
  const peers: Awaited<ReturnType<typeof join>>[] = [];
  for (let i = 0; i < 4; i++) peers.push(await join(id));
  expect(peers.map((peer) => peer.session().id)).toEqual([0, 1, 2, 3]);
  await expect(new Client(endpoint).joinById(id)).rejects.toThrow();
  await expect
    .poll(() => peers[0].world().tick, { timeout: 6500 })
    .toBeGreaterThanOrEqual(244);
  expect(
    peers.map((peer) => ({
      tick: peer.world().tick,
      lives: peer.world().bros.map((bro) => bro?.life),
      slot: peer.own().slot,
    })),
  ).toEqual(
    peers.map((peer) => ({
      tick: peer.world().tick,
      lives: ["ALIVE", "ALIVE", "ALIVE", "ALIVE"],
      slot: expect.objectContaining({ issued: 240 }),
    })),
  );
  const resolved = peers.map((peer) => peer.own().slot!);
  expect(new Set(resolved.map(({ id }) => id)).size).toBe(4);
  expect(new Set(resolved.map(({ issued }) => issued))).toEqual(new Set([240]));
  for (const [i, peer] of peers.entries()) {
    const allFrames = Buffer.concat(peer.raw);
    expect(allFrames.includes(Buffer.from(resolved[i].id))).toBe(true);
    for (const slot of resolved.filter((_, id) => id !== i)) {
      expect(allFrames.includes(Buffer.from(slot.id))).toBe(false);
    }
    for (const frame of peer.raw.filter((item) =>
      item.includes(Buffer.from("world")),
    )) {
      for (const key of [
        "nonce",
        "rng",
        "seed",
        "credential",
        "energy",
        "slots",
        "ack",
      ]) {
        expect(frame.includes(Buffer.from(key)), key).toBe(false);
      }
    }
    expect(peer.world().effects).toEqual([]);
    expect(peer.world().bros.every(Boolean)).toBe(true);
  }

  const first = peers[0];
  const oldNonce = resolved[0].nonce;
  const wrong = first.send({ use: true, nonce: resolved[1].nonce });
  await expect.poll(() => first.own().ack).toBeGreaterThanOrEqual(wrong);
  expect(first.own().slot?.nonce).toBe(oldNonce);
  const fired = first.send({ use: true, nonce: oldNonce });
  await expect.poll(() => first.own().ack).toBeGreaterThanOrEqual(fired);
  await expect.poll(() => first.own().slot).toBeNull();
  first.send({ use: true, nonce: oldNonce });
  await expect
    .poll(() =>
      [...peers[1].effects.values()].filter((e) => e.kind === "power"),
    )
    .toHaveLength(1);
  expect(
    [...peers[1].effects.values()].find((e) => e.kind === "power")?.data,
  ).not.toHaveProperty("nonce");
  const other = await createRoom();
  await expect(
    new Client(endpoint).joinById(other, {
      resume: first.session().credential,
    }),
  ).rejects.toThrow();
  const isolated = await join(other);
  expect(isolated.world().bros.filter(Boolean)).toHaveLength(1);
  expect(isolated.world().tick).toBe(0);
  await isolated.close();
  await Promise.all(peers.map((peer) => peer.close()));
}, 14_000);

test("real clients move independently, block, push, stack, carry and trade punches", async () => {
  const id = await createRoom({
    initial() {
      const state = onFloor(806, 875);
      return state;
    },
  });
  const a = await join(id);
  const b = await join(id);
  expect([a.session().id, b.session().id]).toEqual([0, 1]);
  await expect.poll(() => a.world().bros.filter(Boolean).length).toBe(2);
  for (let i = 0; i < 5; i++) {
    a.send({ move: 1 });
    b.send({ move: -1 });
    await wait(60);
  }
  await expect.poll(() => position(a, 1).x - position(a, 0).x).toBeLessThan(56);
  expect(position(a, 1).x - position(a, 0).x).toBeGreaterThanOrEqual(54 - 1e-6);
  const beforePush = position(a, 1).x;
  b.send();
  for (let i = 0; i < 3; i++) {
    a.send({ move: 1 });
    await wait(60);
  }
  await expect.poll(() => position(a, 1).x).toBeGreaterThan(beforePush + 15);
  a.send();
  // Jump before translating, then cross the other player's head.
  a.send({ jump: true, move: 1 });
  await wait(140);
  for (let i = 0; i < 7; i++) {
    if (Math.abs(position(a, 0).x - position(a, 1).x) < 18) break;
    a.send({ move: 1 });
    await wait(85);
  }
  a.send();
  await expect
    .poll(() => ({
      support: position(a, 0).support,
      x: position(a, 0).x,
      feet: position(a, 0).feet,
      baseX: position(a, 1).x,
    }))
    .toMatchObject({ support: 1 });

  const stacked = position(a, 0).x;
  for (let i = 0; i < 3; i++) {
    b.send({ move: -1 });
    await wait(65);
  }
  b.send();
  await expect.poll(() => position(a, 0).x).toBeLessThan(stacked - 12);
  expect(position(a, 0).support).toBe(1);
  a.send({ jump: true });
  await expect.poll(() => position(a, 0).support).toBeNull();
  await a.close();
  await b.close();

  const punching = await createRoom({ initial: () => onFloor(640, 702) });
  const c = await join(punching);
  const d = await join(punching);
  c.send({ use: true });
  d.send({ use: true });
  await expect
    .poll(() => [...d.effects.values()].filter(({ kind }) => kind === "hit"))
    .toHaveLength(2);
  expect(c.own().energy).toBe(80);
  expect(d.own().energy).toBe(80);
  expect(c.own().useLockedUntil).toBeGreaterThan(c.world().tick);
  expect(position(d, 0).movementLockedUntil).toBeGreaterThan(d.world().tick);
  expect(position(d, 1).movementLockedUntil).toBeGreaterThan(d.world().tick);
  expect([...c.effects.values()].filter(({ kind }) => kind === "hit")).toEqual(
    [...d.effects.values()].filter(({ kind }) => kind === "hit"),
  );
  await c.close();
  await d.close();
}, 12_000);

test("reservation keeps a vulnerable avatar and forced locked power, rotates credentials and preserves death", async () => {
  const id = await createRoom({
    initial() {
      const state = onFloor(436, 680);
      state.bros[0].facing = -1;
      state.bros[0].fighter.energy = 0;
      state.bros[0].fighter.regenAfter = 500;
      state.bros[0].fighter.useLockedUntil = 500;
      issuePower(state.powers, 0, "P03", 0, 72);
      return state;
    },
  });
  const a = await join(id);
  const b = await join(id);
  const first = a.session();
  expect(a.own().slot).toMatchObject({ id: "P03", expires: 72 });
  await expect.poll(() => b.world().tick).toBeGreaterThan(0);
  await a.close();
  await expect.poll(() => position(b, 0).connected).toBe(false);
  await expect
    .poll(() => b.world().tick, { timeout: 2500 })
    .toBeGreaterThan(75);
  await expect
    .poll(() => [...b.effects.values()].filter(({ kind }) => kind === "power"))
    .toHaveLength(1);
  expect(
    [...b.effects.values()].find(({ kind }) => kind === "power"),
  ).toMatchObject({ tick: 72, data: { owner: 0, mode: "forced" } });
  const resumed = await join(id, endpoint, first.credential);
  expect(resumed.session()).toMatchObject({
    id: first.id,
    epoch: first.epoch + 1,
  });
  expect(resumed.session().credential).not.toBe(first.credential);
  expect(resumed.own().slot).toBeNull();
  expect(resumed.own().energy).toBe(0);
  resumed.send({ epoch: first.epoch, move: -1 });
  await wait(120);
  expect(resumed.own().ack).toBe(0);
  await expect(
    new Client(endpoint).joinById(id, { resume: first.credential }),
  ).rejects.toThrow();
  for (let i = 0; i < 24 && position(b, 0).life === "ALIVE"; i++) {
    resumed.send({ move: 1 });
    await wait(100);
  }
  await expect.poll(() => position(b, 0).life).toBe("GHOST");
  const second = resumed.session();
  await resumed.close();
  await expect.poll(() => position(b, 0).connected).toBe(false);
  const ghost = await join(id, endpoint, second.credential);
  expect(position(ghost, 0).life).toBe("GHOST");
  expect(ghost.own().slot).toBeNull();
  expect(
    [...b.effects.values()].filter(({ kind }) => kind === "death"),
  ).toHaveLength(1);
  await ghost.close();
  await b.close();
}, 12_000);

test("expiry retires a seat, input silence releases movement and payload bound disconnects only the sender", async () => {
  const id = await createRoom({ initial: onFloor, reservationMs: 400 });
  const a = await join(id);
  const b = await join(id);
  a.send({ move: -1 });
  await wait(430);
  const stopped = position(b, 0).x;
  await wait(180);
  expect(position(b, 0).x).toBeCloseTo(stopped, 0);
  const saved = a.session().credential;
  await a.close();
  await expect.poll(() => b.world().bros[0]).toBeNull();
  await expect(
    new Client(endpoint).joinById(id, { resume: saved }),
  ).rejects.toThrow();
  const c = await join(id);
  c.room.send("intent", { data: "x".repeat(4096) });
  await expect
    .poll(() => b.world().bros[c.session().id]?.connected ?? false)
    .toBe(false);
  expect(b.world().bros[1]?.connected).toBe(true);
  await c.close().catch(() => undefined);
  await b.close();
});

test.each([
  [0, 0],
  [50, 0],
  [100, 30],
  [200, 30],
])(
  "real TCP connections converge at %ims added RTT and %ims jitter spread",
  async (rtt, jitter) => {
    const route = rtt ? await relay(port, rtt, jitter) : null;
    const id = await createRoom({
      initial() {
        const state = onFloor(850, 850);
        Object.assign(state.bros[1], { feet: 374, support: 0 });
        return state;
      },
    });
    try {
      const a = await join(id, route?.endpoint);
      const b = await join(id);
      await expect.poll(() => a.world().bros[1]?.support).toBe(0);
      const samples = [];
      const drift = [];
      const started = performance.now();
      const firstFrames = a.raw.length;
      const firstSnapshots = a.count();
      const firstClock = a.world().clock;
      for (let i = 0; i < 5; i++) {
        const start = performance.now();
        const seq = a.send({ move: i % 2 === 0 ? 1 : -1 });
        while (a.own().ack < seq && performance.now() - start < 1500)
          await wait(7);
        expect(a.own().ack).toBeGreaterThanOrEqual(seq);
        samples.push(performance.now() - start);
        expect(position(a, 1).support).toBe(0);
        drift.push(Math.abs(position(a, 1).x - position(a, 0).x));
      }
      a.send();
      await wait(430 + rtt);
      const error = Math.abs(position(a, 0).x - position(b, 0).x);
      const server = (matchMaker.getLocalRoomById(id) as SandboxRoom)
        .measurements;
      const duration = (performance.now() - started) / 1000;
      const metrics = {
        rtt,
        jitter,
        ackP95Ms: p95(samples),
        serverP95Ms: p95(server),
        convergenceX: error,
        stackDriftMax: Math.max(...drift),
        dispatcherHz: Math.round((a.world().clock - firstClock) / duration),
        snapshotsPerSecond: Math.round((a.count() - firstSnapshots) / duration),
        inboundBytesPerSecond: Math.round(
          a.raw
            .slice(firstFrames)
            .reduce((sum, frame) => sum + frame.length, 0) / duration,
        ),
      };
      if (process.env.BTM_NETWORK_METRICS)
        appendFileSync(
          process.env.BTM_NETWORK_METRICS,
          JSON.stringify(metrics) + "\n",
        );
      expect(error).toBeLessThan(1);
      expect(metrics.serverP95Ms).toBeLessThan(33);
      expect(metrics.dispatcherHz).toBeGreaterThanOrEqual(26);
      expect(metrics.dispatcherHz).toBeLessThanOrEqual(34);
      expect(metrics.stackDriftMax).toBeLessThan(1);
      await a.close();
      await b.close();
    } finally {
      route?.close();
    }
  },
  15_000,
);

test("reconnect restores a still-secret slot and its original deadline", async () => {
  const id = await createRoom({
    initial() {
      const state = onFloor();
      issuePower(state.powers, 0, "P02", 0, 800);
      issuePower(state.powers, 1, "P04", 0, 800);
      return state;
    },
  });
  const a = await join(id);
  const b = await join(id);
  const old = a.session();
  const slot = a.own().slot;
  await a.close();
  await expect.poll(() => position(b, 0).connected).toBe(false);
  const resumed = await join(id, endpoint, old.credential);
  expect(resumed.own().slot).toEqual(slot);
  expect(resumed.own().slot).toMatchObject({ id: "P02", expires: 800 });
  expect(resumed.session()).toMatchObject({ id: 0, epoch: 2 });
  expect(Buffer.concat(resumed.raw).includes(Buffer.from("P04"))).toBe(false);
  expect(Buffer.concat(b.raw).includes(Buffer.from("P02"))).toBe(false);
  await resumed.close();
  await b.close();
});

test("two independent inputs resolve the server's Everybody Jump and clients agree on terrain", async () => {
  for (const type of ["C05", "C02"] as const) {
    const id = await createRoom({
      initial() {
        const state = onFloor();
        for (const bro of state.bros.slice(2)) bro.life = "GHOST";
        const allowed = announceChaos(
          state.chaos,
          type,
          state.bros,
          state.mode,
          state.lava,
          0,
          sandboxTuning,
          { ...chaosTuning, warning: 0.3 },
          type === "C02" ? "east" : undefined,
        );
        if (!allowed) throw new Error("Unsafe integration fixture");
        return state;
      },
    });
    const a = await join(id);
    const b = await join(id);
    await expect
      .poll(() => [a.world().chaos.event?.phase, b.world().chaos.event?.phase])
      .toEqual(["ACTIVE", "ACTIVE"]);
    expect(a.world().chaos.event).toEqual(b.world().chaos.event);
    if (type === "C05") {
      a.send({ jump: true });
      b.send({ jump: true });
      await expect
        .poll(() => [
          a.world().chaos.event?.result,
          b.world().chaos.event?.result,
        ])
        .toEqual(["defused", "defused"]);
      const [first, second] = a.world().chaos.event!.jumps;
      expect(Math.abs(first! - second!)).toBeLessThanOrEqual(60);
    } else {
      expect(a.world().chaos.event?.block).toBe("east");
    }
    await a.close();
    await b.close();
  }
}, 12_000);

test("real wire rejects malformed, forged and replayed intents and bounds a flood", async () => {
  const id = await createRoom({ initial: onFloor });
  const a = await join(id);
  const b = await join(id);
  await expect.poll(() => a.world().tick).toBeGreaterThan(0);
  const origin = position(b, 1).x;
  const packet = {
    seq: 1,
    epoch: a.session().epoch,
    move: 0,
    fly: 0,
    jump: false,
    use: false,
  };
  for (const bad of [
    null,
    [],
    { ...packet, move: 2 },
    { ...packet, playerId: 1 },
    { ...packet, x: 999 },
    { ...packet, epoch: 99 },
    { ...packet, nonce: 3 },
  ]) {
    a.room.send("intent", bad);
  }
  await wait(125);
  expect(a.own().ack).toBe(0);
  expect(position(b, 1).x).toBe(origin);
  a.room.send("intent", packet);
  await expect.poll(() => a.own().ack).toBe(1);
  a.room.send("intent", { ...packet, use: true });
  await wait(100);
  expect(a.own().energy).toBe(100);
  for (let seq = 2; seq <= 100; seq++)
    a.room.send("intent", { ...packet, seq });
  await expect.poll(() => a.own().ack).toBeGreaterThan(1);
  expect(a.own().ack).toBeLessThan(100);
  await a.close();
  await b.close();
});

test("voice is scoped to the current connection and its grant is removed on leave", async () => {
  const removed: string[] = [];
  const grants: string[] = [];
  const voice: VoiceService = {
    async issue(member) {
      return {
        url: "ws://127.0.0.1:7880",
        token: `${member.room}/${member.identity}`,
      };
    },
    async activate(member, sid) {
      if (sid !== "PA_valid") throw new Error("Participant mismatch");
      grants.push(member.identity);
    },
    async remove(member) {
      removed.push(member.identity);
    },
  };
  const [roomA, roomB] = await Promise.all([
    createRoom({ voice }),
    createRoom({ voice }),
  ]);
  const a = await join(roomA);
  const b = await join(roomB);
  let tokenA: string | undefined;
  let tokenB: string | undefined;
  let active: boolean | undefined;
  let unavailable = false;
  a.room.onMessage("voice-access", (payload) => {
    tokenA = payload.token ?? tokenA;
    unavailable ||= !!payload.unavailable;
  });
  a.room.onMessage("voice-active", (payload) => {
    active = payload.active;
  });
  b.room.onMessage("voice-access", (payload) => {
    tokenB = payload.token;
  });
  a.room.send("voice-request", { request: 1, room: roomB, identity: "Blue" });
  a.room.send("voice-ready", "PA_valid");
  await wait(120);
  expect(tokenA).toBeUndefined();
  expect(grants).toEqual([]);
  a.room.send("voice-request", 1);
  await expect.poll(() => tokenA).toMatch(new RegExp(`^btm-${roomA}/bro-0-`));
  expect(tokenB).toBeUndefined();
  b.room.send("voice-request", 1);
  await expect.poll(() => tokenB).toMatch(new RegExp(`^btm-${roomB}/bro-0-`));
  a.room.send("voice-ready", "PA_valid");
  await expect.poll(() => active).toBe(true);
  const identity = tokenA!.split("/")[1];
  expect(grants).toEqual([identity]);
  a.room.send("voice-request", 2);
  await expect.poll(() => unavailable).toBe(true);
  const resume = a.session().credential;
  await a.close();
  await expect.poll(() => removed).toContain(identity);
  const rejoined = await join(roomA, endpoint, resume);
  expect(rejoined.session().epoch).toBe(2);
  await expect.poll(() => rejoined.world().clock).toBeGreaterThan(3);
  expect(grants).toEqual([identity]);
  await rejoined.close();
  await b.close();
});

test("expanded slots stay private on a delayed socket and a disconnected owner arms a shield at expiry", async () => {
  const id = await createRoom({
    initial() {
      const state = onFloor();
      issuePower(state.powers, 0, "P07", 0, 240);
      issuePower(state.powers, 1, "P05", 0, 900);
      state.bros[0].fighter.useLockedUntil = 400;
      return state;
    },
  });
  const route = await relay(port, 100, 30);
  try {
    const a = await join(id);
    const b = await join(id, route.endpoint);
    const credential = a.session().credential;
    expect(a.own().slot?.id).toBe("P07");
    expect(b.own().slot?.id).toBe("P05");
    expect(Buffer.concat(b.raw).includes(Buffer.from("P07"))).toBe(false);
    expect(Buffer.concat(a.raw).includes(Buffer.from("P05"))).toBe(false);
    await a.close();
    await expect.poll(() => position(b, 0).connected).toBe(false);
    await expect
      .poll(
        () => [...b.effects.values()].filter(({ kind }) => kind === "power"),
        { timeout: 5000 },
      )
      .toMatchObject([
        { tick: 240, data: { id: "P07", mode: "forced", owner: 0 } },
      ]);
    expect(position(b, 0).shieldUntil).toBe(840);
    const resumed = await join(id, endpoint, credential);
    expect(resumed.own().slot).toBeNull();
    expect(position(resumed, 0).shieldUntil).toBe(840);
    expect(Buffer.concat(resumed.raw).includes(Buffer.from("P05"))).toBe(false);
    await resumed.close();
    await b.close();
  } finally {
    route.close();
  }
}, 12000);
