import { configuredVoice } from "./voice";
import { startServer } from "./start";

const port = Number(process.env.BTM_PORT ?? 2567);
let voice: ReturnType<typeof configuredVoice>;
try {
  voice = configuredVoice(process.env);
} catch {
  console.warn(
    "Voice configuration invalid. The network sandbox will run without voice.",
  );
}
const { server } = await startServer(
  port,
  process.env.BTM_HOST ?? "127.0.0.1",
  { voice },
);
console.log(`BRO, THAT’S ME! network sandbox listening on port ${port}`);
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => void server.gracefullyShutdown(false));
}
