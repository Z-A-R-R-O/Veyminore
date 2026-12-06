export type ActivationPolicy = "FREE" | "TARGET" | "SELF" | "GLOBAL";

type PowerDefinition = {
  id: string;
  semanticKey: string;
  name: string;
  icon: string;
  instruction: string;
  policy: ActivationPolicy;
  effect: "strike" | "attract-friends" | "launch" | "throw-peel";
  eligibility: "living" | "cooperative-friends";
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
} as const satisfies Record<string, PowerDefinition>;

export type PowerId = keyof typeof powerCatalog;
export const powerIds = Object.values(powerCatalog).map(({ id }) => id);
