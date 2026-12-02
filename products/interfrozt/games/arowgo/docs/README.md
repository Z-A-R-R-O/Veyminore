# AROWGO documentation

Reconciled 27 November 2026. Start with the current summaries; dated rollout notes preserve history rather than override them.

## Current entry points

- [Account launch audit](ACCOUNT-LAUNCH-AUDIT-2026-12-02.md): production NO-GO, 14 blocker groups, isolated reproductions and ordered fixes (2 December 2026).

- [Product and launch master plan](../MASTERPLAN.md): intended experience, phased execution, acceptance gates and unresolved product decisions (2 December 2026).

- [Game state](CURRENT-GAME-STATE.md): 220 levels, behavior, accounts and limitations.
- [Production deployment](DEPLOYMENT-PRODUCTION.md): Vercel CDN live release and service boundaries.
- [Production infrastructure](PRODUCTION-ACCOUNT-INFRASTRUCTURE.md): durable sessions, rate limiting, ledger backups and recovery runbooks.
- [Cloud-save recovery](CLOUD-SAVE-RECOVERY.md): envelope size limits, failed uploads, conflicts and recovery.
- [Account continuity & conflicts](ACCOUNT-CONTINUITY-AND-CONFLICTS.md): cross-device appearance sync, clean in-progress restarts, and deterministic conflict policy.
- [Account & currency flows](ACCOUNT-CURRENCY-FLOWS.md): balance ownership across local, cloud and server wallet.
- [Release checklist](RELEASE-CHECKLIST.md): physical devices, performance, accessibility and production gates.
- [Test coverage map](TEST-COVERAGE-MAP.md): automated, mocked, live provider and physical device tiers.
- [Build guide](build-guide.md): local game/account workflows and checks.
- [Latest audit](AUDIT-2026-11-27.md): verification scope and documentation reconciliation.
- [Open gaps](GAME-EXPERIENCE-GAPS.md), [backlog](execution-backlog.md), [masterplan](../MASTERPLAN.md).
- [Account services](ACCOUNT-SERVICES.md), [setup](ACCOUNT-SETUP.md), [wallet](SERVER-ECONOMY.md).

## Gameplay and content

[Daily Challenge](DAILY-CHALLENGE.md): pinned dates, atomic local rewards, legacy history preservation and recovery.

[Mechanics handbook](MECHANICS-HANDBOOK.md) · [Generator specification](GENERATOR-SPECIFICATION.md) · [Level register](LEVEL-DIFFICULTY-REGISTER.md) · [Asset catalog](ASSET-CATALOG.md).

[Snake movement](SNAKE-MOVEMENT.md) · [Hold inspection](HOLD-PREVIEW.md) · [Generator](PUZZLE-GENERATOR.md) · [Dense campaign](DENSE-CAMPAIGN.md) · [Keys/locks](KEYS-AND-LOCKS.md) · [Cove](VERDANT-COVE.md) · [Frostfall](FROSTFALL-PEAKS.md) · [Timing](FROSTFALL-TIMING.md) · [Dunes](AMBER-DUNES.md) · [Sanctum](AMBER-SANCTUM.md).

[Profiles/assets](PROFILE-AVATARS.md) · [Badges](BADGES.md) · [Move feedback](MOVE-FEEDBACK.md) · [Gems/boosters](GEMS-AND-BOOSTERS.md) · [Development tools](DEVELOPMENT-MODE.md).

## Plans and preserved history

[Chest/skin proposal](CHEST-AND-SKIN-LAUNCH-PLAN.md) remains a plan; current collection is 15 skins/three crates. Frostfall's original proposal and early account contracts are superseded by implementations. Historical audits keep their original dates and findings. Original [references](../references/README.md) are unchanged.

[Complete document status index](DOC-STATUS-INDEX.md) classifies every Markdown document under this directory. [Maintenance](maintenance.md) explains update ownership; [changelog](CHANGELOG.md) records changes.

## Active development

[Clockwork 101–140 and numeric DEV difficulty](CHAPTER-SIX-PLAN.md): forty-level worlds after 100, three-beat gates, opening windows, and frozen baseline scoring.

[Astral Observatory 141–180](ASTRAL-OBSERVATORY.md): forty additional dense timing puzzles and new world artwork.

[Astral difficulty hardening](ASTRAL-HARDENING.md): current content-14 curve, historical save compatibility and measured comparisons.

[Eclipse Foundry 181–220](ECLIPSE-FOUNDRY.md): linked switches, new artwork and a measured gradual ramp. [Foundry audit](ECLIPSE-FOUNDRY-AUDIT.md).
