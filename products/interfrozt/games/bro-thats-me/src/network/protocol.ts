import type { PublicEnemy, EnemyDeath } from "../domain/enemies";
import type { Difficulty, difficultyRules } from "../domain/difficulty";
import type { Bro, Elimination, Lava, Move, Sandbox } from "../domain/movement";
import type { Fighter, Hit } from "../domain/combat";
import type { ChaosState, EventRecord } from "../domain/chaos";
import type { BlockId, BlockState } from "../domain/terrain";
import type { Peel, PowerEvent, PowerSlot, SlipEvent } from "../domain/powers";

export type Input = {
  seq: number;
  epoch: number;
  move: Move;
  fly: Move;
  jump: boolean;
  use: boolean;
  nonce?: number;
};

const inputFields = new Set([
  "seq",
  "epoch",
  "move",
  "fly",
  "jump",
  "use",
  "nonce",
]);
const positiveInt = (n: unknown): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n > 0;
const direction = (n: unknown): n is Move => n === -1 || n === 0 || n === 1;

export function validInput(value: unknown): value is Input {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const v = value as Partial<Input>;
  return (
    Object.keys(v).every((key) => inputFields.has(key)) &&
    positiveInt(v.seq) &&
    positiveInt(v.epoch) &&
    direction(v.move) &&
    direction(v.fly) &&
    typeof v.jump === "boolean" &&
    typeof v.use === "boolean" &&
    (v.nonce === undefined || (v.use && positiveInt(v.nonce)))
  );
}

export type PublicBro = Pick<
  Bro,
  | "x"
  | "feet"
  | "vx"
  | "vy"
  | "facing"
  | "life"
  | "grounded"
  | "support"
  | "knockX"
> & {
  connected: boolean;
  movementLockedUntil: number;
  frozenUntil: number;
  shieldUntil: number;
  swing: Pick<
    NonNullable<Fighter["swing"]>,
    "direction" | "activeAt" | "endsAt"
  > | null;
};

export type PublicEffect = { tick: number; concealed?: boolean } & (
  | { seq: number; kind: "hit"; data: Hit }
  | { seq: number; kind: "death"; data: Elimination }
  | { seq: number; kind: "power"; data: Omit<PowerEvent, "nonce"> }
  | { seq: number; kind: "slip"; data: SlipEvent }
);

export type Snapshot = {
  tick: number;
  clock: number;
  lobby?: boolean;
  round?: number;
  bros: (PublicBro | null)[];
  phase: Sandbox["phase"];
  chaos: Pick<ChaosState, "event" | "abandoned"> & {
    transitions: EventRecord[];
    configuration?: {
      difficulty: Difficulty;
    } & (typeof difficultyRules)[Difficulty];
  };
  terrain: {
    revision: number;
    blocks: Readonly<Record<BlockId, BlockState>>;
  };
  enemies?: PublicEnemy[];
  enemyDeaths?: EnemyDeath[];
  enemiesDefeated?: number;
  lava: readonly Lava[];
  peels: Pick<Peel, "x" | "y" | "landed">[];
  nextPower: number | null;
  deferred: boolean;
  effects: PublicEffect[];
};

export type Owner = {
  clock: number;
  id: number;
  epoch: number;
  ack: number;
  energy: number;
  useLockedUntil: number;
  exhaustedUntil: number;
  coyote: number;
  buffer: number;
  slot: PowerSlot | null;
};

export type Session = { id: number; epoch: number; credential: string };
