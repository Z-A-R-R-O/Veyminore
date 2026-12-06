import { startServer } from "../../server/start";
import { createEnemies, makeEnemy } from "../../src/domain/enemies";
import { createSandbox } from "../../src/domain/movement";

const { server } = await startServer(
  Number(process.env.BTM_PORT ?? 2567),
  "127.0.0.1",
  {
    countdownTicks: 12,
    loadingTicks: 6,
    seedSource: () => 1536,
    ...(process.env.BTM_ENEMY_E2E === "combat"
      ? {
          privateMatch() {
            const state = createSandbox(87, {
              lava: [],
              chaosEnabled: false,
              powersEnabled: false,
            });
            state.enemies = {
              ...createEnemies(),
              active: [makeEnemy(1, "E01", 690, 448, 720, 0)],
              nextId: 2,
            };
            Object.assign(state.bros[0], { x: 628, feet: 448, facing: 1 });
            Object.assign(state.bros[1], { x: 752, feet: 448, facing: -1 });
            return state;
          },
        }
      : {}),
  },
);
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, () => void server.gracefullyShutdown(false));
