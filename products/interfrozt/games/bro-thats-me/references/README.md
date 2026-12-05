# Reference register

Sources informing this design: the user's approved direction in conversation (side-view, clean non-pixel 2D, up to four, independent matches, one heart, compulsory private powers, coordinated disasters and voice) and prior read-only Veyminore review. No source code or game assets copied into this package.

## Existing repository references (reviewed)
- [Veyminore README](https://github.com/Z-A-R-R-O/Veyminore/blob/main/README.md), [contributing](https://github.com/Z-A-R-R-O/Veyminore/blob/main/CONTRIBUTING.md), [architecture standard](https://github.com/Z-A-R-R-O/Veyminore/blob/main/docs/standards/architecture.md), [workspace glob](https://github.com/Z-A-R-R-O/Veyminore/blob/main/pnpm-workspace.yaml).
- [InterFrozt game conventions](https://github.com/Z-A-R-R-O/Veyminore/blob/main/products/interfrozt/README.md), [AROWGO README](https://github.com/Z-A-R-R-O/Veyminore/blob/main/products/interfrozt/games/arowgo/README.md), [manifest](https://github.com/Z-A-R-R-O/Veyminore/blob/main/products/interfrozt/games/arowgo/package.json), [current state](https://github.com/Z-A-R-R-O/Veyminore/blob/main/products/interfrozt/games/arowgo/docs/CURRENT-GAME-STATE.md), [architecture](https://github.com/Z-A-R-R-O/Veyminore/blob/main/products/interfrozt/games/arowgo/docs/specs/architecture-and-data.md), [build guide](https://github.com/Z-A-R-R-O/Veyminore/blob/main/products/interfrozt/games/arowgo/docs/build-guide.md).
- AROWGO docs identify multiplayer as a placeholder, Colyseus as candidate. No working realtime engine presumed reusable. Separate private InterFrozt website is not the game workspace.

## External engineering references (candidates to verify during spikes)
- [Phaser](https://phaser.io/) — rendering and input; [Colyseus](https://github.com/colyseus/colyseus), [Phaser tutorial](https://github.com/colyseus/tutorial-phaser) — room patterns and prediction; [LiveKit](https://docs.livekit.io/) — voice; [Capacitor](https://capacitorjs.com/docs) — mobile bridge; [Vitest](https://vitest.dev/), [Playwright](https://playwright.dev/) — testing. Recheck versions/licenses before implementation; no compatibility test conducted here.
- PICO PARK: shared side-view readability only; original artwork, characters, level geometry and mechanics implementation required.


## Game design references (inspiration, not code audit)
- [Among Us](https://www.innersloth.com/games/among-us/) — session lobby, repeated social matches, player identity and stats. No impostor copying.
- [PICO PARK](https://picoparkgame.com/) — shared-screen side-view cooperation and readable geometry.
- [ROUNDS](https://landfall.se/rounds) — power interactions and quick repeat combat.
- [Stick Fight](https://landfall.se/stick-fight-the-game) — simple expressive platform combat.
- [Boomerang Fu](https://www.boomerangfu.com/) — compact arenas and readable comedic power interactions.
These are reference pointers, not newly verified current feature/version claims; inspect official sources before any dependency or rights decision. No game assets copied.
