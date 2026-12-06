import {
  AccessToken,
  RoomServiceClient,
  TrackSource,
} from "livekit-server-sdk";
import type { VoiceAccess } from "../src/voice/protocol";

export type VoiceIdentity = {
  room: string;
  identity: string;
  name: string;
};
export type VoiceService = {
  issue(member: VoiceIdentity): Promise<VoiceAccess>;
  activate(member: VoiceIdentity, sid: string): Promise<void>;
  remove(member: VoiceIdentity): Promise<unknown>;
};

export function configuredVoice(
  env: NodeJS.ProcessEnv,
): VoiceService | undefined {
  const {
    BTM_LIVEKIT_URL: url,
    BTM_LIVEKIT_KEY: key,
    BTM_LIVEKIT_SECRET: secret,
  } = env;
  if (!url && !key && !secret) return;
  if (!url || !key || !secret)
    throw new Error("Incomplete voice configuration");
  const endpoint = new URL(url);
  if (
    endpoint.protocol !== "wss:" &&
    !(
      endpoint.protocol === "ws:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname)
    )
  )
    throw new Error("Voice requires a secure WebSocket endpoint");
  if (
    endpoint.username ||
    endpoint.password ||
    endpoint.search ||
    endpoint.hash
  )
    throw new Error("Voice endpoint must be a plain service URL");
  const hosted = endpoint.protocol === "wss:";
  if (hosted && !endpoint.hostname.endsWith(".livekit.cloud"))
    throw new Error("Remote prototype voice requires LiveKit Cloud revocation");
  endpoint.protocol = hosted ? "https:" : "http:";
  const rooms = new RoomServiceClient(endpoint.href, key, secret, {
    requestTimeout: 3,
  });
  return {
    async issue(member) {
      const token = new AccessToken(key, secret, {
        identity: member.identity,
        name: member.name,
        ttl: 30,
      });
      token.addGrant({
        room: member.room,
        roomJoin: true,
        canSubscribe: false,
        canPublish: false,
        canPublishSources: [TrackSource.MICROPHONE],
        canPublishData: false,
      });
      return { url, token: await token.toJwt() };
    },
    async activate({ room, identity }, sid) {
      const participant = await rooms.getParticipant(room, identity);
      if (participant.sid !== sid)
        throw new Error("Voice participant mismatch");
      await rooms.updateParticipant(room, identity, {
        permission: {
          canSubscribe: true,
          canPublish: true,
          canPublishSources: [TrackSource.MICROPHONE],
          canPublishData: false,
        },
      });
    },
    remove: ({ room, identity }) =>
      rooms.removeParticipant(
        room,
        identity,
        hosted
          ? {
              revokeTokenTs: BigInt(Math.ceil(Date.now() / 1000) + 1),
            }
          : undefined,
      ),
  };
}
