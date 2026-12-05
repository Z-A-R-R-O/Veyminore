import { roomProtocol } from "../src/network/lobby";
import type { IncomingMessage, ServerResponse } from "node:http";
import {
  Server,
  ServerError,
  matchMaker,
  type AuthContext,
} from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { PrivateRooms } from "./private-rooms";
import { SandboxRoom, type SandboxOptions } from "./sandbox-room";

export async function startServer(
  port: number,
  host = "127.0.0.1",
  options: SandboxOptions & { codeSource?: () => string } = {},
) {
  matchMaker.controller.exposedMethods = ["joinById"];
  matchMaker.controller.standardHttpStatus = true;
  const allowed = new Set(
    (process.env.BTM_ALLOWED_ORIGINS ?? "").split(",").filter(Boolean),
  );
  const originsOk = (origin: string) => {
    try {
      return (
        allowed.has(origin) ||
        ["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname)
      );
    } catch {
      return false;
    }
  };
  const transport = new WebSocketTransport({
    maxPayload: 768,
    perMessageDeflate: false,
    beforeUpgrade(request) {
      const origin = request.headers.get("origin");
      if (origin && !originsOk(origin))
        return new Response(null, { status: 403 });
    },
  });
  let roomId = "";
  const privateRooms = new PrivateRooms(options.codeSource);
  const server = new Server({
    transport,
    greet: false,
    gracefullyShutdown: false,
    express: (app) => {
      app.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
        const origin = req.headers.origin;
        if (origin && !originsOk(origin)) {
          res.writeHead(403).end();
          return;
        }
        next();
      });
      app.post("/private", (req: IncomingMessage, res: ServerResponse) =>
        privateRooms.handle(req, res),
      );
      app.post(
        "/private/:code",
        (
          req: IncomingMessage & { params: { code: string } },
          res: ServerResponse,
        ) => privateRooms.handle(req, res, req.params.code),
      );
      app.get("/sandbox", (_req: IncomingMessage, res: ServerResponse) =>
        res
          .writeHead(200, {
            "Content-Type": "application/json",
            "Cache-Control": "no-store",
          })
          .end(JSON.stringify({ roomId })),
      );
    },
  });
  server.define("sandbox", SandboxRoom, options);
  class PrivateRoom extends SandboxRoom {
    static async onAuth(_token: string, value: unknown, context: AuthContext) {
      const req = context.req;
      const target =
        req instanceof Request
          ? new URL(req.url).pathname.split("/").at(-1)
          : undefined;
      const access = value as {
        version?: unknown;
        resume?: unknown;
        ticket?: unknown;
      } | null;
      if (access?.version !== roomProtocol)
        throw new ServerError(4210, "Incompatible room protocol");
      const admission = target && privateRooms.admissions.get(target);
      if (!target || !admission)
        throw new ServerError(4210, "Room unavailable");
      if (
        access.resume === undefined &&
        !privateRooms.validTicket(target, access.ticket)
      )
        throw new ServerError(4210, "Room invitation required");
      admission(access.resume);
      if (access.resume === undefined)
        privateRooms.consume(target, access.ticket);
      return { privateRoom: target };
    }
  }
  server.define("private", PrivateRoom, { ...options, privateRooms });
  await server.listen(port, host);
  roomId = (await matchMaker.createRoom("sandbox", {})).roomId;
  return { server, roomId };
}
