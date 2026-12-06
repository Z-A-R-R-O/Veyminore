# ADR 0004 — Private opt-in voice

Status: Provisional · 2026-12-05 · Owner/reviewer unassigned.

## Problem
Voice creates social fun but permissions, safety and data risks are substantial.

## Proposed decision and consequences
Separate scoped voice service, opt-in mic, mute, no default recording, no-mic fallback. LiveKit remains candidate. No public voice.

## Verification and reconsideration
BTM-004/013: actual Android audio, tokens, mute/leave, lifecycle and privacy review.

No test or approval is claimed. See [register](README.md).

## BTM-004 checkpoint — 2026-12-05

Pinned LiveKit client 2.26.2 and server SDK 2.20.1 for this sandbox. The adapter loads only when voice is enabled. The game server derives the LiveKit room and identity from its existing Colyseus membership. It sends a 30-second credential with media initially disabled and checks the provider participant SID before enabling microphone publication and subscription. The provider handles media directly. Voice closes on game disconnect, leaving the voice panel, backgrounding and track revocation. A fresh membership-backed request is required to rejoin from the client.

Use loopback self-hosting for development. Remote voice uses a standard LiveKit Cloud WSS endpoint and explicit revocation cutoffs. Provider refresh tokens can outlive the issued credential, and self-hosted LiveKit does not revoke issued JWTs on removal. Remote self-hosting is disabled for this spike. The Cloud path still needs validation with provisioned credentials. Cloud reduces TURN and revocation operations. Self-hosting would own TLS, UDP/TURN reachability, media bandwidth, monitoring, upgrades and a verified revocation design. Region, latency, retention controls and actual operating cost remain unmeasured. [Provider token behavior](https://docs.livekit.io/frontends/reference/tokens-grants/)

Capacitor 8.6.0 supplies the Android audio permission bridge. The reproducible debug setup uses a trusted HTTPS game origin and WSS provider without cleartext or certificate exceptions. Physical permission, audio routing, lifecycle and quality remain gated. [Verification](../verification/2026-12-05-btm-004.md)
