import { startServer } from "./start";

const port = Number(process.env.BTM_PORT ?? 2567);
const { server } = await startServer(port, process.env.BTM_HOST ?? "127.0.0.1");
console.log(`BRO, THAT’S ME! network sandbox listening on port ${port}`);
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => void server.gracefullyShutdown(false));
}
