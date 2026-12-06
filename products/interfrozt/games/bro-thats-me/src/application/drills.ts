import { createEnemies, makeEnemy } from "../domain/enemies";
import { announceChaos, chaosTuning, type ChaosId } from "../domain/chaos";
import type { Intent } from "../domain/movement";
import { issuePower, toTicks } from "../domain/powers";
import type { PowerId } from "../domain/power-catalog";
import { createSandbox, sandboxTuning, type Sandbox } from "../domain/movement";

export const drills = [
  ["free", "Free play"],
  ["friendly", "Friendly hit"],
  ["opponent", "Opponent hit"],
  ["energy", "Energy and misses"],
  ["trade", "Simultaneous punches"],
  ["stack", "Hit a stack"],
  ["gap", "Gap and ghost"],
  ["lava", "Lava contact"],
  ["wipe", "Co-op wipe"],
  ["power-batch", "Power drill: four assignments"],
  ["mega", "Power drill: Mega Punch hit"],
  ["mega-miss", "Power drill: Mega Punch waste"],
  ["hug", "Power drill: separated friends"],
  ["hug-alone", "Power drill: Group Hug fallback"],
  ["rocket", "Power drill: clear launch lane"],
  ["rocket-gap", "Power drill: launch toward gap"],
  ["banana", "Power drill: peel contact"],
  ["banana-gap", "Power drill: peel into gap"],
  ["power-exhausted", "Power drill: forced while exhausted"],
  ["power-locked", "Power drill: forced while USE-locked"],
  ["power-death", "Power drill: death before expiry"],
  ["power-tiebreak", "Power drill: USE on expiry tick"],
  ["power-wipe", "Power drill: wipe before expiry"],
  ["power-reset", "Power drill: reset active peel"],
  ["swap", "Power drill: safe swap"],
  ["swap-fallback", "Power drill: invalid swap and expiry"],
  ["freeze", "Power drill: freeze a nearby Bro"],
  ["shield", "Power drill: block Mega Punch"],
  ["power-jump", "Power drill: forced jump"],
  ["enemy-smol", "Enemy drill: Smol chase and punches"],
  ["enemy-zoomie", "Enemy drill: Zoomie dash"],
  ["enemy-freeze", "Enemy drill: Chill Bro vs Zoomie"],
  ["enemy-lava", "Enemy drill: Smol pushed into lava"],
  ["enemy-dark", "Enemy drill: Lights Out eyes"],
  ["blackout", "Disaster: Lights Out"],
  ["floor-gap", "Disaster: Floor Betrayal and restore"],
  ["floor-lava", "Disaster: Floor Lottery"],
  ["jump-success", "Challenge: synchronized jumps"],
  ["jump-failure", "Challenge: missed jumps"],
  ["jump-staggered", "Challenge: staggered jumps"],
  ["jump-duplicate", "Challenge: held and duplicate jumps"],
  ["jump-death", "Challenge: participant elimination"],
  ["jump-forced", "Challenge: Rocket excluded"],
  ["gap-rocket", "Terrain and Rocket Bro"],
  ["gap-hug", "Terrain and Group Hug"],
  ["gap-banana", "Terrain and Banana Bro"],
  ["gap-reset", "Reset during an open floor"],
] as const;

export type Drill = (typeof drills)[number][0];

export function startDrill(drill: Drill, seed = 1): Sandbox {
  const state = createSandbox(seed, {
    powersEnabled: drill === "free",
    chaosEnabled: drill === "free",
    mode: drill === "opponent" ? "sparring" : "cooperative",
  });
  const [gold, green, pink, blue] = state.bros;
  if (
    drill === "friendly" ||
    drill === "opponent" ||
    drill === "trade" ||
    drill === "stack"
  ) {
    Object.assign(gold, { x: 826, feet: 448 });
    Object.assign(green, { x: 891, feet: 448, facing: -1 });
    Object.assign(blue, { x: 585, feet: 448 });
    if (drill === "opponent") green.fighter.team = 1;
    if (drill === "stack")
      Object.assign(pink, { x: 891, feet: 374, support: 1 });
  } else if (drill === "energy") {
    state.lava = [];
    Object.assign(gold, { x: 260, feet: 448 });
  } else if (drill === "gap") {
    Object.assign(gold, { x: 437, feet: 448 });
  } else if (drill === "lava") {
    Object.assign(gold, { x: 318, feet: 448, facing: -1 });
  } else if (drill === "wipe") {
    state.lava = [
      { x: 52, y: 448, width: 405 },
      { x: 523, y: 448, width: 385 },
    ];
    for (const [id, x] of [225, 410, 570, 860].entries()) {
      Object.assign(state.bros[id], { x, feet: 428, grounded: false });
    }
  }
  if (drill.startsWith("enemy-")) {
    const enemy = makeEnemy(
      1,
      drill === "enemy-zoomie" || drill === "enemy-freeze" ? "E02" : "E01",
      drill === "enemy-lava" ? 197 : 660,
      448,
      0,
      0,
    );
    state.enemies = { ...createEnemies(), active: [enemy], nextId: 2 };
    Object.assign(gold, {
      x: drill === "enemy-lava" ? 150 : drill === "enemy-smol" ? 500 : 820,
      feet: 448,
      facing: drill === "enemy-lava" || drill === "enemy-smol" ? 1 : -1,
    });
    Object.assign(green, { x: 105, feet: 448 });
    Object.assign(blue, { x: 343, feet: 448 });
    if (drill === "enemy-smol") gold.x = 545;
    if (drill === "enemy-freeze") {
      gold.x = 754;
      issuePower(state.powers, 0, "P06", 0, 1680);
    }
  }
  configurePowerDrill(state, drill);
  configureChaosDrill(state, drill);
  return state;
}

function configurePowerDrill(state: Sandbox, drill: Drill) {
  const [gold, green, pink, blue] = state.bros;
  const grant = (id: PowerId, seconds = 14, owner = 0) =>
    issuePower(
      state.powers,
      owner,
      id,
      0,
      toTicks(seconds, sandboxTuning.tickRate),
    );
  switch (drill) {
    case "swap":
      grant("P05");
      break;
    case "swap-fallback":
      for (const bro of state.bros.slice(1)) bro.life = "GHOST";
      grant("P05", 3);
      break;
    case "freeze":
    case "shield":
      Object.assign(gold, { x: 325, feet: 448 });
      Object.assign(green, { x: 397, feet: 448, facing: -1 });
      grant(drill === "freeze" ? "P06" : "P07");
      if (drill === "shield") grant("P01", 4, 1);
      break;
    case "power-jump":
      grant("P08");
      break;
    case "power-batch":
      state.powers.nextAt = 1;
      break;
    case "mega":
    case "mega-miss":
      Object.assign(gold, { x: 700, feet: 448 });
      Object.assign(green, { x: 818, feet: drill === "mega" ? 448 : 264 });
      Object.assign(blue, { x: 278, feet: 322 });
      grant("P01");
      break;
    case "hug":
    case "hug-alone":
      state.lava = [];
      if (drill === "hug-alone") {
        for (const bro of [green, pink, blue]) {
          bro.life = "GHOST";
          bro.grounded = false;
        }
      }
      grant("P02");
      break;
    case "rocket":
    case "rocket-gap":
    case "power-exhausted":
    case "power-locked":
    case "power-tiebreak":
      Object.assign(gold, { x: drill === "rocket-gap" ? 375 : 590, feet: 448 });
      Object.assign(green, { x: 240, feet: 322 });
      Object.assign(blue, { x: 380, feet: 448 });
      if (drill === "rocket-gap") Object.assign(blue, { x: 92, feet: 448 });
      if (drill === "power-exhausted") {
        gold.fighter.energy = 0;
        gold.fighter.regenAfter = 600;
        gold.fighter.exhaustedUntil = 600;
      }
      if (drill === "power-locked") gold.fighter.useLockedUntil = 600;
      grant(
        "P03",
        drill === "power-exhausted" ||
          drill === "power-locked" ||
          drill === "power-tiebreak"
          ? 3
          : 14,
      );
      break;
    case "banana":
    case "banana-gap":
    case "power-reset":
      Object.assign(gold, { x: drill === "banana-gap" ? 377 : 625, feet: 448 });
      Object.assign(green, { x: drill === "banana" ? 723 : 90, feet: 448 });
      Object.assign(blue, { x: 870, feet: 448 });
      grant("P04");
      break;
    case "power-death":
      Object.assign(gold, { x: 246, feet: 420, grounded: false });
      grant("P03", 1);
      state.tick = sandboxTuning.tickRate - 2;
      gold.feet = 448;
      break;
    case "power-wipe":
      state.lava = [
        { x: 52, y: 448, width: 405 },
        { x: 523, y: 448, width: 385 },
      ];
      for (const [id, x] of [225, 410, 570, 860].entries()) {
        Object.assign(state.bros[id], { x, feet: 428, grounded: false });
        grant("P03", 2, id);
      }
      break;
  }
}

const chaosDrills: Partial<Record<Drill, ChaosId>> = {
  blackout: "C01",
  "enemy-dark": "C01",
  "floor-gap": "C02",
  "floor-lava": "C03",
  "jump-success": "C05",
  "jump-failure": "C05",
  "jump-staggered": "C05",
  "jump-duplicate": "C05",
  "jump-death": "C05",
  "jump-forced": "C05",
  "gap-rocket": "C02",
  "gap-hug": "C02",
  "gap-banana": "C02",
  "gap-reset": "C02",
};

function configureChaosDrill(state: Sandbox, drill: Drill) {
  const id = chaosDrills[drill];
  if (!id) return;
  const [gold, green, , blue] = state.bros;
  if (id === "C05") {
    Object.assign(gold, { x: drill === "jump-death" ? 436 : 90, feet: 448 });
    Object.assign(green, { x: 387, feet: 448 });
  }
  if (drill === "gap-rocket" || drill === "gap-banana" || drill === "gap-hug") {
    const power =
      drill === "gap-rocket" ? "P03" : drill === "gap-banana" ? "P04" : "P02";
    Object.assign(gold, {
      x: drill === "gap-hug" ? 780 : drill === "gap-banana" ? 725 : 695,
      feet: 448,
    });
    Object.assign(blue, { x: drill === "gap-hug" ? 911 : 597, feet: 448 });
    issuePower(state.powers, 0, power, 0, toTicks(14, sandboxTuning.tickRate));
  }
  if (drill === "floor-lava") Object.assign(blue, { x: 854, feet: 448 });
  if (drill === "jump-forced") {
    gold.facing = -1;
    issuePower(state.powers, 0, "P03", 0, toTicks(2, sandboxTuning.tickRate));
  }
  if (drill === "blackout")
    issuePower(state.powers, 0, "P04", 0, toTicks(14, sandboxTuning.tickRate));
  announceChaos(
    state.chaos,
    id,
    state.bros,
    state.mode,
    state.lava,
    0,
    sandboxTuning,
    { ...chaosTuning, warning: 1.6 },
    id === "C02" || id === "C03" ? "east" : undefined,
  );
}

export function scriptDrillInputs(
  drill: Drill,
  state: Sandbox,
  intents: Intent[],
) {
  const event = state.chaos.event;
  if (!event || event.id !== "C05") return;
  const elapsed = state.tick + 1 - event.starts;
  if (elapsed < 0 || event.phase === "RECOVERY") return;
  const jump = (id: number) => {
    intents[id] = { ...intents[id], jump: true };
  };
  if (drill === "jump-success" && elapsed === 88) {
    for (const id of event.participants) jump(id);
  }
  if (drill === "jump-staggered") {
    for (const id of event.participants) if (elapsed === 30 + id * 80) jump(id);
  }
  if (drill === "jump-duplicate" && elapsed >= 35 && elapsed < 250) jump(0);
  if (drill === "jump-death" && elapsed >= 20)
    intents[0] = { ...intents[0], move: 1 };
  if (drill === "jump-forced" && elapsed === 48)
    for (const id of event.participants.slice(1)) jump(id);
}
