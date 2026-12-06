import { Client } from "@colyseus/sdk";
import { expect } from "vitest";
import { roomProtocol, type Lobby } from "../../src/network/lobby";
import type {
  Owner,
  Session,
  Snapshot,
  PublicEffect,
  Input,
} from "../../src/network/protocol";

export async function invite(endpoint: string, code?: string) {
  const response = await fetch(`${endpoint}/private${code ? "/" + code : ""}`, {
    method: "POST",
    headers: { "X-BTM-Protocol": roomProtocol },
  });
  expect(response.ok).toBe(true);
  return (await response.json()) as { roomId: string; ticket: string };
}

export async function disasterPeer(
  endpoint: string,
  roomId: string,
  access: { ticket: string } | { resume: string },
) {
  const room = await new Client(endpoint).joinById(roomId, {
    version: roomProtocol,
    ...access,
  });
  room.reconnection.enabled = false;
  let session!: Session;
  let lobby!: Lobby;
  let owner!: Owner;
  let world!: Snapshot;
  let seq = 0;
  const trace: { snapshot: Snapshot; at: number }[] = [];
  const effects = new Map<number, PublicEffect>();
  room.onMessage<Session>("session", (value) => {
    session = value;
  });
  room.onMessage<Lobby>("lobby", (value) => {
    lobby = value;
  });
  room.onMessage<Owner>("owner", (value) => {
    owner = value;
  });
  room.onMessage<Snapshot>("world", (value) => {
    world = value;
    trace.push({ snapshot: value, at: performance.now() });
    for (const effect of value.effects) effects.set(effect.seq, effect);
  });
  await expect
    .poll(() => Boolean(session && lobby && owner && world))
    .toBe(true);
  return {
    room,
    world: () => world,
    lobby: () => lobby,
    owner: () => owner,
    session: () => session,
    trace,
    effects,
    ready: () => room.send("lobby-action", { type: "ready", value: true }),
    intent: (change: Partial<Input>) =>
      room.send("intent", {
        move: 0,
        fly: 0,
        use: false,
        jump: false,
        ...change,
        epoch: session.epoch,
        seq: ++seq,
      }),
    close: (consented = true) => room.leave(consented),
  };
}

export type Peer = Awaited<ReturnType<typeof disasterPeer>>;
export const phase = (peer: Peer, name: string) =>
  expect
    .poll(() => peer.world().chaos.event?.phase, {
      interval: 16,
      timeout: 8000,
    })
    .toBe(name);

export async function privatePair(endpoint: string, guestEndpoint = endpoint) {
  const first = await invite(endpoint);
  const a = await disasterPeer(endpoint, first.roomId, first);
  const guest = await invite(guestEndpoint, a.lobby().code);
  const b = await disasterPeer(guestEndpoint, first.roomId, guest);
  return { a, b, id: first.roomId };
}
