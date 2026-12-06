import { createSandbox } from "../../src/domain/movement";
import { issuePower } from "../../src/domain/powers";
import { Client, type Room } from "@colyseus/sdk";
import { afterAll, beforeAll, expect, test } from "vitest";
import { startServer } from "../../server/start";
import {
  roomProtocol,
  type Lobby,
  type LobbyAction,
} from "../../src/network/lobby";
import type { Owner, Session, Snapshot } from "../../src/network/protocol";

const endpoint = "http://127.0.0.1:2672";
const rooms = new Set<Room>();
const removed: string[] = [];
let server: Awaited<ReturnType<typeof startServer>>;
const codes = [
  "AAAAAA",
  "AAAAAA",
  "BBBBBB",
  "CCCCCC",
  "DDDDDD",
  "EEEEEE",
  "FFFFFF",
  "GGGGGG",
  "HHHHHH",
];

beforeAll(async () => {
  server = await startServer(2672, "127.0.0.1", {
    initial() {
      const state = createSandbox(25);
      Object.assign(state.bros[0], { x: 490, feet: 500, grounded: false });
      issuePower(state.powers, 1, "P04", 0, 1000);
      return state;
    },
    codeSource: () => codes.shift() ?? "JJJJJJ",
    reservationMs: 1500,
    emptyMs: 1600,
    countdownTicks: 18,
    loadingTicks: 8,
    voice: {
      async issue(member) {
        return { url: "ws://127.0.0.1:7880", token: member.room };
      },
      async activate() {},
      async remove(member) {
        removed.push(member.room);
      },
    },
  });
});
afterAll(async () => {
  await Promise.allSettled([...rooms].map((room) => room.leave()));
  await server?.server.gracefullyShutdown(false);
});

const request = (path = "", version = roomProtocol) =>
  fetch(endpoint + "/private" + path, {
    method: "POST",
    headers: { "X-BTM-Protocol": version },
  });
async function invitation(path = "") {
  const response = await request(path);
  expect(response.ok).toBe(true);
  return (await response.json()) as { roomId: string; ticket: string };
}

async function connect(
  roomId: string,
  access: { ticket: string } | { resume: string },
) {
  const room = await new Client(endpoint).joinById(roomId, {
    version: roomProtocol,
    ...access,
  });
  room.reconnection.enabled = false;
  rooms.add(room);
  let lobby!: Lobby;
  let session!: Session;
  let world!: Snapshot;
  let owner!: Owner;
  const voice: string[] = [];
  const effects: Snapshot["effects"] = [];
  room.onMessage<Lobby>("lobby", (value) => {
    lobby = value;
  });
  room.onMessage<Session>("session", (value) => {
    session = value;
  });
  room.onMessage<Snapshot>("world", (value) => {
    world = value;
    effects.push(...value.effects);
  });
  room.onMessage<Owner>("owner", (value) => {
    owner = value;
  });
  room.onMessage<{ token: string }>("voice-access", (value) =>
    voice.push(value.token),
  );
  await expect
    .poll(() => Boolean(lobby && session && world && owner))
    .toBe(true);
  return {
    room,
    lobby: () => lobby,
    session: () => session,
    world: () => world,
    owner: () => owner,
    effects,
    voice,
    action: (action: LobbyAction) => room.send("lobby-action", action),
    async close(consented = true) {
      await room.leave(consented);
      rooms.delete(room);
    },
  };
}
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const ready = { type: "ready", value: true } as const;
const unready = { type: "ready", value: false } as const;

test("separate private rooms retry a code collision and isolate invitation, credentials and voice", async () => {
  const inviteA = await invitation();
  const inviteB = await invitation();
  expect((await request("/AAAAAA")).status).toBe(404);
  const a = await connect(inviteA.roomId, inviteA);
  const b = await connect(inviteB.roomId, inviteB);
  expect(a.lobby().code).toBe("AAAAAA");
  expect(b.lobby().code).toBe("BBBBBB");
  expect(inviteA.roomId).not.toBe(inviteB.roomId);
  expect((await request("/INVALID")).status).toBe(404);
  expect((await request("/AAAAAA", "999")).status).toBe(426);
  await expect(
    new Client(endpoint).joinById(inviteA.roomId, {
      version: roomProtocol,
      code: "AAAAAA",
    }),
  ).rejects.toThrow(/invitation/);
  await expect(
    new Client(endpoint).joinById(inviteA.roomId, {
      version: "999",
      ticket: inviteA.ticket,
    }),
  ).rejects.toThrow(/protocol/);
  await expect(
    new Client(endpoint).joinById(inviteA.roomId, {
      version: roomProtocol,
      ticket: inviteA.ticket,
    }),
  ).rejects.toThrow(/invitation/);
  await expect(
    new Client(endpoint).joinById(inviteB.roomId, {
      version: roomProtocol,
      resume: a.session().credential,
    }),
  ).rejects.toThrow(/Reservation/);
  a.room.send("voice-request", 1);
  await expect.poll(() => a.voice).toEqual([`btm-${inviteA.roomId}`]);
  expect(b.voice).toEqual([]);
  b.room.send("voice-request", 1);
  await expect.poll(() => b.voice).toEqual([`btm-${inviteB.roomId}`]);
  expect(a.owner().slot).toBeNull();
  expect(b.owner().slot).toBeNull();
  await a.close();
  await b.close();
  await expect
    .poll(() => removed)
    .toEqual(expect.arrayContaining(a.voice.concat(b.voice)));
  await expect
    .poll(async () => (await request("/AAAAAA")).status, {
      timeout: 3500,
      interval: 275,
    })
    .toBe(404);
});

test("four sockets enforce capacity, host and color ownership, and ready gates the one-time start", async () => {
  const initial = await invitation();
  const a = await connect(initial.roomId, initial);
  const code = a.lobby().code;
  const join = async () =>
    connect(initial.roomId, await invitation("/" + code));
  const b = await join();
  const c = await join();
  const d = await join();
  await expect.poll(() => a.lobby().roster.length).toBe(4);
  const full = await request("/" + code);
  expect(full.status).toBe(409);
  expect(await full.json()).toEqual({ message: "Room full" });
  b.room.send("lobby-action", {
    type: "ready",
    value: true,
    player: a.session().id,
  });
  b.action({ type: "mode", value: "sparring" });
  b.action({ type: "difficulty", value: "cooked" });
  await sleep(160);
  expect(a.lobby().mode).toBe("cooperative");
  expect(a.lobby().difficulty).toBe("normal");
  expect(a.lobby().roster.every(({ ready: memberReady }) => !memberReady)).toBe(
    true,
  );
  b.action({ type: "color", value: 0 });
  await sleep(160);
  expect(a.lobby().roster.map(({ color }) => color)).toEqual([0, 1, 2, 3]);
  a.action({ type: "mode", value: "sparring" });
  await expect.poll(() => b.lobby().mode).toBe("sparring");
  a.action({ type: "difficulty", value: "cooked" });
  await expect.poll(() => b.lobby().difficulty).toBe("cooked");
  a.action(ready);
  b.action(ready);
  c.action(ready);
  await sleep(780);
  expect(a.lobby().phase).toBe("LOBBY");
  d.action(ready);
  await expect
    .poll(() => a.lobby().phase, { interval: 25 })
    .toBe("READY_COUNTDOWN");
  c.action(unready);
  await expect.poll(() => a.lobby().phase).toBe("LOBBY");
  await sleep(760);
  expect(a.world().round).toBe(0);
  expect(a.world().lava).toHaveLength(0);
  c.action(ready);
  await expect.poll(() => a.lobby().phase, { interval: 25 }).toBe("LOADING");
  await expect.poll(() => a.lobby().phase).toBe("PLAYING");
  expect(a.world().round).toBe(1);
  const started = a.world().tick;
  a.action(unready);
  await expect.poll(() => b.world().tick).toBeGreaterThan(started);
  expect(a.world().round).toBe(1);
  await d.close();
  const startedRoom = await request("/" + code);
  expect(startedRoom.status).toBe(409);
  expect(await startedRoom.json()).toEqual({
    message: "Match already started",
  });
  await Promise.all([a.close(), b.close(), c.close()]);
});

test("host migrates on loss and reconnect restores the reserved seat with a new epoch", async () => {
  const invite = await invitation();
  const host = await connect(invite.roomId, invite);
  const peer = await connect(
    invite.roomId,
    await invitation("/" + host.lobby().code),
  );
  const later = await connect(
    invite.roomId,
    await invitation("/" + host.lobby().code),
  );
  const original = host.session();
  const oldAck = peer.owner().ack;
  host.room.send("intent", {
    seq: 1,
    epoch: original.epoch,
    move: 1,
    fly: 0,
    jump: false,
    use: false,
  });
  await expect.poll(() => host.owner().ack).toBe(1);
  const x = host.world().bros[original.id]!.x;
  const feet = host.world().bros[original.id]!.feet;
  host.room.send("intent", {
    seq: 2,
    epoch: original.epoch,
    move: 1,
    fly: 0,
    jump: true,
    use: false,
  });
  await expect.poll(() => host.world().bros[original.id]!.x).toBeGreaterThan(x);
  await expect
    .poll(() => host.world().bros[original.id]!.feet)
    .toBeLessThan(feet);
  await host.close(false);
  await expect.poll(() => peer.lobby().host).toBe(peer.session().id);
  const returned = await connect(invite.roomId, {
    resume: original.credential,
  });
  expect(returned.session().id).toBe(original.id);
  expect(returned.session().epoch).toBe(original.epoch + 1);
  expect(returned.session().credential).not.toBe(original.credential);
  expect(returned.lobby().host).toBe(peer.session().id);
  returned.room.send("intent", {
    seq: 100,
    epoch: original.epoch,
    move: 1,
    fly: 0,
    jump: false,
    use: false,
  });
  await sleep(180);
  expect(returned.owner().ack).toBe(0);
  expect(peer.owner().ack).toBe(oldAck);
  await returned.close();
  await expect(
    new Client(endpoint).joinById(invite.roomId, {
      version: roomProtocol,
      resume: returned.session().credential,
    }),
  ).rejects.toThrow(/Reservation/);
  const lost = later.session().credential;
  await later.close(false);
  await expect
    .poll(() => peer.lobby().roster.length, { timeout: 3000 })
    .toBe(1);
  await expect(
    new Client(endpoint).joinById(invite.roomId, {
      version: roomProtocol,
      resume: lost,
    }),
  ).rejects.toThrow(/Reservation/);
  await peer.close();
});

test("active reconnect preserves death and power expiry without exposing either room's private slots", async () => {
  const invite = await invitation();
  const a = await connect(invite.roomId, invite);
  const b = await connect(
    invite.roomId,
    await invitation("/" + a.lobby().code),
  );
  const otherInvite = await invitation();
  const other = await connect(otherInvite.roomId, otherInvite);
  a.action(ready);
  b.action(ready);
  await expect.poll(() => b.lobby().phase, { timeout: 3000 }).toBe("PLAYING");
  await expect.poll(() => a.world().bros[a.session().id]?.life).toBe("GHOST");
  const slot = b.owner().slot;
  expect(slot?.id).toBe("P04");
  expect(a.owner().slot).toBeNull();
  expect(other.owner().slot).toBeNull();
  expect(JSON.stringify(a.world())).not.toContain('"nonce"');
  expect(JSON.stringify(other.world())).not.toContain("P04");
  const [aKey, bKey] = [a.session().credential, b.session().credential];
  await a.close(false);
  const returnedA = await connect(invite.roomId, { resume: aKey });
  expect(returnedA.world().bros[a.session().id]?.life).toBe("GHOST");
  await b.close(false);
  const returnedB = await connect(invite.roomId, { resume: bKey });
  expect(returnedB.owner().slot).toEqual(slot);
  expect(returnedB.world().tick).toBeGreaterThan(0);
  await Promise.all([returnedA.close(), returnedB.close(), other.close()]);
});

test("private invitation creation and joining use bounded endpoint budgets", async () => {
  const responses = await Promise.all(
    Array.from({ length: 10 }, () => request()),
  );
  expect(responses.some(({ status }) => status === 429)).toBe(true);
  const guesses = await Promise.all(
    Array.from({ length: 30 }, () => request("/ZZZZZZ")),
  );
  expect(guesses.some(({ status }) => status === 429)).toBe(true);
});
