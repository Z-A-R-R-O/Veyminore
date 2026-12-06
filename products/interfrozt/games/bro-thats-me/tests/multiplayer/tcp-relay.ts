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
      let timer: ReturnType<typeof setTimeout> | undefined;
      const queue: { at: number; bytes: Buffer | null }[] = [];
      function schedule() {
        if (timer || !queue.length) return;
        timer = setTimeout(
          () => {
            timer = undefined;
            while (queue[0] && queue[0].at <= performance.now()) {
              const { bytes } = queue.shift()!;
              if (to.destroyed) continue;
              if (bytes === null) to.end();
              else to.write(bytes);
            }
            schedule();
          },
          Math.ceil(Math.max(0, queue[0].at - performance.now())),
        );
      }
      function enqueue(bytes: Buffer | null, delay: number) {
        lastAt = Math.max(lastAt, performance.now() + delay);
        queue.push({ at: lastAt, bytes });
        schedule();
      }
      from.on("data", (bytes) => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const offset = (seed / 4294967296 - 0.5) * jitter;
        enqueue(bytes, rtt / 2 + offset);
      });
      // A single queue prevents timer coalescing from reordering TCP chunks.
      from.on("end", () => enqueue(null, rtt + jitter));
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
