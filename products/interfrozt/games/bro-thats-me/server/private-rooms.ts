import { randomBytes, randomInt } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { matchMaker } from "@colyseus/core";
import { codeAlphabet, codePattern, roomProtocol } from "../src/network/lobby";

const maxRooms = 64;
const windowMs = 60_000;
const roomTicketMs = 8_000;

export function randomRoomCode() {
  return Array.from(
    { length: 6 },
    () => codeAlphabet[randomInt(codeAlphabet.length)],
  ).join("");
}

export class PrivateRooms {
  private readonly codes = new Map<string, string>();
  private readonly opened = new Set<string>();
  readonly admissions = new Map<string, (resume: unknown) => void>();
  private readonly tickets = new Map<
    string,
    { roomId: string; expires: number }
  >();
  private readonly limits = new Map<
    string,
    { since: number; creates: number; joins: number }
  >();

  constructor(private readonly codeSource = randomRoomCode) {}

  private prune(now: number) {
    for (const [key, entry] of this.tickets)
      if (entry.expires <= now) this.tickets.delete(key);
    for (const [key, entry] of this.limits)
      if (now - entry.since >= windowMs) this.limits.delete(key);
  }

  private issue(roomId: string, now: number) {
    const ticket = randomBytes(24).toString("hex");
    this.tickets.set(ticket, { roomId, expires: now + roomTicketMs });
    return { roomId, ticket };
  }

  validTicket(roomId: string, ticket: unknown): ticket is string {
    if (typeof ticket !== "string" || !/^[a-f0-9]{48}$/.test(ticket))
      return false;
    const entry = this.tickets.get(ticket);
    return entry?.roomId === roomId && entry.expires > performance.now();
  }

  consume(roomId: string, ticket: unknown) {
    return this.validTicket(roomId, ticket) && this.tickets.delete(ticket);
  }

  open(code: string, roomId: string) {
    if (this.codes.get(code) === roomId) this.opened.add(code);
  }

  drop(code: string, roomId: string) {
    this.admissions.delete(roomId);
    if (this.codes.get(code) === roomId) {
      this.codes.delete(code);
      this.opened.delete(code);
    }
    for (const [key, entry] of this.tickets)
      if (entry.roomId === roomId) this.tickets.delete(key);
  }

  async handle(req: IncomingMessage, res: ServerResponse, code?: string) {
    const send = (status: number, body: object) =>
      res
        .writeHead(status, {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        })
        .end(JSON.stringify(body));
    if (req.headers["x-btm-protocol"] !== roomProtocol)
      return send(426, { message: "Incompatible room protocol" });

    const now = performance.now();
    this.prune(now);
    // Use the socket address, never a client-supplied forwarding header.
    const source = req.socket.remoteAddress ?? "unknown";
    const limit = this.limits.get(source) ?? {
      since: now,
      creates: 0,
      joins: 0,
    };
    if (!this.limits.has(source) && this.limits.size >= 512)
      return send(429, { message: "Too many room requests. Try again soon." });
    this.limits.set(source, limit);
    if (code === undefined ? ++limit.creates > 8 : ++limit.joins > 24)
      return send(429, { message: "Too many room requests. Try again soon." });

    if (code !== undefined) {
      const id =
        codePattern.test(code) && this.opened.has(code) && this.codes.get(code);
      if (!id) return send(404, { message: "Room code invalid or expired" });
      if (this.tickets.size >= 256)
        return send(429, {
          message: "Too many room requests. Try again soon.",
        });
      try {
        this.admissions.get(id)?.(undefined);
      } catch (error) {
        return send(409, {
          message: error instanceof Error ? error.message : "Room unavailable",
        });
      }
      return send(200, this.issue(id, now));
    }

    if (this.codes.size >= maxRooms || this.tickets.size >= 256)
      return send(503, { message: "Room limit reached. Try again soon." });
    let fresh: string | undefined;
    for (let attempt = 0; attempt < 32; attempt++) {
      const candidate = this.codeSource();
      if (codePattern.test(candidate) && !this.codes.has(candidate)) {
        fresh = candidate;
        break;
      }
    }
    if (!fresh)
      return send(503, { message: "Room code unavailable. Try again." });
    this.codes.set(fresh, "");
    try {
      const room = await matchMaker.createRoom("private", { code: fresh });
      this.codes.set(fresh, room.roomId);
      return send(201, this.issue(room.roomId, performance.now()));
    } catch {
      this.codes.delete(fresh);
      return send(503, { message: "Could not create room" });
    }
  }
}
