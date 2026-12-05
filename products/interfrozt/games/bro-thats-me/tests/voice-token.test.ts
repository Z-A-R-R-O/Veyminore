import { TokenVerifier } from "livekit-server-sdk";
import { expect, test, vi } from "vitest";
import { configuredVoice } from "../server/voice";

test("initial credential is short lived and limited to a single inert audio participant", async () => {
  const key = "test-key";
  const secret = "test-only-key-xxxxxxxxxxxxxxxxxxxxxxxx";
  const voice = configuredVoice({
    BTM_LIVEKIT_URL: "wss://project.livekit.cloud",
    BTM_LIVEKIT_KEY: key,
    BTM_LIVEKIT_SECRET: secret,
  })!;
  const access = await voice.issue({
    room: "btm-room-a",
    identity: "bro-0-test",
    name: "Gold",
  });
  expect(access).toHaveProperty("token");
  if ("unavailable" in access) throw new Error("Expected test token");
  const verifier = new TokenVerifier(key, secret);
  const valid = await verifier.verify(access.token);
  expect(valid.sub).toBe("bro-0-test");
  expect(valid.video).toMatchObject({
    room: "btm-room-a",
    roomJoin: true,
    canPublish: false,
    canSubscribe: false,
    canPublishData: false,
    canPublishSources: ["microphone"],
  });
  const payload = JSON.parse(
    Buffer.from(access.token.split(".")[1], "base64url").toString(),
  );
  expect(payload.exp - Date.now() / 1000).toBeGreaterThan(27);
  expect(payload.exp - Date.now() / 1000).toBeLessThanOrEqual(30);
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date((payload.exp + 1) * 1000));
    await expect(verifier.verify(access.token, 0)).rejects.toMatchObject({
      code: "ERR_JWT_EXPIRED",
    });
  } finally {
    vi.useRealTimers();
  }
  await expect(
    new TokenVerifier(key, "alternate-test-key-xxxxxxxxxxxxxxxxxxx").verify(
      access.token,
    ),
  ).rejects.toThrow();
});

test("voice config is optional and rejects credentialed or insecure endpoints", () => {
  expect(configuredVoice({})).toBeUndefined();
  expect(() =>
    configuredVoice({ BTM_LIVEKIT_URL: "wss://project.livekit.cloud" }),
  ).toThrow("Incomplete");
  const config = { BTM_LIVEKIT_KEY: "key", BTM_LIVEKIT_SECRET: "test-secret" };
  expect(() =>
    configuredVoice({
      ...config,
      BTM_LIVEKIT_URL: "ws://project.livekit.cloud",
    }),
  ).toThrow("secure");
  expect(() =>
    configuredVoice({
      ...config,
      BTM_LIVEKIT_URL: "wss://user:pass@project.livekit.cloud",
    }),
  ).toThrow("plain");
});
