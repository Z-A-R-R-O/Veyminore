import type { NetworkSandbox } from "../network/client";
import Phaser from "phaser";
import {
  scriptDrillInputs,
  startDrill,
  type Drill,
} from "../application/drills";
import { readHud, type Hud } from "../application/hud";
import type { LocalControls } from "../application/local-controls";
import {
  sandboxTuning,
  stepSandbox,
  type Bro,
  type Sandbox,
} from "../domain/movement";
import { room } from "../domain/room";
import { arenaTerrain, isBlackout } from "../domain/chaos";
import { blockIds, mutableBlocks } from "../domain/terrain";
import { enemyCatalog } from "../domain/enemies";
import type { PowerEvent } from "../domain/powers";

const ink = 0x29233e;
const impactFeedback = { durationMs: 210, shakeMs: 75, shakeIntensity: 0.0018 };
type PowerFlash = { event: PowerEvent; age: number; empty: boolean };
type Burst = {
  x: number;
  y: number;
  age: number;
  kind: "hit" | "ghost" | "block";
};

function drawBro(
  graphics: Phaser.GameObjects.Graphics,
  style: (typeof room.cast)[number],
  bro: Bro,
  gait: number,
  stretch: number,
  selected: boolean,
  tick: number,
  time: number,
) {
  const { color, expression } = style;
  const { facing, fighter } = bro;
  const ghost = bro.life === "GHOST";
  const dizzy = tick < fighter.movementLockedUntil;
  const tired = !ghost && fighter.energy < 1e-8;
  const x = 0;
  const feet = 0;
  graphics.clear();
  graphics.setPosition(
    bro.x,
    bro.feet + (ghost ? Math.sin(time / 170) * 3 : 0),
  );
  graphics.setAlpha(ghost ? 0.59 : 1);
  graphics.setRotation(
    !ghost && bro.feet > 491 && time ? (bro.feet - 491) * facing * 0.017 : 0,
  );
  graphics.setScale(
    sandboxTuning.width / 74 / Math.sqrt(stretch),
    0.95 * stretch,
  );
  if (bro.grounded && bro.support === null) {
    graphics.fillStyle(ink, 0.15).fillEllipse(x, feet + 1, 78, 11);
  }
  if (selected) {
    graphics.fillStyle(ink, 0.9).fillTriangle(-8, -94, 8, -94, 0, -85);
  }

  if (ghost) {
    graphics.fillStyle(0xf7fff7).fillTriangle(-26, -22, 26, -22, -14, 3);
    graphics.fillEllipse(9, -16, 36, 22);
  } else {
    graphics.fillStyle(ink);
    graphics.fillRoundedRect(
      x - 23 + gait,
      feet - 21 - Math.max(0, gait),
      16,
      21,
      6,
    );
    graphics.fillRoundedRect(
      x + 7 - gait,
      feet - 21 - Math.max(0, -gait),
      16,
      21,
      6,
    );
  }
  graphics.lineStyle(4, ink).fillStyle(ghost ? 0xf7fff7 : color);
  graphics.fillRoundedRect(x - 37, feet - 78, 74, 64, 19);
  graphics.strokeRoundedRect(x - 37, feet - 78, 74, 64, 19);

  graphics.fillStyle(0xffffff, 0.38).fillEllipse(x - 19, feet - 67, 16, 6);
  graphics.fillStyle(0xfffaf1);
  for (const eye of [x - 13, x + 14]) {
    graphics.fillEllipse(eye, feet - 52, 23, tired ? 13 : 27);
  }
  graphics.fillStyle(ink);
  for (const eye of [x - 13, x + 14]) {
    const spin = dizzy ? time / 45 + eye : 0;
    graphics.fillEllipse(
      eye + (dizzy ? Math.cos(spin) * 6 : facing * 4),
      feet - 50 + (dizzy ? Math.sin(spin) * 5 : 0),
      10,
      tired ? 6 : 14,
    );
  }
  graphics.fillStyle(0xffffff);
  for (const eye of [x - 13, x + 14]) {
    if (!dizzy && !tired)
      graphics.fillCircle(eye + facing * 4 - 1, feet - 53, 2);
  }

  graphics.fillStyle(ink);
  if (expression === "surprise" || ghost || tired || dizzy) {
    graphics.fillEllipse(x + 1, feet - 30, 11, 13);
  } else if (expression === "grin") {
    graphics.fillRoundedRect(x - 9, feet - 34, 21, 12, 5);
    graphics.fillStyle(0xfffaf1).fillRoundedRect(x - 6, feet - 33, 15, 4, 2);
  } else {
    graphics.lineStyle(3, ink).beginPath();
    graphics.arc(x + 1, feet - 35, 8, 0.24, Math.PI - 0.24);
    graphics.strokePath();
  }

  const swing = fighter.swing;
  if (swing) {
    const active = tick >= swing.activeAt;
    const travel = active
      ? Math.max(
          0,
          1 - (tick - swing.activeAt) / (swing.endsAt - swing.activeAt),
        )
      : 0;
    const fist = swing.direction * (33 + 32 * travel);
    graphics
      .lineStyle(7, ink)
      .lineBetween(swing.direction * 29, -40, fist, -38);
    graphics.fillStyle(ink).fillCircle(fist, -38, 13);
    graphics.fillStyle(color).fillCircle(fist, -38, 10);
    if (active && travel > 0.45) {
      graphics.lineStyle(3, 0xfffaf1, travel);
      graphics.lineBetween(
        fist + swing.direction * 13,
        -49,
        fist + swing.direction * 27,
        -53,
      );
      graphics.lineBetween(
        fist + swing.direction * 14,
        -29,
        fist + swing.direction * 25,
        -27,
      );
    }
  }
}

class LocalRoom extends Phaser.Scene {
  private state: Sandbox;
  private bursts: Burst[] = [];
  private effects!: Phaser.GameObjects.Graphics;
  private enemyArt!: Phaser.GameObjects.Graphics;
  private powerArt!: Phaser.GameObjects.Graphics;
  private flashes: PowerFlash[] = [];
  private arenaArt!: Phaser.GameObjects.Graphics;
  private eventArt!: Phaser.GameObjects.Graphics;
  private darkness!: Phaser.GameObjects.Graphics;
  private terrainKey = "";
  private hudKey = "";
  private accumulatedMs = 0;
  private motionTime = 0;
  private characters: Phaser.GameObjects.Graphics[] = [];
  private landedMs = room.cast.map(() => 0);
  private stride = room.cast.map(() => 0);
  private reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  constructor(
    private controls: LocalControls,
    private drill: Drill,
    private report: (hud: Hud) => void,
    private network?: NetworkSandbox,
  ) {
    super("the-box");
    this.state = this.newSession();
  }

  private newSession() {
    const seed =
      this.drill === "free" ? crypto.getRandomValues(new Uint32Array(1))[0] : 1;
    return startDrill(this.drill, seed);
  }

  create() {
    const art = this.add.graphics();
    art.fillStyle(0xbddfd6).fillRect(0, 0, room.width, room.height);
    art.fillStyle(0xe0f1df).fillRoundedRect(28, 24, 904, 490, 31);

    // Large, low-contrast shapes keep the playable silhouettes in the foreground.
    art.fillStyle(0xc5e6d7).fillRoundedRect(58, 140, 844, 330, 37);
    art.fillStyle(0xd2ebdb).fillCircle(740, 264, 132);
    art.fillStyle(0xffe6a9).fillCircle(789, 175, 55);
    art.fillStyle(0xebf4da).fillEllipse(774, 223, 182, 24);
    art.fillEllipse(851, 225, 83, 17);
    art.fillStyle(0xb4dacf).fillRoundedRect(79, 376, 802, 112, 32);
    art.fillStyle(0xa7cfc3).fillRoundedRect(107, 405, 120, 58, 19);
    art.fillRoundedRect(744, 357, 95, 110, 22);
    art.fillStyle(0x91bfb5).fillRect(29, 482, 902, 32);

    this.arenaArt = this.add.graphics();
    this.eventArt = this.add.graphics().setDepth(room.height + 3);
    this.darkness = this.add.graphics().setDepth(room.height + 4);
    this.effects = this.add.graphics().setDepth(room.height + 1);
    this.enemyArt = this.add.graphics().setDepth(room.height);
    this.powerArt = this.add.graphics().setDepth(room.height + 2);
    this.controls.readUseNonce = (owner) =>
      this.network
        ? this.network.slotNonce(owner)
        : this.state.powers.slots[owner]?.nonce;
    this.characters = room.cast.map(() => this.add.graphics());
    this.paintTerrain();
    this.paintCharacters();
    this.paintEnemies();
    this.paintDisaster();
    this.publishHud();
  }

  update(_time: number, delta: number) {
    if (!this.network && this.controls.takeReset()) {
      this.state = this.newSession();
      this.flashes = [];
      this.bursts = [];
      this.paintTerrain();
      this.accumulatedMs = 0;
      this.landedMs.fill(0);
      this.stride.fill(0);
    }
    // Bound catch-up after a suspended tab. The domain always sees the same tick.
    const elapsed = Math.min(delta, 50);
    const tickMs = 1000 / sandboxTuning.tickRate;
    this.accumulatedMs += elapsed;
    this.motionTime += elapsed;
    for (const burst of this.bursts) burst.age += elapsed;
    for (const flash of this.flashes) flash.age += elapsed;
    this.flashes = this.flashes.filter(({ age }) => age < 1250);
    this.bursts = this.bursts.filter(
      ({ age }) => age < impactFeedback.durationMs,
    );
    this.landedMs = this.landedMs.map((remaining) =>
      Math.max(0, remaining - elapsed),
    );
    if (this.network) {
      this.accumulatedMs = 0;
      this.network.send(this.controls.takeIntents()[this.controls.selected]);
      const state = this.network.frame();
      if (state) {
        const before = this.state;
        for (const event of this.network.takeEffects()) {
          if (event.concealed) continue;
          if (event.kind === "hit") state.hits = [...state.hits, event.data];
          if (event.kind === "death")
            state.eliminations = [...state.eliminations, event.data];
          if (event.kind === "slip") state.powers.slips.push(event.data);
          if (event.kind === "power")
            state.powers.events.push({ ...event.data, nonce: 0 });
        }
        this.state = state;
        this.observe(before);
      }
    }
    while (this.accumulatedMs >= tickMs) {
      const before = this.state;
      const intents = this.controls.takeIntents();
      if (import.meta.env.DEV) scriptDrillInputs(this.drill, before, intents);
      if (this.drill === "trade" && intents[0].use)
        intents[1] = { move: 0, jump: false, use: true };
      if (this.drill === "power-tiebreak") {
        const slot = before.powers.slots[0];
        if (slot)
          intents[0] = {
            ...intents[0],
            use: before.tick + 1 === slot.expires,
            powerNonce: slot.nonce,
          };
      }
      this.state = stepSandbox(before, intents);
      this.observe(before);
      this.accumulatedMs -= tickMs;
    }
    this.paintCharacters();
    this.paintEnemies();
    this.paintBursts();
    this.paintPowers();
    this.paintTerrain();
    this.paintDisaster();
    this.publishHud();
  }

  private observe(before: Sandbox) {
    if (this.state !== before) {
      if (isBlackout(this.state.chaos)) {
        this.flashes = [];
        this.bursts = [];
        return;
      }
      if (this.state.phase === "defeat") this.flashes = [];
      for (const event of this.state.powers.events) {
        this.flashes.push({
          event,
          age: 0,
          empty: event.id === "P01" && event.targets.length === 0,
        });
      }
      for (const { x, y } of this.state.powers.slips)
        this.bursts.push({ x, y, age: 0, kind: "hit" });
      for (const { x, y, blocked } of this.state.hits)
        this.bursts.push({ x, y, age: 0, kind: blocked ? "block" : "hit" });
      for (const { x, feet } of this.state.eliminations) {
        this.bursts.push({
          x,
          y: Math.min(feet - 30, room.height - 25),
          age: 0,
          kind: "ghost",
        });
      }
      if (
        this.state.hits.length &&
        !this.reducedMotion.matches &&
        !isBlackout(this.state.chaos)
      ) {
        this.cameras.main.shake(
          impactFeedback.shakeMs,
          impactFeedback.shakeIntensity,
        );
      }
    }
    for (const [id, bro] of this.state.bros.entries()) {
      const previous = before.bros[id];
      if (previous.life !== bro.life) {
        this.landedMs[id] = 0;
        this.stride[id] = 0;
      } else if (bro.grounded && !previous.grounded && previous.vy > 100) {
        this.landedMs[id] = 115;
      }
      if (bro.grounded && Math.abs(bro.vx) > 12) {
        this.stride[id] += Math.abs(bro.x - previous.x) * 0.14;
      }
    }
  }

  private paintTerrain() {
    const terrain = arenaTerrain(
      this.state.chaos,
      this.state.lava,
      this.state.lobby,
      this.network?.displayedTerrain?.blocks,
    );
    const key = JSON.stringify([
      this.state.lobby,
      terrain.states,
      terrain.lava,
    ]);
    if (key === this.terrainKey) return;
    this.terrainKey = key;
    const art = this.arenaArt.clear();
    for (const { x, y, width, height } of terrain.surfaces) {
      art.fillStyle(ink, 0.15).fillRoundedRect(x + 4, y + 8, width, height, 9);
      art.fillStyle(0x60566d).fillRoundedRect(x, y, width, height, 9);
      art.fillStyle(0xf1cd82).fillRoundedRect(x, y, width, 13, 6);
      art.lineStyle(4, ink).strokeRoundedRect(x, y, width, height, 9);
      art.lineStyle(2, 0x8d7f96);
      for (let seam = x + 55; seam < x + width - 18; seam += 55) {
        art.lineBetween(seam, y + 15, seam, y + height - 3);
      }
    }

    for (const { x, y, width } of terrain.lava) {
      art.fillStyle(0x8f2536).fillRoundedRect(x, y, width, 34, 6);
      art.fillStyle(0xe95231).fillRoundedRect(x + 2, y, width - 4, 27, 5);
      art.fillStyle(0xffc858).fillRoundedRect(x + 3, y, width - 6, 8, 4);
      for (let dot = x + 10; dot < x + width - 4; dot += 14) {
        art.fillStyle(0xff8f46).fillCircle(dot, y + 16, 3);
      }
    }
    for (const id of blockIds) {
      const { x, y, width, height } = mutableBlocks[id];
      const phase = terrain.states[id];
      if (phase !== "SOLID") {
        // Keep a marker above the tile visible even where a touch pad covers the floor.
        const marked = phase === "WARNING" || phase === "LAVA";
        const center = x + width / 2;
        const color =
          phase === "LAVA"
            ? 0xf47746
            : phase === "WARNING"
              ? 0xffd765
              : 0xe6edf0;
        art.fillStyle(ink).fillRoundedRect(center - 13, y - 29, 26, 23, 7);
        art.fillStyle(color).fillRoundedRect(center - 10, y - 26, 20, 17, 5);
        art.fillStyle(ink);
        if (marked) {
          art.fillRoundedRect(center - 1.5, y - 24, 3, 7, 1);
          art.fillCircle(center, y - 14, 1.5);
        } else {
          art.fillTriangle(
            center - 5,
            y - 19,
            center + 5,
            y - 19,
            center,
            y - 13,
          );
        }
      }
      if (phase === "WARNING") {
        const orange =
          this.state.chaos.event?.id === "C03" ? 0xffa663 : 0xffd765;
        art.fillStyle(ink).fillRect(x, y, width, height);
        art.fillStyle(orange).fillRect(x + 2, y + 2, width - 4, 14);
        art.lineStyle(4, orange);
        for (let offset = 4; offset < width - 15; offset += 12) {
          art.lineBetween(x + offset, y + height - 7, x + offset + 12, y + 20);
        }
      } else if (phase === "OPEN" || phase === "RESTORING") {
        art.fillStyle(0x334358, 0.82).fillRect(x, y, width, height + 20);
        if (phase === "RESTORING") {
          art.lineStyle(3, 0xfbe4ab);
          for (let offset = 5; offset < width - 4; offset += 12) {
            art.lineBetween(x + offset, y + 2, x + offset + 6, y + 2);
          }
        }
      }
    }
  }

  private paintEnemies() {
    const art = this.enemyArt.clear();
    const { tick, enemies, chaos } = this.state;
    if (isBlackout(chaos)) return;
    for (const enemy of enemies?.active ?? []) {
      const { x, feet, kind, facing, state, toughness, until } = enemy;
      const { width, height } = enemyCatalog[kind];
      const top = feet - height;
      const frozen = tick < enemy.fighter.frozenUntil;
      const color = frozen ? 0x8fddf6 : kind === "E01" ? 0xdc7c81 : 0xb684dd;
      if (state === "TELEGRAPH" || state === "ATTACK") {
        const length = kind === "E02" ? 115 : 34;
        const start = x + (facing * width) / 2;
        const end = start + facing * length;
        art
          .lineStyle(state === "ATTACK" ? 7 : 3, 0xa52a35)
          .lineBetween(start, feet - 8, end, feet - 8);
        art
          .fillStyle(0xa52a35)
          .fillTriangle(
            end,
            feet - 8,
            end - facing * 13,
            feet - 20,
            end - facing * 13,
            feet + 1,
          );
      }
      art
        .fillStyle(ink)
        .fillRoundedRect(x - width / 2 - 2, top - 2, width + 4, height + 2, 12);
      art
        .fillStyle(color, state === "SPAWN_WARNING" ? 0.65 : 1)
        .fillRoundedRect(x - width / 2, top, width, height - 2, 10);
      art.fillStyle(0xfff9ed);
      for (const side of [-1, 1]) {
        const eye = x + facing * 4 + side * 7;
        art.fillTriangle(
          eye - 5,
          top + 13,
          eye + 5,
          top + 10,
          eye + facing * 2,
          top + 23,
        );
      }
      art.fillStyle(ink).fillRoundedRect(x - 6, feet - 12, 12, 4, 2);
      for (let i = 0; i < toughness; i++)
        art
          .fillStyle(0xfff1a3)
          .fillCircle(x + (2 * i - toughness + 1) * 5, top - 9, 3);
      if (state === "TELEGRAPH")
        art
          .lineStyle(3, 0xffeb87)
          .strokeCircle(x, top + 12, 12 + Math.min(9, (until - tick) / 10));
    }
    for (const death of enemies?.deaths ?? []) {
      const age = tick - death.tick;
      if (age < 0 || age > 45) continue;
      art
        .lineStyle(4, 0xffd877, 1 - age / 46)
        .strokeCircle(
          death.x,
          Math.min(room.height - 20, death.feet - 20),
          12 + age / 2,
        );
    }
  }

  private paintDisaster() {
    const art = this.eventArt.clear();
    const shade = this.darkness.clear();
    const blackout = isBlackout(this.state.chaos);
    if (blackout || this.network?.waitingForArena) {
      shade
        .fillStyle(0x000000)
        .fillRect(-40, -40, room.width + 80, room.height + 80);
      if (!blackout || this.network?.waitingForArena) return;
      for (const bro of this.state.bros) {
        if (bro.life !== "ALIVE") continue;
        shade.fillStyle(0xffffff);
        shade.fillEllipse(bro.x - 9 + bro.facing * 3, bro.feet - 49, 14, 19);
        shade.fillEllipse(bro.x + 10 + bro.facing * 3, bro.feet - 49, 14, 19);
      }
      for (const enemy of this.state.enemies?.active ?? []) {
        const y = enemy.feet - enemyCatalog[enemy.kind].height + 15;
        shade
          .fillStyle(0xff434e)
          .fillEllipse(enemy.x - 7, y, 9, 12)
          .fillEllipse(enemy.x + 7, y, 9, 12);
      }
      return;
    }
    const event = this.state.chaos.event;
    if (event?.id === "C04" && event.phase === "WARNING") {
      for (const { x, feet } of event.spawn ?? []) {
        art.lineStyle(3, 0xb43c54).strokeEllipse(x, feet - 3, 56, 14);
        art
          .fillStyle(0xb43c54)
          .fillTriangle(x, feet - 14, x - 9, feet - 30, x + 9, feet - 30);
      }
    }
    if (event?.id === "C06") {
      const x = room.width / 2;
      const y = 287;
      const color =
        event.result === "held still"
          ? 0x8cda9b
          : event.result
            ? 0xf37b52
            : 0xb6d4ff;
      art.fillStyle(color).fillRoundedRect(x - 25, y - 20, 50, 40, 8);
      art.lineStyle(3, ink).strokeRoundedRect(x - 25, y - 20, 50, 40, 8);
      art
        .fillStyle(ink)
        .fillRect(x - 9, y - 10, 6, 20)
        .fillRect(x + 3, y - 10, 6, 20);
      return;
    }
    if (event?.id !== "C05") return;
    const x = room.width / 2;
    const y = 287;
    const defused = event.result === "defused";
    const failed = event.phase === "RECOVERY" && !defused;
    art
      .fillStyle(failed ? 0xf37b52 : defused ? 0x8cda9b : 0x382d46)
      .fillCircle(x, y, 24);
    art.lineStyle(3, ink).strokeCircle(x, y, 24);
    if (defused || failed) {
      art.lineStyle(4, ink);
      if (defused) {
        art.lineBetween(x - 11, y, x - 3, y + 9);
        art.lineBetween(x - 3, y + 9, x + 12, y - 9);
      } else {
        art.lineBetween(x - 8, y - 8, x + 8, y + 8);
        art.lineBetween(x + 8, y - 8, x - 8, y + 8);
      }
      const color = defused ? 0xfcf6d5 : 0xffdc79;
      art
        .fillStyle(color)
        .fillCircle(x - 31, y + 4, 4)
        .fillCircle(x + 30, y - 6, 5);
    } else {
      art.fillStyle(0x756581).fillCircle(x - 7, y - 7, 9);
      art.lineStyle(4, ink).lineBetween(x + 11, y - 20, x + 21, y - 33);
      art
        .fillStyle(event.phase === "ACTIVE" ? 0xff7d51 : 0xffda6d)
        .fillCircle(x + 22, y - 34, 6);
    }
  }

  private paintBursts() {
    this.effects.clear();
    for (const { x, y, age, kind } of this.bursts) {
      const progress = age / impactFeedback.durationMs;
      const opacity = 1 - progress;
      const ghost = kind === "ghost";
      const travel = this.reducedMotion.matches ? 7 : 8 + 41 * progress;
      this.effects.lineStyle(
        ghost ? 2 : 4,
        kind === "block" ? 0xffbe32 : ghost ? 0xf6fff7 : 0xfff3ce,
        opacity,
      );
      this.effects.strokeCircle(x, y, travel / 1.6);
      for (let i = 0; i < 7; i++) {
        const angle = (i * Math.PI * 2) / 7;
        const radius = travel * (i % 2 ? 1 : 0.8);
        const px = x + Math.cos(angle) * radius;
        const py = y + Math.sin(angle) * radius;
        this.effects.fillStyle(i % 2 || ghost ? 0xfffaf1 : 0xffbf55, opacity);
        this.effects.fillCircle(px, py, 1 + opacity * (i % 2 ? 3 : 5));
      }
    }
  }

  private paintPowers() {
    const art = this.powerArt.clear();
    for (const bro of this.state.bros) {
      if (bro.life !== "ALIVE") continue;
      if (this.state.tick < bro.fighter.frozenUntil)
        art
          .fillStyle(0x8ae6ff, 0.45)
          .fillRoundedRect(bro.x - 23, bro.feet - 52, 46, 50, 9);
      if (this.state.tick < bro.fighter.shieldUntil)
        art
          .lineStyle(3, 0xffcf56, 0.9)
          .strokeEllipse(bro.x, bro.feet - 27, 65, 69);
    }
    for (const { x, y } of this.state.powers.peels) {
      // A short stem and curling flaps read as a peel at game scale.
      for (const [color, width] of [
        [0x493033, 6],
        [0xffd74f, 3],
      ]) {
        art.lineStyle(width, color).lineBetween(x - 2, y - 8, x + 1, y + 3);
        for (const side of [-1, 1]) {
          art.beginPath();
          art.moveTo(x + 1, y + 2);
          art.lineTo(x + side * 6, y + 6);
          art.lineTo(x + side * 11, y + 4);
          art.lineTo(x + side * 14, y - 1);
          art.strokePath();
        }
      }
      art.fillStyle(0x8b562d).fillCircle(x - 2, y - 8, 2);
    }
    for (const { event, age } of this.flashes) {
      const { id, x, y, direction, targets, fallback } = event;
      const fade = Math.max(0, 1 - age / 650);
      if (!fade) continue;
      const grow = this.reducedMotion.matches ? 1 : 1 + age / 590;
      if (id === "P01") {
        art
          .lineStyle(5, 0x9b427b, fade)
          .strokeEllipse(x + direction * 58, y, 85 * grow, 49 * grow);
        art
          .fillStyle(0xf8bc4b, fade)
          .fillRoundedRect(x + direction * 55 - 22, y - 19, 44, 38, 12);
        art
          .lineStyle(3, ink, fade)
          .strokeRoundedRect(x + direction * 55 - 22, y - 19, 44, 38, 12);
      } else if (id === "P02") {
        art.lineStyle(3, 0xc44c84, fade);
        for (const target of targets) {
          const bro = this.state.bros[target];
          art.lineBetween(x, y, bro.x, bro.feet - 37);
        }
        const size = (fallback ? 12 : 19) * grow;
        art
          .fillStyle(0xe15f93, fade)
          .fillCircle(x - size / 2, y - size / 3, size / 2);
        art.fillCircle(x + size / 2, y - size / 3, size / 2);
        art.fillTriangle(x - size, y, x + size, y, x, y + size);
      } else if (id === "P03") {
        const bro = this.state.bros[event.owner];
        const tail = bro.x - direction * 31;
        art
          .fillStyle(0xf27637, fade)
          .fillTriangle(
            tail,
            bro.feet - 48,
            tail,
            bro.feet - 16,
            tail - direction * 61 * grow,
            bro.feet - 31,
          );
        art
          .fillStyle(0xffd758, fade)
          .fillTriangle(
            tail,
            bro.feet - 42,
            tail,
            bro.feet - 23,
            tail - direction * 36 * grow,
            bro.feet - 31,
          );
        art
          .lineStyle(3, 0xfdeccf, fade)
          .lineBetween(x, y + 25, tail, bro.feet - 15);
      } else if (id === "P05") {
        const owner = this.state.bros[event.owner];
        art
          .lineStyle(5, 0xa751dc, fade)
          .lineBetween(x, y, owner.x, owner.feet - 22);
        art
          .strokeCircle(x, y, 22 * grow)
          .strokeCircle(owner.x, owner.feet - 22, 22 * grow);
      } else if (id === "P06" || id === "P07") {
        art
          .lineStyle(4, id === "P06" ? 0x73dbfa : 0xffcf56, fade)
          .strokeCircle(x, y, (id === "P06" ? 45 : 29) * grow);
      } else if (id === "P08") {
        for (const target of targets.length ? targets : [event.owner]) {
          const bro = this.state.bros[target];
          const top = bro.feet - 54;
          art
            .lineStyle(4, 0x27ab91, fade)
            .lineBetween(bro.x - 13, top + 12, bro.x, top)
            .lineBetween(bro.x, top, bro.x + 13, top + 12);
        }
      } else {
        art.lineStyle(3, 0xe8a723, fade).strokeCircle(x, y, 19 * grow);
        art
          .fillStyle(0xffda61, fade)
          .fillCircle(x + direction * (18 + age / 15), y - 15, 5);
      }
    }
  }

  private publishHud() {
    const recent = this.flashes.at(-1);
    const hud = readHud(this.state, this.controls.selected);
    if (recent && !isBlackout(this.state.chaos))
      hud.recent = {
        id: recent.event.id,
        empty: recent.empty,
        forced: recent.event.mode === "forced",
        fallback: recent.event.fallback,
      };
    const key = JSON.stringify(hud);
    if (key !== this.hudKey) {
      this.hudKey = key;
      this.report(hud);
    }
  }

  private paintCharacters() {
    for (const [id, bro] of this.state.bros.entries()) {
      let gait = 0;
      let stretch = 1;
      if (!this.reducedMotion.matches) {
        if (bro.grounded) {
          gait =
            Math.sin(this.stride[id]) * Math.min(1, Math.abs(bro.vx) / 120) * 8;
          stretch =
            1 +
            Math.sin(this.motionTime / 290 + id) * 0.022 -
            this.landedMs[id] / 900;
        } else {
          stretch = 1 + Math.min(0.12, Math.abs(bro.vy) / 4200);
        }
      }
      const graphic = this.characters[id].setDepth(bro.feet);
      graphic.setVisible(!this.network || this.network.present[id]);
      drawBro(
        graphic,
        room.cast[this.network?.color(id) ?? id],
        bro,
        gait,
        stretch,
        id === this.controls.selected,
        this.state.tick,
        this.reducedMotion.matches ? 0 : this.motionTime,
      );
    }
  }
}

export function mountLocalRoom(
  parent: HTMLElement,
  controls: LocalControls,
  drill: Drill,
  report: (hud: Hud) => void,
  network?: NetworkSandbox,
) {
  const game = new Phaser.Game({
    type: Phaser.CANVAS,
    parent,
    width: room.width,
    height: room.height,
    transparent: false,
    scene: new LocalRoom(controls, drill, report, network),
  });

  return () => {
    controls.readUseNonce = () => undefined;
    game.destroy(true);
  };
}
