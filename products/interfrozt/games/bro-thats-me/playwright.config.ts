import { defineConfig, devices } from "@playwright/test";

const viteServer = {
  command: process.env.BTM_DEV_FIXTURES
    ? "pnpm exec vite --host 127.0.0.1 --port 4175 --strictPort"
    : "pnpm exec vite preview --host 127.0.0.1 --port 4175 --strictPort",
  url: "http://127.0.0.1:4175",
};

export default defineConfig({
  testDir: "./tests/e2e",
  use: {
    baseURL: "http://127.0.0.1:4175",
    launchOptions: {
      executablePath: process.env.BTM_CHROMIUM_PATH,
      args: process.env.BTM_VOICE_E2E
        ? ["--use-fake-device-for-media-stream"]
        : [],
    },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "landscape phone", use: { ...devices["Pixel 7 landscape"] } },
  ],
  webServer: process.env.BTM_NETWORK_E2E
    ? [
        viteServer,
        {
          command: process.env.BTM_ENEMY_E2E
            ? "pnpm exec tsx tests/fixtures/enemy-server.ts"
            : process.env.BTM_CHALLENGE
              ? "pnpm exec tsx tests/fixtures/challenge-server.ts"
              : process.env.BTM_DISASTER_E2E
                ? "pnpm exec tsx tests/fixtures/disaster-server.ts"
                : "pnpm server:dev",
          url: `http://127.0.0.1:${process.env.BTM_PORT ?? "2567"}/sandbox`,
        },
      ]
    : viteServer,
});
