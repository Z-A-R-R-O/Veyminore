import { relay } from "../multiplayer/tcp-relay";
import { startServer } from "../../server/start";
import { blackoutFixture, disasterMatch, quickChaos } from "./disaster-room";

const port = Number(process.env.BTM_PORT ?? 2567);
const rtt = Number(process.env.BTM_DISASTER_RTT ?? 0);
const upstream = rtt ? port + 30 : port;
const { server } = await startServer(upstream, "127.0.0.1", {
  privateMatch:
    process.env.BTM_DISASTER_KIND === "gap"
      ? () =>
          disasterMatch("C02", "east", (state) => {
            Object.assign(state.bros[0], { x: 735, feet: 448 });
            Object.assign(state.bros[1], { x: 853, feet: 448 });
          })
      : blackoutFixture,
  chaosRules: quickChaos,
  countdownTicks: 12,
  loadingTicks: 6,
});
const route = rtt ? await relay(upstream, rtt, 30, port) : null;
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, () => {
    route?.close();
    void server.gracefullyShutdown(false);
  });
