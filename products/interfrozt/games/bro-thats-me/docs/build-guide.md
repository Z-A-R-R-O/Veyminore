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
