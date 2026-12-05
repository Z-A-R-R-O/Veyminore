import type { IncomingMessage, ServerResponse } from "node:http";
import { Server, matchMaker } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { SandboxRoom, type SandboxOptions } from "./sandbox-room";

export async function startServer(
  port: number,
  host = "127.0.0.1",
  options: SandboxOptions = {},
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
  await server.listen(port, host);
  roomId = (await matchMaker.createRoom("sandbox", {})).roomId;
  return { server, roomId };
}
