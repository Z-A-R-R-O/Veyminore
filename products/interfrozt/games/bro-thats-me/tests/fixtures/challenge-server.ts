import { startServer } from "../../server/start";
import { challengeMatch, challengeRules } from "./challenge-room";

const { server } = await startServer(
  Number(process.env.BTM_PORT ?? 2567),
  "127.0.0.1",
  {
    privateMatch: (_code, roster) =>
      challengeMatch(
        process.env.BTM_CHALLENGE === "still" ? "C06" : "C05",
        roster,
      ),
    chaosRules: challengeRules,
    countdownTicks: 12,
    loadingTicks: 6,
  },
);
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, () => void server.gracefullyShutdown(false));
