# BRO, THAT'S ME!

**Four friends. One heart each. Unlimited chaos.**

Original 2–4-player mobile social party platform fighter from InterFrozt, Veyminore's games initiative. Random co-op and versus objectives, compulsory secret timed powers, energy-based punching, synchronized disasters, playable ghosts, private voice and instant repeat matches. Smooth 2D side-view; not a level campaign.

**Status:** playable one-heart chaos sandbox through BTM-025. Owner: Veyminore. See [current state](docs/CURRENT-GAME-STATE.md) for the verified scope.

## Start here
- [Masterplan](MASTERPLAN.md) — revised game vision.
- [Design baseline](docs/DESIGN-BASELINE.md) — confirmed choices and remaining decisions.
- [Documentation index](docs/README.md) — authoritative specifications.
- [Prototype plan](docs/PROTOTYPE-PLAN.md) — local sandbox first, then network and friend proof.
- [Current state](docs/CURRENT-GAME-STATE.md) and [backlog](docs/execution-backlog.md) — evidence and next task.
- [Agent instructions](AGENTS.md) — read before coding.

## Placement and operating notes
`products/interfrozt/games/bro-thats-me/` within [Veyminore](https://github.com/Z-A-R-R-O/Veyminore). Leave AROWGO and InterFrozt website untouched. Run `pnpm --filter @veyminore/bro-thats-me dev` from the repository root after installing the locked dependencies. See the [build guide](docs/build-guide.md) for checks. Preserve actual evidence; never equate a planned feature with a release.


## Play the local sandbox

- Use **←/→** or **A/D** to move, **Space**, **W**, or **↑** to jump, and **J** to punch. On touch, hold a movement arrow and use **↑** and **USE** with separate contacts. Accepted punches spend energy even when they miss. When a private power appears, the same button activates it. Watch the expiry clock and the shared countdown to the next batch.
- Select a character with **1–4** or the numbered color buttons. Press **R** or **↺** to reset the current session.
- To try a stack, select Blue (**4**) and move it toward the right wall. Select Pink (**3**) and walk off its raised platform onto Blue. Switch back to Blue and move to carry Pink.
- The orange floor strip is active lava. The floor gap also eliminates. A ghost can pass through the room and descend with **↓** or **S**. The ghost’s Down pad occupies the USE spot.
- In the Vite development build, the **Local developer drill** selector starts a reproducible setup. **Friendly hit**, **Opponent hit**, **Simultaneous punches**, and **Hit a stack** are ready for Gold to punch. **Energy and misses** clears Gold’s strike lane. In **Gap and ghost**, walk right. In **Lava contact**, walk left. **Co-op wipe** places the whole squad above lava. Choose **Free play** to leave a drill. The drills run in one browser with passive or scripted characters.

- The **Power drill** entries cover a four-way assignment, both Mega Punch outcomes, separated and lone Group Hug, safe and risky Rocket launches, and peel contact and gap wasting. Select the drill and use **J** or tap the power icon. The exhausted and USE-locked drills force Rocket after three seconds. The expiry-tick drill submits a scripted manual input on that exact simulation tick. Choose **Free play** to resume normal timing.

- Free play schedules Lights Out, Floor Betrayal and Floor Lottery. The shared event card shows the countdown and affected floor. The private power card stays available during darkness.
- In development, select **Disaster** or **Challenge** entries. **Challenge: synchronized jumps** executes four grounded jump inputs on the same tick. **Challenge: staggered jumps** spaces them too far apart. Challenges use scripted participants for this local proof. The other drills exercise a lost participant, a held jump, Rocket motion and three power effects during mutable terrain.

To verify development-only drills, run `BTM_DEV_FIXTURES=1 pnpm test:e2e chaos.spec.ts drills.spec.ts powers.spec.ts` from the game package. The regular Playwright command checks the built app.
