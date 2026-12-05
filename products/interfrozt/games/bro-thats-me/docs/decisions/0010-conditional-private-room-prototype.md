# ADR 0010 — Conditional private room prototype

Status: Proposed for BTM-006 on the feature branch · 2026-12-05.

The prototype plan permits an ADR-backed exception to sequencing. Repository standards require approval for exceptions to those standards. This slice keeps those standards and follows the user's authorization for conditional work on BTM-006. CODEOWNERS and the pull request template specify ownership and review for merge. No separate feature-branch approval procedure was found. Merge and release require their own authorization.

Room discovery, membership, role authorization, readiness, and reconnect state can be exercised with real sockets and independent browsers with voice disabled. Reuse the verified fixed-step owner projections and input protocol. Keep voice optional and derive its scope from actual membership. Continue only within this room and lobby slice and test adversarial lifecycle transitions at the existing trust boundaries.

Native TCP packet loss, Android permission and microphone capture, two- and four-phone speech, LiveKit Cloud revocation, physical gameplay performance and human squad playtests remain open. Automated tests reduce implementation risk while hardware and hosted-provider behavior remain unknown. Keep verification tiers separate and use loopback or a restricted development audience. Stop on unresolved credential or voice scope leaks, forced starts, duplicate authority, or material reconnect or gameplay regressions. Stop before any later milestone requires an open gate. Production release and final integrated prototype acceptance remain outside this exception.

[Prototype plan](../PROTOTYPE-PLAN.md) · [BTM-003](../verification/2026-12-05-btm-003.md) · [BTM-004](../verification/2026-12-05-btm-004.md)
