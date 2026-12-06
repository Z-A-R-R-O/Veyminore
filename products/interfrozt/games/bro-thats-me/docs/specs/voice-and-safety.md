# Voice, privacy and safety

Status: Proposed · LiveKit managed/self-hosted or another WebRTC adapter candidate, not selected. Private 2–4-player voice is a core experience, not required to grant permissions to play. Voice proof on physical Android is an early gate.

## UX and lifecycle
Mic defaults off until explicit opt-in and OS permission. Join voice room only after membership and consent flow; show mic and speaking indicator, individual mute, master mute/volume and leave. Voice remains across gameplay/lobby/results while same squad room exists. On leave/revocation stop tracks, disconnect provider, invalidate token; app background mute or disconnect according to tested lifecycle and platform policy. Permission denial, interruption, Bluetooth changes and network loss must not break gameplay. Offer textless preset pings (wait, jump, help), synchronized visible jump cue or simple visible indicators for no-mic players. No public voice or cross-room audio.

## Implementation
Separate provider adapter (join, leave, muteLocal, muteRemote, speakingState, onError). Backend issues short-lived scoped identity/room token only for current game membership; no provider secret in client. WebRTC HTTPS and native webview permission handling must be verified. Test echo cancellation, speaker/headset, simultaneous speech, mic interruption and background/resume. Voice failure degrades gracefully; never block match start solely on denied mic.

## Privacy and safety
No voice recording, transcription or speech analytics by default. Do not store audio in game logs; do not send voice to game server. Show users that other participants hear their audio; recordings for research/creator clips require separate consent from everyone involved. Private room access, kick in lobby, individual mute and leave available. Before public distribution review age audience, applicable privacy/child safety rules, voice provider data retention/regions, reporting and moderation requirements, data deletion, privacy disclosure and platform policy. Do not launch public chat or market to children without appropriate review. Proposed reporting for beta: privacy-preserving report form with room/event metadata only, no covert audio capture.

Acceptance: denied permission still plays; no audio before opt-in; mute actually stops transmit; remote mute local only; expired/mismatched room token rejected; leave kills tracks; four phones audible with bounded latency and no serious echo; no mic leakage across rooms. Actual provider/device testing required.
