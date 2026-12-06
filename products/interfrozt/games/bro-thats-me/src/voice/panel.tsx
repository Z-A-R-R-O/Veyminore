import { useCallback, useEffect, useRef, useState } from "react";
import type { NetworkSandbox } from "../network/client";
import type { LiveKitVoice, VoiceState } from "./livekit";

const mutedState: VoiceState = { mic: false, speakers: [], autoplay: false };

export function VoicePanel({ network }: { network: NetworkSandbox }) {
  const voice = useRef<LiveKitVoice | null>(null);
  const revision = useRef(0);
  const [state, setState] = useState(mutedState);
  const [phase, setPhase] = useState<"off" | "joining" | "joined">("off");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [master, setMaster] = useState(false);
  const [volume, setVolume] = useState(1);

  const leave = useCallback(() => {
    revision.current++;
    const adapter = voice.current;
    voice.current = null;
    if (adapter) void adapter.leave().catch(() => {});
    network.releaseVoice();
  }, [network]);

  const reset = useCallback(
    (message = "") => {
      leave();
      setState(mutedState);
      setPhase("off");
      setBusy(false);
      setError(message);
    },
    [leave],
  );

  useEffect(() => {
    const background = () => {
      if (document.hidden) reset();
    };
    const pageHide = () => reset();
    document.addEventListener("visibilitychange", background);
    window.addEventListener("pagehide", pageHide);
    return () => {
      document.removeEventListener("visibilitychange", background);
      window.removeEventListener("pagehide", pageHide);
      leave();
    };
  }, [leave, reset]);

  async function enable() {
    const current = ++revision.current;
    setError("");
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setError(
        "A secure connection and microphone access are required for voice.",
      );
      return;
    }
    setPhase("joining");
    try {
      const { LiveKitVoice, microphoneError } = await import("./livekit");
      if (current !== revision.current) return;
      const access = await network.requestVoice();
      if (current !== revision.current) return;
      if ("unavailable" in access) {
        reset("Voice unavailable. Gameplay is still connected.");
        return;
      }
      const adapter = new LiveKitVoice(setState, reset);
      voice.current = adapter;
      adapter.setPlayback(master, volume);
      try {
        await adapter.prepareMicrophone();
        if (current !== revision.current) return;
        await adapter.join(access, (sid) =>
          current === revision.current
            ? network.activateVoice(sid)
            : Promise.resolve(false),
        );
        if (current !== revision.current) return;
        await adapter.muteLocal(false);
        if (current === revision.current) setPhase("joined");
      } catch (failure) {
        if (current === revision.current) reset(microphoneError(failure));
      }
    } catch {
      if (current === revision.current)
        reset("Voice unavailable. Gameplay is still connected.");
    }
  }

  async function toggleMicrophone() {
    const adapter = voice.current;
    if (!adapter) return;
    setBusy(true);
    setError("");
    try {
      await adapter.muteLocal(state.mic);
    } catch (failure) {
      const { microphoneError } = await import("./livekit");
      if (voice.current === adapter) setError(microphoneError(failure));
    } finally {
      if (voice.current === adapter) setBusy(false);
    }
  }

  return (
    <details className="voice-panel">
      <summary>Squad voice · Mic {state.mic ? "on" : "off"}</summary>
      {phase === "off" && (
        <>
          <p>Your squad can hear you once the mic is on.</p>
          <button type="button" onClick={() => void enable()}>
            Enable microphone
          </button>
        </>
      )}
      {phase === "joining" && <p role="status">Connecting voice…</p>}
      {phase !== "off" && (
        <button type="button" onClick={() => reset()}>
          Leave voice
        </button>
      )}
      {phase === "joined" && (
        <>
          <button
            type="button"
            disabled={busy}
            onClick={() => void toggleMicrophone()}
          >
            {state.mic ? "Mute microphone" : "Unmute microphone"}
          </button>
          {state.autoplay && (
            <button
              type="button"
              onClick={() =>
                void voice.current
                  ?.resumePlayback()
                  .catch(() => setError("Audio playback is blocked."))
              }
            >
              Enable playback
            </button>
          )}
          <label>
            <input
              type="checkbox"
              checked={master}
              onChange={(event) => {
                setMaster(event.target.checked);
                voice.current?.setPlayback(event.target.checked, volume);
              }}
            />
            Mute all playback
          </label>
          <label>
            Volume
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={volume}
              onChange={(event) => {
                const next = Number(event.target.value);
                setVolume(next);
                voice.current?.setPlayback(master, next);
              }}
            />
          </label>
          <ul>
            {state.speakers.map((speaker) => (
              <li key={speaker.id}>
                {speaker.name}
                {speaker.speaking ? " · Speaking" : ""}
                {!speaker.local && (
                  <button
                    type="button"
                    onClick={() =>
                      voice.current?.muteRemote(speaker.id, !speaker.muted)
                    }
                  >
                    {speaker.muted ? "Unmute" : "Mute"} {speaker.name}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {error && <p role="status">{error}</p>}
    </details>
  );
}
