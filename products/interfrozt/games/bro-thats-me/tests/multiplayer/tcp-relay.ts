import { createConnection, createServer, type Socket } from "node:net";

export async function relay(
  port: number,
  rtt: number,
  jitter: number,
  listenPort = 0,
) {
  const sockets = new Set<Socket>();
  let seed = 81523;
  const proxy = createServer({ allowHalfOpen: true }, (incoming) => {
    const outgoing = createConnection({
      port,
      host: "127.0.0.1",
      allowHalfOpen: true,
    });
    sockets.add(incoming);
    sockets.add(outgoing);
    for (const [from, to] of [
      [incoming, outgoing],
      [outgoing, incoming],
    ] as const) {
      let lastAt = 0;
      from.on("data", (bytes) => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const offset = (seed / 4294967296 - 0.5) * jitter;
        const now = performance.now();
        lastAt = Math.max(lastAt, now + rtt / 2 + offset);
        setTimeout(
          () => {
            if (!to.destroyed) to.write(bytes);
          },
          Math.max(0, lastAt - now),
        );
      });
      from.on("end", () => setTimeout(() => to.end(), rtt + jitter));
      from.on("close", () => sockets.delete(from));
      from.on("error", () => to.destroy());
    }
  });
  await new Promise<void>((done) =>
    proxy.listen(listenPort, "127.0.0.1", done),
  );
  const address = proxy.address();
  if (!address || typeof address === "string")
    throw new Error("Relay did not listen");
  return {
    endpoint: `http://127.0.0.1:${address.port}`,
    close: () => {
      for (const socket of sockets) socket.destroy();
      proxy.close();
    },
  };
}
