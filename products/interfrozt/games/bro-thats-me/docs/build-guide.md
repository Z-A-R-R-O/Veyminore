# Build and verification guide

Use Node 24+ and the repository-pinned pnpm version. Run from the Veyminore root.

```sh
pnpm --filter @veyminore/bro-thats-me install --frozen-lockfile
pnpm --filter @veyminore/bro-thats-me dev
pnpm --filter @veyminore/bro-thats-me typecheck
pnpm --filter @veyminore/bro-thats-me test
pnpm --filter @veyminore/bro-thats-me lint
pnpm --filter @veyminore/bro-thats-me build
pnpm --filter @veyminore/bro-thats-me exec playwright install chromium
pnpm --filter @veyminore/bro-thats-me test:e2e
```

Open the URL printed by Vite. Browser checks serve the production build locally. Set `BTM_CHROMIUM_PATH` to use an installed compatible Chromium. Vitest checks the room data without a browser. React mounts the screen and Phaser renders the room from plain TypeScript data.

See the [verification record](verification/2026-12-05-btm-001.md) for the environment and results. Capacitor remains a candidate for native work. Android signing, installation, orientation and physical input have their own future verification gates.

## Run the authoritative sandbox

Start the server and client in separate terminals from the repository root.

```sh
pnpm --filter @veyminore/bro-thats-me install --frozen-lockfile
pnpm --filter @veyminore/bro-thats-me server:dev
pnpm --filter @veyminore/bro-thats-me dev --port 4173
```

Open `http://127.0.0.1:4173/?network` in two independent browser contexts or profiles and choose Connect in each. Open a third and fourth context the same way. The single sandbox room rejects a fifth connection. The plain URL opens the local sandbox. Vite forwards the same-origin `/net` HTTP and WebSocket traffic to the server on port 2567. Reusing the same context allows reconnect during the 20-second reservation. Restart the server for a clean room once the seats have been used.

```sh
pnpm --filter @veyminore/bro-thats-me test:network
BTM_PORT=2667 BTM_NETWORK_E2E=1 BTM_DEV_FIXTURES=1 pnpm --filter @veyminore/bro-thats-me test:e2e network.spec.ts
```

See the [network verification record](verification/2026-12-05-btm-003.md) for tested versions and transport limits.
