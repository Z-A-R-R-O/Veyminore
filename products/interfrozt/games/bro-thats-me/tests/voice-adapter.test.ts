import { afterEach, expect, test, vi } from "vitest";
import { LiveKitVoice } from "../src/voice/livekit";

const sdk = vi.hoisted(() => {
  type Listener = (...args: unknown[]) => void;
  const publish = vi.fn();
  const unpublish = vi.fn();
  const stop = vi.fn();
  const capture = vi.fn(async () => ({
    stop,
    mediaStreamTrack: new EventTarget(),
  }));
  const rooms: MockRoom[] = [];
  class MockRoom {
    listeners = new Map<string, Listener>();
    localParticipant = {
      identity: "local",
      sid: "PA_local",
      publishTrack: publish,
      unpublishTrack: unpublish,
    };
    remoteParticipants = new Map();
    canPlaybackAudio = true;
    constructor() {
      rooms.push(this);
    }
    on(event: string, handler: Listener) {
      this.listeners.set(event, handler);
      return this;
    }
    once = this.on;
    async connect() {
      this.listeners.get("SignalConnected")?.();
    }
    disconnect = vi.fn();
  }
  return { MockRoom, rooms, capture, publish, unpublish, stop };
});

vi.mock("livekit-client", () => ({
  Room: sdk.MockRoom,
  RoomEvent: {
    TrackSubscribed: "TrackSubscribed",
    TrackUnsubscribed: "TrackUnsubscribed",
    ActiveSpeakersChanged: "ActiveSpeakersChanged",
    ParticipantConnected: "ParticipantConnected",
    ParticipantDisconnected: "ParticipantDisconnected",
    AudioPlaybackStatusChanged: "AudioPlaybackStatusChanged",
    Reconnecting: "Reconnecting",
    Disconnected: "Disconnected",
    SignalConnected: "SignalConnected",
  },
  Track: { Kind: { Audio: "audio" }, Source: { Microphone: "microphone" } },
  createLocalAudioTrack: sdk.capture,
}));

const access = { url: "ws://127.0.0.1:7880", token: "test-only" };
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  sdk.rooms.length = 0;
});

test("adapter starts off, stops and unpublishes on mute, and releases on leave", async () => {
  const voice = new LiveKitVoice(vi.fn(), vi.fn());
  expect(voice.speakingState().mic).toBe(false);
  expect(sdk.capture).not.toHaveBeenCalled();
  await voice.prepareMicrophone();
  expect(sdk.capture).toHaveBeenCalledTimes(1);
  expect(sdk.publish).not.toHaveBeenCalled();
  await voice.join(access, async () => true);
  await voice.muteLocal(false);
  expect(sdk.publish).toHaveBeenCalledTimes(1);
  expect(voice.speakingState().mic).toBe(true);
  await voice.muteLocal(true);
  expect(sdk.stop).toHaveBeenCalledTimes(1);
  expect(sdk.unpublish).toHaveBeenCalledTimes(1);
  expect(voice.speakingState().mic).toBe(false);
  await voice.muteLocal(false);
  await voice.leave();
  expect(sdk.stop).toHaveBeenCalledTimes(2);
  expect(sdk.rooms[0].disconnect).toHaveBeenCalledTimes(1);
});

test("adapter mute and volume change only its own attached playback", async () => {
  vi.stubGlobal("document", { body: { appendChild: vi.fn() } });
  const a = new LiveKitVoice(vi.fn(), vi.fn());
  const b = new LiveKitVoice(vi.fn(), vi.fn());
  const nodes = sdk.rooms.map((room) => {
    const node = { muted: false, volume: 1, remove: vi.fn() };
    const track = { kind: "audio", attach: () => node, detach: vi.fn() };
    room.listeners.get("TrackSubscribed")?.(
      track,
      { source: "microphone" },
      { identity: "remote" },
    );
    return node;
  });
  a.muteRemote("remote", true);
  expect(nodes.map(({ muted }) => muted)).toEqual([true, false]);
  a.muteRemote("remote", false);
  a.setPlayback(true, 0.4);
  expect(nodes.map(({ muted, volume }) => [muted, volume])).toEqual([
    [true, 0.4],
    [false, 1],
  ]);
  await Promise.all([a.leave(), b.leave()]);
  expect(nodes.every(({ remove }) => remove.mock.calls.length === 1)).toBe(
    true,
  );
});
