import {
  Room,
  RoomEvent,
  Track,
  createLocalAudioTrack,
  type LocalAudioTrack,
  type RemoteTrack,
} from "livekit-client";
import type { VoiceAccess } from "./protocol";

type Speaker = {
  id: string;
  name: string;
  speaking: boolean;
  muted: boolean;
  local: boolean;
};
export type VoiceState = {
  mic: boolean;
  speakers: Speaker[];
  autoplay: boolean;
};

export class LiveKitVoice {
  private readonly room = new Room();
  private local?: LocalAudioTrack;
  private readonly audio = new Map<
    RemoteTrack,
    { id: string; node: HTMLMediaElement }
  >();
  private readonly muted = new Set<string>();
  private volume = 1;
  private masterMuted = false;
  private closed = false;
  private joined = false;
  private micRevision = 0;
  private publishing = false;

  constructor(
    private readonly changed: (state: VoiceState) => void,
    private readonly onError: (message: string) => void,
  ) {
    this.room
      .on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
        if (
          this.closed ||
          track.kind !== Track.Kind.Audio ||
          publication.source !== Track.Source.Microphone
        )
          return;
        const node = track.attach();
        node.hidden = true;
        this.audio.set(track, { id: participant.identity, node });
        this.applyAudio();
        document.body.appendChild(node);
      })
      .on(RoomEvent.TrackUnsubscribed, (track) => this.detach(track))
      .on(RoomEvent.ActiveSpeakersChanged, () => this.emit())
      .on(RoomEvent.ParticipantConnected, () => this.emit())
      .on(RoomEvent.ParticipantDisconnected, () => this.emit())
      .on(RoomEvent.AudioPlaybackStatusChanged, () => this.emit())
      .on(RoomEvent.Reconnecting, () => {
        if (this.joined && !this.closed)
          this.onError("Voice connection interrupted. Enable voice to retry.");
      })
      .on(RoomEvent.Disconnected, () => {
        if (this.joined && !this.closed)
          this.onError("Voice disconnected. Enable voice to retry.");
      });
  }

  async join(
    access: Exclude<VoiceAccess, { unavailable: true }>,
    authorize: (sid: string) => Promise<boolean>,
  ) {
    // The initial grant has no media permissions, so authorize at signaling
    // time, before the SDK waits for the peer connection.
    const authorized = new Promise<boolean>((resolve, reject) => {
      this.room.once(RoomEvent.SignalConnected, () => {
        if (this.closed) resolve(false);
        else authorize(this.room.localParticipant.sid).then(resolve, reject);
      });
    }).then((active) => {
      if (!active) throw new Error("Voice room authorization failed");
    });
    await Promise.all([
      this.room.connect(access.url, access.token, {
        websocketTimeout: 5000,
        peerConnectionTimeout: 8000,
        maxRetries: 0,
      }),
      authorized,
    ]);
    if (!this.closed) {
      this.joined = true;
      this.emit();
    }
  }

  async leave() {
    this.closed = true;
    this.micRevision++;
    this.publishing = false;
    this.local?.stop();
    this.local = undefined;
    for (const track of this.audio.keys()) this.detach(track);
    await this.room.disconnect();
  }

  async muteLocal(muted: boolean) {
    const revision = ++this.micRevision;
    if (muted) {
      const track = this.local;
      this.local = undefined;
      this.publishing = false;
      track?.stop();
      this.emit();
      if (track) await this.room.localParticipant.unpublishTrack(track);
      return;
    }
    if (this.closed || !this.joined || this.publishing) return;
    await this.prepareMicrophone();
    const track = this.local;
    if (this.closed || revision !== this.micRevision || !track) return;
    try {
      await this.room.localParticipant.publishTrack(track, {
        source: Track.Source.Microphone,
      });
    } catch (error) {
      track.stop();
      if (this.local === track) this.local = undefined;
      throw error;
    }
    if (this.closed || revision !== this.micRevision)
      await this.room.localParticipant.unpublishTrack(track);
    else this.publishing = true;
    this.emit();
  }

  async prepareMicrophone() {
    const revision = this.micRevision;
    if (this.closed || this.local) return;
    const track = await createLocalAudioTrack({
      echoCancellation: true,
      noiseSuppression: true,
    });
    if (this.closed || revision !== this.micRevision) {
      track.stop();
      return;
    }
    this.local = track;
    track.mediaStreamTrack.addEventListener(
      "ended",
      () => {
        if (this.local === track)
          this.onError("Microphone access ended. Enable voice to retry.");
      },
      { once: true },
    );
  }

  muteRemote(id: string, muted: boolean) {
    if (muted) this.muted.add(id);
    else this.muted.delete(id);
    this.applyAudio();
    this.emit();
  }

  setPlayback(muted: boolean, volume: number) {
    this.masterMuted = muted;
    this.volume = volume;
    this.applyAudio();
  }

  async resumePlayback() {
    await this.room.startAudio();
    this.emit();
  }

  speakingState(): VoiceState {
    const speakers = [
      this.room.localParticipant,
      ...this.room.remoteParticipants.values(),
    ];
    return {
      mic: this.publishing,
      autoplay: !this.room.canPlaybackAudio,
      speakers: speakers.map((participant) => ({
        id: participant.identity,
        name: participant.name ?? "Player",
        local: participant === this.room.localParticipant,
        speaking: participant.isSpeaking,
        muted: this.muted.has(participant.identity),
      })),
    };
  }

  private emit() {
    if (!this.closed) this.changed(this.speakingState());
  }

  private applyAudio() {
    for (const { id, node } of this.audio.values()) {
      node.muted = this.masterMuted || this.muted.has(id);
      node.volume = this.volume;
    }
  }

  private detach(track: RemoteTrack) {
    const entry = this.audio.get(track);
    if (!entry) return;
    track.detach(entry.node);
    entry.node.remove();
    this.audio.delete(track);
  }
}

export function microphoneError(error: unknown) {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError")
    return "Microphone permission denied. You can keep playing or retry in Settings.";
  if (name === "NotFoundError" || name === "NotReadableError")
    return "Microphone unavailable. Check your device and retry.";
  return "Voice unavailable. Gameplay is still connected.";
}
