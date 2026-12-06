export type VoiceAccess =
  | { url: string; token: string }
  | { unavailable: true };
