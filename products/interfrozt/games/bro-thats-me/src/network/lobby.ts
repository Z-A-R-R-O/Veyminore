import { difficulties } from "../domain/difficulty";
export { difficulties };
export const roomProtocol = "3";
export const codeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const codePattern = new RegExp(`^[${codeAlphabet}]{6}$`);
export const colors = ["Gold", "Green", "Pink", "Blue"] as const;
export const modes = ["cooperative", "sparring"] as const;

export type Lobby = {
  code: string;
  phase: "LOBBY" | "READY_COUNTDOWN" | "LOADING" | "PLAYING";
  host: number | null;
  mode: (typeof modes)[number];
  difficulty: (typeof difficulties)[number];
  remaining: number | null;
  roster: { id: number; color: number; connected: boolean; ready: boolean }[];
};

export type LobbyAction =
  | { type: "ready"; value: boolean }
  | { type: "color"; value: number }
  | { type: "mode"; value: Lobby["mode"] }
  | { type: "difficulty"; value: Lobby["difficulty"] };

export function validLobbyAction(value: unknown): value is LobbyAction {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const action = value as LobbyAction;
  if (Object.keys(value).length !== 2 || !Object.hasOwn(value, "value"))
    return false;
  switch (action.type) {
    case "ready":
      return typeof action.value === "boolean";
    case "color":
      return (
        Number.isInteger(action.value) &&
        action.value >= 0 &&
        action.value < colors.length
      );
    case "mode":
      return modes.includes(action.value);
    case "difficulty":
      return difficulties.includes(action.value);
    default:
      return false;
  }
}
