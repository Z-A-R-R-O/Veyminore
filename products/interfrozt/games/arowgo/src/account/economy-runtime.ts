import { WebAccountApi } from "./web-api";
import {
  EconomyClient,
  economyRequest,
  type EconomyState,
} from "./economy-api";
import type { Profile, SkinId } from "../storage/profile";
import type { Session } from "../application/session";
import { isAvatar } from "../storage/avatars";
import { readAvatarFrame } from "../storage/avatar-frames";
export const ECONOMY_BINDING = "arowgo.economy.binding.v1";
let owner: string | null = null;
let current: EconomyState | null = null;
let client: EconomyClient;
let message = "";
const listeners = new Set<() => void>();
export const economyOwner = () => owner;
export const economyState = () => current;
export const economyMessage = () => message;
export const subscribeEconomy = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
const emit = () => listeners.forEach((fn) => fn());
export const gameStorage = {
  getItem: (key: string) =>
    localStorage.getItem(owner ? `arowgo.economy.${owner}.save.${key}` : key),
  setItem: (key: string, value: string) =>
    localStorage.setItem(
      owner ? `arowgo.economy.${owner}.save.${key}` : key,
      value,
    ),
};
export async function refreshEconomy() {
  if (!owner) return;
  const next = (await economyRequest(owner, {
    action: "wallet",
  })) as EconomyState;
  if (next.accountId !== owner || !next.wallet || !next.migration)
    throw Error("migration-required");
  if (!current || next.wallet.revision >= current.wallet!.revision)
    current = next;
  emit();
}
export async function initializeEconomy() {
  const bound = localStorage.getItem(ECONOMY_BINDING);
  if (!bound) return;
  if (!import.meta.env.DEV)
    throw Error("Account wallet preview requires the development server.");
  if (!/^[a-f0-9]{1,64}$/i.test(bound))
    throw Error("Invalid account wallet binding.");
  const session = await new WebAccountApi(true).session();
  if (session.account?.id !== bound)
    throw Error(
      "Sign in to the account used for this wallet before continuing.",
    );
  owner = bound;
  client = new EconomyClient(owner, localStorage, (input) =>
    economyRequest(owner!, input),
  );
  await refreshEconomy();
  message = "Account wallet connected";
  await retryEquip();
}
export function accountProfile(profile: Profile): Profile {
  if (!current?.wallet) return profile;
  return {
    ...profile,
    gems: current.wallet.gems,
    lastReward: current.lastReward ?? profile.lastReward,
    owned: current.inventory,
    equipped: current.inventory.includes(
      current.preference?.equipped ?? profile.equipped,
    )
      ? (current.preference?.equipped ?? profile.equipped)
      : "classic",
    avatar:
      current.preference?.avatar && isAvatar(current.preference.avatar)
        ? current.preference.avatar
        : profile.avatar,
    avatarFrame:
      current.preference?.frame !== undefined &&
      current.preference.frame !== null
        ? readAvatarFrame(current.preference.frame)
        : profile.avatarFrame,
    name:
      typeof current.preference?.name === "string" &&
      current.preference.name.trim()
        ? current.preference.name.trim().slice(0, 20)
        : profile.name,
    gemGiftClaimed: current.claims.includes("gem-gift"),
    welcomeClaimed: current.claims.includes("welcome-chest"),
  };
}
export async function walletAction(input: Record<string, unknown>) {
  if (!owner) throw Error("wallet-not-connected");
  try {
    const result = await client.run("purchase", input, true);
    await refreshEconomy();
    client.acknowledge("purchase");
    message = "Wallet saved";
    emit();
    return result;
  } catch (e) {
    message =
      "Wallet request needs attention. Retry the same action to recover its receipt.";
    emit();
    throw e;
  }
}
async function attempt(state: Session) {
  return client.run(
    `begin-${state.attemptId}`,
    { action: "begin", levelId: state.levelId },
    true,
  );
}
export async function timeBoost(state: Session) {
  const a = await attempt(state);
  const result = await client.run(
    `boost-${state.attemptId}`,
    { action: "boost", attemptId: a.attemptId },
    true,
  );
  await refreshEconomy();
  return result.granted === true;
}
async function submitCompletion(state: Session) {
  if (!owner || state.mode !== "story" || state.status !== "complete") return;
  const queueKey = `arowgo.economy.${owner}.completion.${state.attemptId}`;
  if (hasCompletionReceipt(state)) {
    await refreshEconomy();
    localStorage.removeItem(queueKey);
    return;
  }
  if (!state.moveLog?.length) return;
  localStorage.setItem(queueKey, JSON.stringify(state));
  message = "Saving level and stars to your account…";
  emit();
  try {
    const a = await attempt(state);
    const r = await client.run(
      `complete-v2-${state.attemptId}`,
      {
        action: "complete",
        attemptId: a.attemptId,
        moves: state.moveLog,
        ...(state.scoringVersion === 2 ? { elapsedMs: state.elapsedMs } : {}),
      },
      true,
    );
    await refreshEconomy();
    localStorage.removeItem(queueKey);
    message = r.awarded
      ? `+${r.awarded} coins saved to your account`
      : `Level and ${r.bestStars} stars saved; first-clear reward already collected`;
    emit();
  } catch {
    message = "Progress pending. Keep this save and reconnect to retry safely.";
    emit();
  }
}

export function hasBoostReceipt(state: Session) {
  if (!owner) return false;
  try {
    const record = JSON.parse(
      localStorage.getItem(
        `arowgo.economy.${owner}.operation.boost-${state.attemptId}`,
      ) ?? "null",
    );
    return record?.result?.granted === true;
  } catch {
    return false;
  }
}

let flushing = false;
function hasCompletionReceipt(state: Session) {
  if (!owner) return false;
  try {
    return !!JSON.parse(
      localStorage.getItem(
        `arowgo.economy.${owner}.operation.complete-v2-${state.attemptId}`,
      ) ?? "null",
    )?.result;
  } catch {
    return false;
  }
}
export async function flushCompletions(states: Session[]) {
  if (!owner || flushing) return;
  flushing = true;
  try {
    await retryEquip();
    for (const state of states)
      if (
        state.status === "complete" &&
        state.mode === "story" &&
        state.moveLog?.length &&
        !hasCompletionReceipt(state)
      )
        localStorage.setItem(
          `arowgo.economy.${owner}.completion.${state.attemptId}`,
          JSON.stringify(state),
        );
    const prefix = `arowgo.economy.${owner}.completion.`;
    const queued = Object.keys(localStorage)
      .filter((k) => k.startsWith(prefix))
      .map((k) => JSON.parse(localStorage.getItem(k)!));
    for (const state of queued) await submitCompletion(state);
  } catch {
    message = "Reward recovery needs attention. Your local save has been kept.";
    emit();
  } finally {
    flushing = false;
  }
}

/** Resume an uncertain equip with its original revision/operation before accepting another choice. */
export async function retryEquip() {
  if (!owner) return true;
  const pending = client.pending("equip");
  if (!pending) return true;
  try {
    await client.run("equip", pending, true);
    await refreshEconomy();
    client.acknowledge("equip");
    message = "Equipped skin saved to your account";
    emit();
    return true;
  } catch (error) {
    if (error instanceof Error && error.message === "preference-conflict") {
      await refreshEconomy().catch(() => {});
      message =
        "Your equipped skin changed on the account. Choose again to replace it.";
    } else message = "Skin selection pending. Reconnect to retry safely.";
    emit();
    return false;
  }
}
export async function equipSkin(skin: SkinId): Promise<boolean> {
  if (!owner) return false;
  try {
    if (!(await retryEquip())) return false;
    if (client.pending("equip")) return false;
    await client.run(
      "equip",
      {
        action: "equip",
        skin,
        expectedRevision: current?.preference?.revision ?? 0,
      },
      true,
    );
    await refreshEconomy();
    client.acknowledge("equip");
    message = "Equipped skin saved to your account";
    emit();
    return true;
  } catch (error) {
    if (error instanceof Error && error.message === "preference-conflict") {
      await refreshEconomy().catch(() => {});
      message =
        "Your equipped skin changed on the account. Choose again to replace it.";
    } else message = "Skin selection pending. Retry to confirm your selection.";
    emit();
    return false;
  }
}

export async function updateAppearance(appearance: {
  avatar?: string;
  frame?: string;
  name?: string;
}): Promise<boolean> {
  if (!owner) return false;
  try {
    await client.run(
      "appearance",
      {
        action: "appearance",
        ...appearance,
        expectedRevision: current?.preference?.revision ?? 0,
      },
      true,
    );
    await refreshEconomy();
    client.acknowledge("appearance");
    message = "Appearance saved to your account";
    emit();
    return true;
  } catch (error) {
    if (error instanceof Error && error.message === "preference-conflict") {
      await refreshEconomy().catch(() => {});
      message =
        "Your appearance changed on another device. Refresh to view latest.";
    } else {
      message = "Appearance update pending. Retry to confirm.";
    }
    emit();
    return false;
  }
}

/** The server chooses the UTC day and persists the issued board. */
export async function beginAccountDaily(): Promise<{
  date: string;
  level: import("../domain/rules").Level;
}> {
  if (!owner) throw Error("wallet-not-connected");
  const account = owner;
  const dailyClient = new EconomyClient(account, localStorage, (input) =>
    economyRequest(account, input),
  );
  const challenge = await dailyClient.run("daily-start", {
    action: "daily-start",
  });
  if (owner !== account) throw Error("account-changed");
  await refreshEconomy();
  return challenge;
}
export async function completeAccountDaily(date: string, state: Session) {
  if (
    !owner ||
    state.mode !== "story" ||
    state.status !== "complete" ||
    !state.moveLog?.length
  )
    throw Error("invalid-completion");
  const account = owner;
  const queueKey = `arowgo.economy.${account}.daily-completion.${state.attemptId}`;
  localStorage.setItem(queueKey, JSON.stringify({ date, state }));
  const dailyClient = new EconomyClient(account, localStorage, (input) =>
    economyRequest(account, input),
  );
  const result = await dailyClient.run(
    `daily-complete-${state.attemptId}`,
    { action: "daily-complete", date, moves: state.moveLog },
    true,
  );
  if (owner !== account) throw Error("account-changed");
  await refreshEconomy();
  localStorage.removeItem(queueKey);
  return result as {
    receipt: {
      date: string;
      coins: number;
      gems: number;
      streak: number;
      isFirstClear: boolean;
    };
    progress: import("../storage/daily-progress").DailyProgress;
  };
}
export async function recoverAccountDailies() {
  if (!owner) return;
  const prefix = `arowgo.economy.${owner}.daily-completion.`;
  const savedPrefix = `arowgo.economy.${owner}.save.arowgo.daily.account.`;
  for (const key of Object.keys(localStorage).filter(
    (k) => k.startsWith(savedPrefix) && k.endsWith(".v1"),
  )) {
    const date = key.slice(savedPrefix.length, -3);
    const state = JSON.parse(localStorage.getItem(key)!);
    if (state.status !== "complete" || state.mode !== "story") continue;
    const record = localStorage.getItem(
      `arowgo.economy.${owner}.operation.daily-complete-${state.attemptId}`,
    );
    if (!record || !JSON.parse(record).result)
      localStorage.setItem(
        prefix + state.attemptId,
        JSON.stringify({ date, state }),
      );
  }

  for (const key of Object.keys(localStorage).filter((k) =>
    k.startsWith(prefix),
  )) {
    const pending = JSON.parse(localStorage.getItem(key)!);
    await completeAccountDaily(pending.date, pending.state);
  }
}
