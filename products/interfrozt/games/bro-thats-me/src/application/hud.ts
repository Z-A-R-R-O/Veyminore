import {
  chaosCatalog,
  chaosTuning,
  synchronizedCount,
  type ChaosId,
} from "../domain/chaos";
import { mutableBlocks } from "../domain/terrain";
import { combatTuning } from "../domain/combat";
import { powerCatalog, type PowerId } from "../domain/power-catalog";
import { powerTuning, projectPower } from "../domain/powers";
import { sandboxTuning, type Sandbox } from "../domain/movement";

export type Hud = {
  owner: number;
  energy: number;
  energyMax: number;
  lives: Sandbox["bros"][number]["life"][];
  defeated: boolean;
  disaster: {
    id: ChaosId;
    name: string;
    phase: string;
    seconds: number;
    region: string | null;
    message: string;
    progress: string | null;
    stillness: number | null;
    consequence: string | null;
  } | null;
  ownPower: { id: PowerId; seconds: number; urgent: boolean } | null;
  nextPower: number | null;
  deferred: boolean;
  recent: {
    id: PowerId;
    forced: boolean;
    empty: boolean;
    fallback?: boolean;
  } | null;
  hint:
    | "PUNCH"
    | "WINDING UP"
    | "STUNNED"
    | "FROZEN"
    | "USE LOCKED"
    | "EXHAUSTED"
    | "GHOST";
};

export function readHud(state: Sandbox, selected: number): Hud {
  const { life, fighter } = state.bros[selected];
  const { tick } = state;
  let hint: Hud["hint"] = "PUNCH";
  if (life === "GHOST") hint = "GHOST";
  else if (tick < fighter.frozenUntil) hint = "FROZEN";
  else if (
    tick < fighter.exhaustedUntil ||
    fighter.energy < combatTuning.punchCost
  )
    hint = "EXHAUSTED";
  else if (tick < fighter.useLockedUntil) hint = "USE LOCKED";
  else if (tick < fighter.movementLockedUntil) hint = "STUNNED";
  else if (fighter.swing && tick < fighter.swing.activeAt) hint = "WINDING UP";
  const { own, nextAt, deferred } = projectPower(state, selected);
  const secondsUntil = (at: number) =>
    Math.max(0, Math.ceil((at - tick) / sandboxTuning.tickRate));
  const last = state.chaos.records.at(-1);
  const event = state.chaos.event;
  const disaster =
    event && state.phase === "playing"
      ? {
          id: event.id,
          name: chaosCatalog[event.id].name,
          phase: event.phase,
          seconds: secondsUntil(
            event.phase === "WARNING" ? event.starts : event.ends,
          ),
          region: event.block ? mutableBlocks[event.block].label : null,
          message:
            event.phase === "WARNING"
              ? chaosCatalog[event.id].warning
              : event.id === "C06"
                ? event.phase === "ACTIVE"
                  ? "GO! Stay still together."
                  : event.result === "held still"
                    ? "Perfectly still!"
                    : "ABSOLUTE CHAOS!"
                : event.id === "C05"
                  ? event.phase === "ACTIVE"
                    ? "GO! Jump within half a second of each other."
                    : event.result === "defused"
                      ? "Bomb defused!"
                      : "ABSOLUTE CHAOS!"
                  : event.phase === "ACTIVE"
                    ? event.id === "C01"
                      ? "Eyes only."
                      : event.id === "C02"
                        ? "Mind the gap."
                        : event.id === "C04"
                          ? "Enemy wave incoming!"
                          : "Stay off the lava."
                    : event.result === "left open"
                      ? "Gap stays open this round."
                      : event.id === "C02" && !event.restored
                        ? "Waiting for a clear floor."
                        : event.id === "C04"
                          ? "Wave deployed. Enemies are still active."
                          : "All clear.",
          stillness:
            event.id === "C06"
              ? Math.min(3, (event.stillTicks ?? 0) / sandboxTuning.tickRate)
              : null,
          progress:
            event.id === "C06"
              ? `${event.stillCount ?? 0}/${event.participants.length}`
              : event.id === "C05" &&
                  (event.phase !== "RECOVERY" || event.result === "defused")
                ? `${event.result === "defused" ? event.participants.length : synchronizedCount(event, tick, sandboxTuning.tickRate, chaosTuning)}/${event.participants.length}`
                : null,
          consequence: event.consequence,
        }
      : state.phase === "playing" &&
          last?.phase === "CANCELLED" &&
          (last.id === "C05" || last.id === "C06") &&
          tick - last.tick < 240
        ? {
            id: last.id,
            name: chaosCatalog[last.id].name,
            phase: "RECOVERY",
            seconds: secondsUntil(last.tick + 240),
            region: null,
            message: "Challenge cancelled",
            progress: null,
            stillness: null,
            consequence: null,
          }
        : null;
  return {
    owner: selected,
    disaster,
    ownPower: own
      ? {
          id: powerCatalog[own.id].id,
          seconds: secondsUntil(own.expires),
          urgent: secondsUntil(own.expires) <= powerTuning.warningSeconds,
        }
      : null,
    nextPower: nextAt === null ? null : secondsUntil(nextAt),
    deferred,
    recent: null,
    energy: Math.floor(fighter.energy + 1e-8),
    energyMax: combatTuning.maxEnergy,
    lives: state.bros.map((bro) => bro.life),
    defeated: state.phase === "defeat",
    hint,
  };
}
