import { roomProtocol, type Lobby, type LobbyAction } from "./lobby";
import type { VoiceAccess } from "../voice/protocol";
import { Client, type Room } from "@colyseus/sdk";
import type { Intent } from "../domain/movement";
import { acceptsWorld, frameState, sampleLocal } from "./view";
import type { Input, Owner, PublicEffect, Session, Snapshot } from "./protocol";

export type Connection = {
  phase: "idle" | "connecting" | "connected" | "offline";
  id?: number;
  message: string;
};
type TimedFrame = { world: Snapshot; received: number };
const frameMs = 1000 / 30;
const predictionSilenceMs = 250;

export class NetworkSandbox {
  private voiceRequest = 0;
  private room: Room | null = null;
  private history: TimedFrame[] = [];
  private owner: Owner | null = null;
  private session: Session | null = null;
  private receipt = new Map<number, number>();
  private pending: Input[] = [];
  private effects: PublicEffect[] = [];
  private effectSeq = 0;
  private seq = 0;
  private sentAt = -Infinity;
  private input: Input = {
    seq: 0,
    epoch: 0,
    move: 0,
    fly: 0,
    jump: false,
    use: false,
  };
  private connecting = false;
  private attempt = 0;
  private displayed: { x: number; feet: number; life: string } | null = null;
  readonly metrics = {
    acknowledgements: [] as number[],
    corrections: [] as number[],
  };
  present = [false, false, false, false];
  displayedTerrain: Snapshot["terrain"] | null = null;
  get waitingForArena() {
    return this.displayedTerrain === null;
  }

  private readonly saved = "btm-private-session";
  lobby: Lobby | null = null;

  constructor(
    private onStatus: (status: Connection) => void,
    private onLobby?: (lobby: Lobby | null) => void,
  ) {}

  get canResume() {
    return sessionStorage.getItem(this.saved) !== null;
  }

  color(id: number) {
    return this.lobby?.roster.find((entry) => entry.id === id)?.color ?? id;
  }

  lobbyAction(action: LobbyAction) {
    this.room?.send("lobby-action", action);
  }

  async connect(
    action: "sandbox" | "create" | "join" | "resume" = "sandbox",
    code = "",
  ) {
    if (this.connecting || this.room) return;
    this.connecting = true;
    this.displayedTerrain = null;
    this.history = [];
    this.owner = null;
    const attempt = ++this.attempt;
    this.onStatus({ phase: "connecting", message: "Connecting…" });
    try {
      const endpoint = new URL("/net", location.origin);
      const privateRoom = action !== "sandbox";
      let roomId: string;
      let ticket: string | undefined;
      let resume: string | undefined;
      if (action === "resume") {
        const saved = sessionStorage.getItem(this.saved);
        if (!saved) throw new Error("No room reservation");
        ({ roomId, resume } = JSON.parse(saved) as {
          roomId: string;
          resume: string;
        });
      } else {
        const path =
          action === "sandbox"
            ? "/sandbox"
            : action === "create"
              ? "/private"
              : `/private/${encodeURIComponent(code)}`;
        const response = await fetch(
          `${endpoint}${path}`,
          privateRoom
            ? { method: "POST", headers: { "X-BTM-Protocol": roomProtocol } }
            : undefined,
        );
        if (!response.ok) {
          if (!privateRoom) throw new Error("Network sandbox unavailable");
          const error = (await response.json()) as { message?: string };
          throw new Error(error.message ?? "Room unavailable");
        }
        ({ roomId, ticket } = (await response.json()) as {
          roomId: string;
          ticket?: string;
        });
        if (!privateRoom)
          resume = sessionStorage.getItem(`btm-network:${roomId}`) ?? undefined;
      }
      const key = `btm-network:${roomId}`;
      const client = new Client(endpoint.href);
      const options = privateRoom
        ? { version: roomProtocol, ...(resume ? { resume } : { ticket }) }
        : resume
          ? { resume }
          : {};
      let room: Room;
      for (let retry = 0; ; retry++) {
        try {
          room = await client.joinById(roomId, options);
          break;
        } catch (error) {
          // The old game socket may still be closing across a delayed path.
          if (attempt !== this.attempt) return;
          if (
            !privateRoom ||
            !resume ||
            retry >= 2 ||
            !(error instanceof Error) ||
            error.message !== "Reservation unavailable"
          )
            throw error;
          await new Promise((resolve) => setTimeout(resolve, 200));
          if (attempt !== this.attempt) return;
        }
      }
      if (attempt !== this.attempt) {
        await room.leave();
        return;
      }
      room.reconnection.enabled = false;
      this.room = room;
      this.history = [];
      this.owner = null;
      this.session = null;
      this.seq = 0;
      this.sentAt = -Infinity;
      this.input = {
        seq: 0,
        epoch: 0,
        move: 0,
        fly: 0,
        jump: false,
        use: false,
      };
      this.pending = [];
      this.receipt.clear();
      this.effects = [];
      this.effectSeq = 0;
      this.displayed = null;
      room.onMessage<Session>("session", (session) => {
        if (room !== this.room) return;
        this.session = session;
        if (privateRoom)
          sessionStorage.setItem(
            this.saved,
            JSON.stringify({ roomId, resume: session.credential }),
          );
        else sessionStorage.setItem(key, session.credential);
        this.onStatus({
          phase: "connected",
          id: session.id,
          message: "Connected",
        });
      });
      room.onMessage<Lobby>("lobby", (lobby) => {
        if (room !== this.room) return;
        if (JSON.stringify(lobby) === JSON.stringify(this.lobby)) return;
        this.lobby = lobby;
        this.onLobby?.(lobby);
      });
      room.onMessage<Snapshot>("world", (world) => {
        const previous = this.history.at(-1)?.world;
        if (room !== this.room || !acceptsWorld(previous, world)) return;
        if (previous && previous.round !== world.round) {
          this.history = [];
          this.pending = [];
          this.displayed = null;
        } else if (
          previous &&
          previous.terrain.revision !== world.terrain.revision
        ) {
          this.history = [];
        }
        this.history.push({ world, received: performance.now() });
        this.history = this.history.slice(-12);
        this.present = world.bros.map(Boolean);
        for (const effect of world.effects) {
          if (effect.seq <= this.effectSeq) continue;
          this.effects.push(effect);
          this.effectSeq = effect.seq;
        }
        this.effects = this.effects.slice(-80);
      });
      room.onMessage<Owner>("owner", (owner) => {
        if (room !== this.room || owner.clock < (this.owner?.clock ?? 0))
          return;
        const now = performance.now();
        const sent = this.receipt.get(owner.ack);
        if (sent !== undefined)
          this.addMetric(this.metrics.acknowledgements, now - sent);
        for (const seq of this.receipt.keys())
          if (seq <= owner.ack) this.receipt.delete(seq);
        this.pending = this.pending.filter(({ seq }) => seq > owner.ack);
        const world = this.history.at(-1)?.world;
        const truth = world?.bros[owner.id];
        if (truth && this.displayed && world?.clock === owner.clock) {
          this.addMetric(
            this.metrics.corrections,
            Math.hypot(
              truth.x - this.displayed.x,
              truth.feet - this.displayed.feet,
            ),
          );
        }
        this.owner = owner;
      });
      room.onLeave(() => {
        if (room !== this.room) return;
        this.room = null;
        this.input.move = this.input.fly = 0;
        this.onStatus({
          phase: "offline",
          id: this.session?.id,
          message: "Disconnected · reservation lasts 20s",
        });
      });
    } catch (error) {
      if (attempt !== this.attempt) return;
      const message =
        error instanceof Error ? error.message : "Connection failed";
      this.onStatus({ phase: "offline", message });
    } finally {
      this.connecting = false;
    }
  }

  leavePrivate() {
    sessionStorage.removeItem(this.saved);
    this.disconnect();
    this.lobby = null;
    this.displayedTerrain = null;
    this.history = [];
    this.owner = null;
    this.session = null;
    this.present = [false, false, false, false];
    this.onLobby?.(null);
    this.onStatus({ phase: "idle", message: "Choose a room" });
  }

  disconnect() {
    this.attempt++;
    const room = this.room;
    this.room = null;
    if (room) void room.leave();
    this.onStatus({
      phase: "offline",
      id: this.session?.id,
      message: "Disconnected · use Reconnect to resume",
    });
  }

  requestVoice(): Promise<VoiceAccess> {
    const room = this.room;
    if (!room || !this.session) return Promise.resolve({ unavailable: true });
    const request = ++this.voiceRequest;
    return new Promise((resolve) => {
      const finish = (access: VoiceAccess) => {
        clearTimeout(timeout);
        unsubscribe();
        resolve(access);
      };
      const timeout = window.setTimeout(
        () => finish({ unavailable: true }),
        4000,
      );
      const unsubscribe = room.onMessage<VoiceAccess & { request: number }>(
        "voice-access",
        (access) => {
          if (access.request === request)
            finish(room === this.room ? access : { unavailable: true });
        },
      );
      room.send("voice-request", request);
    });
  }

  activateVoice(sid: string): Promise<boolean> {
    const room = this.room;
    if (!room) return Promise.resolve(false);
    return new Promise((resolve) => {
      const finish = (active: boolean) => {
        clearTimeout(timeout);
        unsubscribe();
        resolve(active);
      };
      const timeout = window.setTimeout(() => finish(false), 7500);
      const unsubscribe = room.onMessage<{ sid: string; active: boolean }>(
        "voice-active",
        (result) => {
          if (result.sid === sid) finish(room === this.room && result.active);
        },
      );
      room.send("voice-ready", sid);
    });
  }

  releaseVoice() {
    this.room?.send("voice-leave");
  }

  slotNonce(id: number) {
    return this.owner?.id === id ? this.owner.slot?.nonce : undefined;
  }

  send(local: Intent) {
    if (!this.room || !this.session) return;
    const now = performance.now();
    const fly = local.down ? 1 : local.rise ? -1 : 0;
    const jump = local.jump;
    const use = Boolean(local.use);
    if (
      local.move === this.input.move &&
      fly === this.input.fly &&
      !jump &&
      !use &&
      now - this.sentAt < 100
    )
      return;
    const input: Input = {
      seq: ++this.seq,
      epoch: this.session.epoch,
      move: local.move,
      fly,
      jump,
      use,
    };
    if (use && local.powerNonce !== undefined) input.nonce = local.powerNonce;
    this.input = input;
    this.sentAt = now;
    this.pending.push(input);
    this.pending = this.pending.slice(-64);
    this.receipt.set(input.seq, now);
    if (this.receipt.size > 64)
      this.receipt.delete(this.receipt.keys().next().value!);
    this.room.send("intent", input);
  }

  takeEffects() {
    return this.effects.splice(0);
  }

  frame() {
    const latest = this.history.at(-1);
    const owner = this.owner;
    if (!latest || !owner || latest.world.clock !== owner.clock) return null;
    this.displayedTerrain = latest.world.terrain;
    const now = performance.now();
    const state = frameState(latest.world, owner);
    const target = Math.min(
      latest.world.clock,
      latest.world.clock + (now - latest.received) / frameMs - 3,
    );
    const afterIndex = this.history.findIndex(
      ({ world }) => world.clock >= target,
    );
    const after = this.history[afterIndex]?.world ?? latest.world;
    const before = this.history[Math.max(0, afterIndex - 1)]?.world ?? after;
    const mix = Math.max(
      0,
      Math.min(1, (target - before.clock) / (after.clock - before.clock || 1)),
    );

    if (
      this.room &&
      state.phase === "playing" &&
      state.tick > 0 &&
      now - latest.received <= predictionSilenceMs
    ) {
      const steps = Math.min(
        12,
        Math.max(
          this.input.move || this.input.fly ? 2 : 0,
          Math.round((now - latest.received + 18) / (1000 / 120)),
        ),
      );
      const chosen = sampleLocal(
        state,
        owner,
        this.input,
        this.pending,
        steps,
        latest.world.terrain.blocks,
      );
      const bro = state.bros[owner.id];
      const prior = this.displayed;
      if (
        prior &&
        prior.life === bro.life &&
        Math.hypot(chosen.x - prior.x, chosen.feet - prior.feet) < 85
      ) {
        bro.x = prior.x + (chosen.x - prior.x) * 0.42;
        bro.feet = prior.feet + (chosen.feet - prior.feet) * 0.42;
      } else {
        bro.x = chosen.x;
        bro.feet = chosen.feet;
      }
      this.displayed = { x: bro.x, feet: bro.feet, life: bro.life };
    }

    for (const [id, bro] of state.bros.entries()) {
      const a = before.bros[id];
      const b = after.bros[id];
      if (
        id === owner.id ||
        !a ||
        !b ||
        a.life !== b.life ||
        bro.life !== b.life
      )
        continue;
      bro.x = a.x + (b.x - a.x) * mix;
      bro.feet = a.feet + (b.feet - a.feet) * mix;
    }
    for (const enemy of state.enemies?.active ?? []) {
      const a = before.enemies?.find(({ id }) => id === enemy.id);
      const b = after.enemies?.find(({ id }) => id === enemy.id);
      if (
        !a ||
        !b ||
        a.state !== b.state ||
        enemy.state !== b.state ||
        before.terrain.revision !== latest.world.terrain.revision
      )
        continue;
      enemy.x = a.x + (b.x - a.x) * mix;
      enemy.feet = a.feet + (b.feet - a.feet) * mix;
    }
    return state;
  }

  private addMetric(list: number[], value: number) {
    list.push(value);
    if (list.length > 240) list.shift();
  }
}
