export type ActivationPolicy = "FREE" | "TARGET" | "SELF" | "GLOBAL";

type PowerDefinition = {
  id: string;
  semanticKey: string;
  name: string;
  icon: string;
  instruction: string;
  policy: ActivationPolicy;
  effect:
    | "strike"
    | "attract-friends"
    | "launch"
    | "throw-peel"
    | "swap"
    | "freeze"
    | "shield"
    | "grounded-launch";
  eligibility: "living" | "cooperative-friends" | "safe-swap";
};

export const powerCatalog = {
  P01: {
    id: "P01",
    semanticKey: "wide-directional-strike",
    name: "Mega Punch",
    icon: "✊",
    instruction: "Face a target, then swing big.",
    policy: "FREE",
    effect: "strike",
    eligibility: "living",
  },
  P02: {
    id: "P02",
    semanticKey: "pull-living-friends",
    name: "Group Hug",
    icon: "🫂",
    instruction: "Stand somewhere safe. Pull friends in.",
    policy: "GLOBAL",
    effect: "attract-friends",
    eligibility: "cooperative-friends",
  },
  P03: {
    id: "P03",
    semanticKey: "self-facing-launch",
    name: "Rocket Bro",
    icon: "🚀",
    instruction: "Face a clear lane before launch.",
    policy: "SELF",
    effect: "launch",
    eligibility: "living",
  },
  P04: {
    id: "P04",
    semanticKey: "throw-slippery-peel",
    name: "Banana Bro",
    icon: "🍌",
    instruction: "Toss a peel ahead, or into a gap.",
    policy: "FREE",
    effect: "throw-peel",
    eligibility: "living",
  },
  P05: {
    id: "P05",
    semanticKey: "exchange-safe-positions",
    name: "Wrong Place",
    icon: "⇄",
    instruction: "Swap with a random Bro on safe ground.",
    policy: "TARGET",
    effect: "swap",
    eligibility: "safe-swap",
  },
  P06: {
    id: "P06",
    semanticKey: "freeze-nearby-drives",
    name: "Chill Bro",
    icon: "❄",
    instruction: "Freeze nearby Bros. Gravity stays on.",
    policy: "FREE",
    effect: "freeze",
    eligibility: "living",
  },
  P07: {
    id: "P07",
    semanticKey: "absorb-one-strike",
    name: "Not Today",
    icon: "🛡",
    instruction: "Block one punch within five seconds.",
    policy: "SELF",
    effect: "shield",
    eligibility: "living",
  },
  P08: {
    id: "P08",
    semanticKey: "launch-grounded-bros",
    name: "Everybody Jump!",
    icon: "⇈",
    instruction: "Launch grounded Bros. Power jumps don't defuse bombs.",
    policy: "GLOBAL",
    effect: "grounded-launch",
    eligibility: "living",
  },
} as const satisfies Record<string, PowerDefinition>;

export type PowerId = keyof typeof powerCatalog;
export const powerIds = Object.values(powerCatalog).map(({ id }) => id);
