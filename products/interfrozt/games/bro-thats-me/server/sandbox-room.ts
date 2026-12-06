import { createEnemies, projectEnemy } from "../src/domain/enemies";
import { difficultyRules } from "../src/domain/difficulty";
import {
  blockStates,
  cancelChaos,
  chaosTuning,
  isBlackout,
  type ChaosTuning,
} from "../src/domain/chaos";
import { randomBytes } from "node:crypto";
import { Room, ServerError, CloseCode, type Client } from "@colyseus/core";
import {
  createSandbox,
  neutralIntent,
  sandboxTuning,
  type MovementTuning,
  stepSandbox,
  configureDifficulty,
  type Sandbox,
} from "../src/domain/movement";
import { projectPower } from "../src/domain/powers";
import { IntentBuffer } from "./intent-buffer";
import type {
  Input,
  Owner,
  PublicEffect,
  Session,
  Snapshot,
} from "../src/network/protocol";

import {
  colors,
  roomProtocol,
  validLobbyAction,
  type Lobby,
} from "../src/network/lobby";
import type { PrivateRooms } from "./private-rooms";
import type { VoiceIdentity, VoiceService } from "./voice";

const frameMs = 1000 / 30;
const reservationMs = 20_000;
type Seat = {
  credential: string;
  client: Client | null;
  input: IntentBuffer;
  until: number;
  color: number;
  ready: boolean;
  order: number;
  actionWindow?: { since: number; count: number };
  voice?: VoiceIdentity;
  voiceActivation?: Promise<void>;
  voiceRequestedAt?: number;
};
export type SandboxOptions = {
  // Operator-supplied initial conditions for real-transport integration tests.
  initial?: () => Sandbox;
  seedSource?: () => number;
  observeInput?: (
    roomId: string,
    player: number,
    input: Input,
    received: number,
  ) => void;
  privateMatch?: (code: string, roster: readonly number[]) => Sandbox;
  movementRules?: MovementTuning;
  chaosRules?: ChaosTuning;
  reservationMs?: number;
  voice?: VoiceService;
  code?: string;
  privateRooms?: PrivateRooms;
  countdownTicks?: number;
  loadingTicks?: number;
  emptyMs?: number;
};

export class SandboxRoom extends Room {
  maxClients = 4;
  autoDispose = false;
  patchRate = null;
  readonly measurements: number[] = [];
  private lobby?: Lobby;
  private registry?: PrivateRooms;
  private freshMatch?: () => Sandbox;
  private configureDirector = true;
  private connectedOrder = 0;
  private deadline = 0;
  private matchRoster: number[] = [];
  private emptySince: number | null = null;
  private countdownTicks = 150;
  private loadingTicks = 30;
  private emptyMs = 30_000;
  private simulation!: Sandbox;
  private seats: (Seat | null)[] = [null, null, null, null];
  private retired = new Set<number>();
  private running = false;
  private clockTick = 0;
  private debt = 0;
  private eventSeq = 0;
  private terrainRevision = 0;
  private terrainKey = "";
  private movementRules = sandboxTuning;
  private chaosRules = chaosTuning;
  private effects: PublicEffect[] = [];
  private grace = reservationMs;
  private voice?: VoiceService;
  private initial!: Sandbox["bros"];

  onCreate(options: SandboxOptions) {
    this.freshMatch =
      options.initial ??
      (() =>
        createSandbox(options.seedSource?.() ?? randomBytes(4).readUInt32LE(), {
          chaosEnabled: true,
        }));
    this.simulation = this.freshMatch();
    this.configureDirector = !options.privateMatch && !options.initial;
    this.movementRules = options.movementRules ?? sandboxTuning;
    this.chaosRules = options.chaosRules ?? chaosTuning;
    if (options.code && options.privateMatch) {
      const { code, privateMatch } = options;
      this.freshMatch = () => privateMatch(code, this.matchRoster);
    }
    if (options.privateRooms && options.code) {
      void this.setPrivate(true);
      this.registry = options.privateRooms;
      this.registry.admissions.set(this.roomId, (resume) =>
        this.checkAdmission(resume),
      );
      this.lobby = {
        code: options.code,
        phase: "LOBBY",
        host: null,
        mode: "cooperative",
        difficulty: "normal",
        remaining: null,
        roster: [],
      };
      this.emptySince = performance.now();
      this.countdownTicks = options.countdownTicks ?? this.countdownTicks;
      this.loadingTicks = options.loadingTicks ?? this.loadingTicks;
      this.emptyMs = options.emptyMs ?? this.emptyMs;
      this.simulation = {
        ...createSandbox(0, { lava: [], powersEnabled: false }),
        lobby: true,
      };
      this.onMessage("lobby-action", (client, action: unknown) =>
        this.changeLobby(client, action),
      );
    }
    this.initial = this.simulation.bros.map((bro) => ({
      ...bro,
      fighter: { ...bro.fighter },
    }));
    // The first two have a clear common floor for the networking spike.
    if (!options.initial) {
      Object.assign(this.initial[0], { x: 625, feet: 448, facing: 1 });
      Object.assign(this.initial[1], { x: 752, feet: 448, facing: -1 });
      Object.assign(this.initial[3], { x: 374, feet: 448, facing: -1 });
    }
    this.simulation.bros = this.initial.map((bro) => ({
      ...bro,
      life: "GHOST",
    }));
    this.grace = options.reservationMs ?? reservationMs;
    this.onMessage("intent", (client, packet: unknown) => {
      const id = this.seats.findIndex((entry) => entry?.client === client);
      const now = performance.now();
      if (this.seats[id]?.input.receive(packet, now) === "accepted")
        options.observeInput?.(this.roomId, id, packet as Input, now);
    });
    this.voice = options.voice;
    this.onMessage("voice-request", (client, request: unknown) => {
      if (
        typeof request !== "number" ||
        !Number.isSafeInteger(request) ||
        request < 1
      )
        return;
      void this.issueVoice(client, request);
    });
    this.onMessage("voice-ready", (client, sid: unknown) => {
      if (typeof sid !== "string" || !/^PA_[a-zA-Z0-9]{1,64}$/.test(sid))
        return;
      void this.activateVoice(client, sid);
    });
    this.onMessage("voice-leave", (client) => {
      const seat = this.seats.find((entry) => entry?.client === client);
      if (seat) this.releaseVoice(seat);
    });
    this.onMessage("*", () => {});
    let previous = performance.now();
    this.setSimulationInterval(() => {
      // Colyseus also advances its room clock from other callbacks.
      const now = performance.now();
      this.debt += Math.min(now - previous, frameMs * 4);
      previous = now;
      while (this.debt + 1e-6 >= frameMs) {
        this.debt -= frameMs;
        this.updateRoom();
      }
    }, frameMs);
  }

  private checkAdmission(resume: unknown) {
    const now = performance.now();
    if (resume !== undefined) {
      if (
        typeof resume !== "string" ||
        !/^[a-f0-9]{48}$/.test(resume) ||
        !this.seats.some(
          (seat) =>
            seat &&
            !seat.client &&
            seat.until > now &&
            seat.credential === resume,
        )
      )
        throw new ServerError(4210, "Reservation unavailable");
      return;
    }
    if (this.lobby?.phase === "LOADING" || this.lobby?.phase === "PLAYING")
      throw new ServerError(4211, "Match already started");
    if (this.seats.every((seat) => seat && (seat.client || seat.until > now)))
      throw new ServerError(4211, "Room full");
  }

  onJoin(client: Client, options: unknown) {
    const resume =
      typeof options === "object" && options !== null
        ? (options as { resume?: unknown }).resume
        : undefined;
    const access = options as { version?: unknown } | undefined;
    if (this.lobby && access?.version !== roomProtocol)
      throw new ServerError(4210, "Incompatible room protocol");
    if (this.lobby && client.auth?.privateRoom !== this.roomId)
      throw new ServerError(4210, "Room invitation required");
    const now = performance.now();
    this.expire(now);
    let id: number;
    let seat: Seat;
    if (resume !== undefined) {
      if (typeof resume !== "string" || !/^[a-f0-9]{48}$/.test(resume))
        throw new ServerError(4210, "Invalid reservation");
      id = this.seats.findIndex(
        (entry) =>
          entry &&
          !entry.client &&
          entry.until > now &&
          entry.credential === resume,
      );
      if (id < 0) throw new ServerError(4210, "Reservation unavailable");
      seat = this.seats[id]!;
      seat.client = client;
      seat.credential = randomBytes(24).toString("hex");
      seat.input = new IntentBuffer(seat.input.epoch + 1);
      seat.until = 0;
      seat.order = ++this.connectedOrder;
    } else {
      if (this.lobby) {
        if (this.lobby.phase === "LOADING" || this.lobby.phase === "PLAYING")
          throw new ServerError(4211, "Match already started");
      }
      if (this.simulation.phase === "defeat")
        throw new ServerError(4211, "Sandbox session ended");
      id = this.seats.findIndex(
        (entry, index) => !entry && !this.retired.has(index),
      );
      if (id < 0)
        throw new ServerError(4211, this.lobby ? "Room full" : "Sandbox full");
      const available = (spawn: Sandbox["bros"][number]) =>
        !this.simulation.bros.some(
          (bro) =>
            bro.life === "ALIVE" &&
            Math.abs(bro.x - spawn.x) < 54 &&
            Math.abs(bro.feet - spawn.feet) < 74,
        );
      const initial = this.lobby
        ? [this.initial[id], ...this.initial].find(available)
        : this.initial[id];
      if (!initial || (!this.lobby && this.running && !available(initial)))
        throw new ServerError(4211, "Spawn occupied. Try again.");
      seat = {
        credential: randomBytes(24).toString("hex"),
        client,
        input: new IntentBuffer(1),
        until: 0,
        color: this.lobby
          ? colors.findIndex(
              (_, index) =>
                !this.seats.some((member) => member?.color === index),
            )
          : id,
        ready: false,
        order: ++this.connectedOrder,
      };
      this.seats[id] = seat;
      this.simulation.bros[id] = {
        ...initial,
        fighter: { ...initial.fighter },
      };
    }
    if (this.lobby) {
      this.emptySince = null;
      this.registry?.open(this.lobby.code, this.roomId);
      this.updateHost();
      this.reconcileCountdown();
    }
    this.running ||=
      Boolean(this.lobby) ||
      this.seats.filter((entry) => entry?.client).length >= 2;
    const session: Session = {
      id,
      epoch: seat.input.epoch,
      credential: seat.credential,
    };
    client.send("session", session);
    this.publish(client);
  }

  onLeave(client: Client, code?: number) {
    const seat = this.seats.find((entry) => entry?.client === client);
    if (!seat) return;
    this.releaseVoice(seat);
    seat.input.release();
    seat.client = null;
    const now = performance.now();
    seat.until =
      this.lobby && code === CloseCode.CONSENTED ? now : now + this.grace;
    seat.ready = false;
    if (this.lobby) {
      this.expire(now);
      if (!this.seats.some((entry) => entry?.client)) this.emptySince = now;
      this.updateHost();
      this.reconcileCountdown();
    }
  }

  private async issueVoice(client: Client, request: number) {
    const id = this.seats.findIndex((entry) => entry?.client === client);
    const seat = this.seats[id];
    const service = this.voice;
    if (!seat) return;
    const now = performance.now();
    if (now - (seat.voiceRequestedAt ?? -Infinity) < 2000) {
      client.send("voice-access", { request, unavailable: true });
      return;
    }
    seat.voiceRequestedAt = now;
    if (!service || seat.voice) {
      client.send("voice-access", { request, unavailable: true });
      return;
    }
    const member = {
      room: `btm-${this.roomId}`,
      identity: `bro-${id}-${randomBytes(12).toString("hex")}`,
      name: colors[seat.color],
    };
    seat.voice = member;
    seat.voiceActivation = undefined;
    try {
      const access = await service.issue(member);
      if (seat.client !== client || seat.voice !== member) return;
      client.send("voice-access", { request, ...access });
    } catch {
      if (seat.client !== client || seat.voice !== member) return;
      this.releaseVoice(seat);
      client.send("voice-access", { request, unavailable: true });
    }
  }

  private async activateVoice(client: Client, sid: string) {
    const seat = this.seats.find((entry) => entry?.client === client);
    const member = seat?.voice;
    if (!seat || !member || !this.voice || seat.voiceActivation) return;
    const activation = this.voice.activate(member, sid);
    seat.voiceActivation = activation;
    try {
      await activation;
      if (seat.client === client && seat.voice === member)
        client.send("voice-active", { sid, active: true });
    } catch {
      if (seat.client === client && seat.voice === member) {
        this.releaseVoice(seat);
        client.send("voice-active", { sid, active: false });
      }
    }
  }

  private releaseVoice(seat: Seat) {
    const member = seat.voice;
    seat.voice = undefined;
    if (member && this.voice) {
      const service = this.voice;
      // A transient provider error must never interrupt game-room cleanup.
      const activation = seat.voiceActivation ?? Promise.resolve();
      void activation
        .catch(() => {})
        .then(() => service.remove(member))
        .catch(() => service.remove(member))
        .catch(() => {});
    }
  }

  onDispose() {
    if (this.simulation)
      cancelChaos(this.simulation.chaos, this.simulation.tick, this.chaosRules);
    if (this.lobby) this.registry?.drop(this.lobby.code, this.roomId);
    for (const seat of this.seats) if (seat) this.releaseVoice(seat);
  }

  private expire(now: number) {
    for (const [id, seat] of this.seats.entries()) {
      if (!seat || seat.client || seat.until > now) continue;
      this.seats[id] = null;
      if (!this.lobby || this.lobby.phase === "PLAYING") this.retired.add(id);
      this.simulation.bros[id] = {
        ...this.simulation.bros[id],
        life: "GHOST",
        grounded: false,
        support: null,
      };
      this.simulation.powers.slots[id] = null;
      for (const bro of this.simulation.bros) {
        if (bro.support === id) {
          bro.support = null;
          bro.grounded = false;
        }
      }
    }
  }

  private updateHost() {
    const lobby = this.lobby!;
    if (lobby.host !== null && this.seats[lobby.host]?.client) return;
    const connected = this.seats.flatMap((seat, id) =>
      seat?.client ? [{ id, order: seat.order }] : [],
    );
    lobby.host = connected.sort((a, b) => a.order - b.order)[0]?.id ?? null;
  }

  private changeLobby(client: Client, action: unknown) {
    const lobby = this.lobby!;
    const id = this.seats.findIndex((entry) => entry?.client === client);
    const seat = this.seats[id];
    if (!seat || !validLobbyAction(action)) return;
    const now = performance.now();
    if (!seat.actionWindow || now - seat.actionWindow.since >= 1000)
      seat.actionWindow = { since: now, count: 0 };
    if (++seat.actionWindow.count > 12) return;
    if (
      lobby.phase === "PLAYING" ||
      (lobby.phase === "LOADING" && action.type !== "ready")
    )
      return;
    if (action.type === "ready") seat.ready = action.value;
    else if (action.type === "color") {
      if (
        seat.color !== action.value &&
        !this.seats.some((entry) => entry?.color === action.value)
      ) {
        this.releaseVoice(seat);
        seat.color = action.value;
      }
    } else if (lobby.host === id && lobby[action.type] !== action.value) {
      if (action.type === "mode") lobby.mode = action.value;
      else lobby.difficulty = action.value;
      for (const entry of this.seats) if (entry) entry.ready = false;
    }
    this.reconcileCountdown();
  }

  private reconcileCountdown() {
    const lobby = this.lobby!;
    if (lobby.phase === "PLAYING") return;
    const roster = this.seats.flatMap((seat, id) => (seat?.client ? [id] : []));
    if (
      roster.length < 2 ||
      roster.some((id) => !this.seats[id]?.ready) ||
      (lobby.phase === "LOADING" && roster.length !== this.matchRoster.length)
    ) {
      lobby.phase = "LOBBY";
      this.matchRoster = [];
      this.deadline = 0;
      return;
    }
    if (lobby.phase === "LOBBY") {
      lobby.phase = "READY_COUNTDOWN";
      this.deadline = this.clockTick + this.countdownTicks;
    } else if (
      this.clockTick >= this.deadline &&
      lobby.phase === "READY_COUNTDOWN"
    ) {
      lobby.phase = "LOADING";
      this.matchRoster = roster;
      this.deadline = this.clockTick + this.loadingTicks;
    } else if (this.clockTick >= this.deadline && lobby.phase === "LOADING") {
      lobby.phase = "PLAYING";
      this.deadline = 0;
      for (const [id, seat] of this.seats.entries()) {
        if (!this.matchRoster.includes(id)) {
          if (seat) this.releaseVoice(seat);
          this.seats[id] = null;
        } else seat?.input.release();
      }
      this.simulation = { ...this.freshMatch!(), mode: lobby.mode };
      if (this.configureDirector) {
        configureDifficulty(this.simulation, lobby.difficulty);
        this.simulation.enemies = createEnemies();
      }
      this.simulation.bros = this.simulation.bros.map((bro, id) => ({
        ...bro,
        life: this.matchRoster.includes(id) ? "ALIVE" : "GHOST",
        fighter: { ...bro.fighter, team: lobby.mode === "sparring" ? id : 0 },
      }));
      this.effects = [];
    }
  }

  private updateRoom() {
    const start = performance.now();
    this.clockTick++;
    this.expire(start);
    if (this.lobby) {
      if (
        this.emptySince !== null &&
        start - this.emptySince >= Math.max(this.emptyMs, this.grace)
      ) {
        this.registry?.drop(this.lobby.code, this.roomId);
        this.emptySince = null;
        void this.disconnect();
        return;
      }
      this.reconcileCountdown();
    }
    if (this.running && this.simulation.phase === "playing") {
      const connected = this.seats.map((seat) => (seat ? !!seat.client : null));
      for (let sub = 0; sub < 4; sub++) {
        const intents = this.seats.map((seat) =>
          seat?.client ? seat.input.take(start) : neutralIntent,
        );
        this.simulation = stepSandbox(
          this.simulation,
          intents,
          this.movementRules,
          undefined,
          undefined,
          this.chaosRules,
          connected,
        );
        this.trackTerrain();
        const concealed = isBlackout(this.simulation.chaos) || undefined;
        for (const data of this.simulation.hits)
          this.effects.push({
            seq: ++this.eventSeq,
            tick: this.simulation.tick,
            concealed,
            kind: "hit",
            data,
          });
        for (const data of this.simulation.eliminations)
          this.effects.push({
            seq: ++this.eventSeq,
            tick: this.simulation.tick,
            concealed,
            kind: "death",
            data,
          });
        for (const data of this.simulation.powers.slips)
          this.effects.push({
            seq: ++this.eventSeq,
            tick: this.simulation.tick,
            concealed,
            kind: "slip",
            data,
          });
        for (const power of this.simulation.powers.events) {
          const { id, owner, mode, x, y, direction, targets, fallback } = power;
          this.effects.push({
            seq: ++this.eventSeq,
            tick: this.simulation.tick,
            concealed,
            kind: "power",
            data: { id, owner, mode, x, y, direction, targets, fallback },
          });
        }
      }
    }
    if (this.clockTick % 2 === 0) {
      this.publish();
      this.effects = [];
    }
    if (this.running) {
      this.measurements.push(performance.now() - start);
      if (this.measurements.length > 2000) this.measurements.shift();
    }
  }

  private trackTerrain() {
    const state = this.simulation;
    const blocks = blockStates(state.chaos);
    const key = `${state.lobby === true}:${isBlackout(state.chaos)}:${blocks.west}:${blocks.east}`;
    if (key !== this.terrainKey) {
      this.terrainRevision++;
      this.terrainKey = key;
    }
    return { revision: this.terrainRevision, blocks };
  }

  private publish(only?: Client) {
    const state = this.simulation;
    const snapshot: Snapshot = {
      ...(this.lobby
        ? {
            lobby: this.lobby.phase !== "PLAYING",
            round: this.lobby.phase === "PLAYING" ? 1 : 0,
          }
        : {}),
      tick: state.tick,
      clock: this.clockTick,
      phase: state.phase,
      bros: state.bros.map((bro, id) => {
        const seat = this.seats[id];
        if (!seat) return null;
        const {
          x,
          feet,
          vx,
          vy,
          facing,
          life,
          grounded,
          support,
          knockX,
          fighter,
        } = bro;
        const { swing, movementLockedUntil, frozenUntil, shieldUntil } =
          fighter;
        return {
          x,
          feet,
          vx,
          vy,
          facing,
          life,
          grounded,
          support,
          knockX,
          connected: !!seat.client,
          movementLockedUntil,
          frozenUntil,
          shieldUntil,
          swing: swing
            ? {
                direction: swing.direction,
                activeAt: swing.activeAt,
                endsAt: swing.endsAt,
              }
            : null,
        };
      }),
      chaos: {
        ...(state.chaos.director
          ? {
              configuration: {
                difficulty: state.chaos.director,
                ...difficultyRules[state.chaos.director],
              },
            }
          : {}),
        event: state.chaos.event,
        abandoned: state.chaos.abandoned,
        transitions: state.chaos.records.slice(-4),
      },
      terrain: this.trackTerrain(),
      ...(state.enemies
        ? {
            enemies: state.enemies.active.map(projectEnemy),
            enemyDeaths: state.enemies.deaths,
            enemiesDefeated: state.enemies.defeated,
          }
        : {}),
      lava: state.lava,
      peels: state.powers.peels.map(({ x, y, landed }) => ({ x, y, landed })),
      nextPower: state.powers.nextAt,
      deferred: state.powers.deferred,
      effects: this.effects,
    };
    if (this.lobby) {
      const lobby = {
        ...this.lobby,
        remaining: this.deadline
          ? Math.max(0, Math.ceil((this.deadline - this.clockTick) / 30))
          : null,
        roster: this.seats.flatMap((seat, id) =>
          seat
            ? [
                {
                  id,
                  color: seat.color,
                  connected: !!seat.client,
                  ready: seat.ready,
                },
              ]
            : [],
        ),
      };
      if (only) only.send("lobby", lobby);
      else this.broadcast("lobby", lobby);
    }
    if (only) only.send("world", snapshot);
    else this.broadcast("world", snapshot);

    for (const [id, seat] of this.seats.entries()) {
      if (!seat?.client || (only && seat.client !== only)) continue;
      const { fighter, coyote, buffer } = state.bros[id];
      const owner: Owner = {
        clock: snapshot.clock,
        id,
        epoch: seat.input.epoch,
        ack: seat.input.ack,
        energy: fighter.energy,
        exhaustedUntil: fighter.exhaustedUntil,
        useLockedUntil: fighter.useLockedUntil,
        coyote,
        buffer,
        slot: projectPower(state, id).own,
      };
      seat.client.send("owner", owner);
    }
  }
}
