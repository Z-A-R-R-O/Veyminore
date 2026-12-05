# Security and deployment

Status: Proposed; no hosting provisioned. Static Vite client may use existing CDN approach; authoritative long-lived WebSocket room server needs suitable persistent process hosting. Do not deploy it as a short-lived HTTP serverless function. Voice uses separate provider/transport. Start single region near testers; select host by measured RTT, supported WebSockets, budget and operational constraints. No production credentials or service IDs in repo.

## Threats and controls
Room-code enumeration → unpredictable code + rate limits + expiry; forged action → schema/phase/membership checks + server authority; private slots use per-recipient projections and nonce dedupe; replay → sequence windows and idempotency; denial of service → message size, room/entity limits, connection caps, timeouts; token leakage → TLS, short expiry, log redaction, rotate/revoke; XSS → escape names, CSP, no raw user HTML; griefing → friendly hit caps, secret power projection, private invite, mute/kick/leave, session reporting. Validate origins for browser access; mobile native origins need explicit review. No generic wildcard production CORS with credentials.

## Operations
Separate dev/staging/prod settings; example env names only (PORT, ALLOWED_ORIGINS, ROOM_TOKEN_SECRET, VOICE_URL, VOICE_API_KEY, VOICE_API_SECRET). Secrets server-side, generated independently per environment. Health/readiness checks, structured redacted logs, active rooms, p95 tick duration, CPU/memory, connection counts and failures. Graceful drain stops new rooms and lets active sessions finish within bound; announce maintenance. Roll back to prior compatible client/server build; reject incompatible versions clearly. P1 active matches abort on process crash; no persistence promise.

Load test staged concurrent rooms with actual measured CPU, bandwidth and tick lag. Estimate cost = server monthly + egress + voice participant minutes + monitoring. Use provider quotes dated at decision; no price assumed. Document incident owner, rotation, support and rollback before external beta. License scan and dependency audit before release; no automatic unsupported upgrade.
