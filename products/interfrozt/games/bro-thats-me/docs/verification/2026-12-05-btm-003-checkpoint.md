# BTM-003 checkpoint — 2026-12-05

**Incomplete.** Work paused for a source-control checkpoint. The accepted milestone records through BTM-025 remain the baseline for verified local play.

This checkpoint preserves the pinned Colyseus dependencies, authoritative room prototype, intent buffer, explicit public and owner-only messages, reconnect experiment, Phaser network view, prediction and interpolation code, and multiplayer test harness.

A desktop Playwright run connected Gold and Green from independent Chromium contexts, moved both avatars over the real WebSocket path and reconnected Gold. The broader integration suite is still failing. The latest targeted run did not complete four-client assignment, stack/carry, or the disconnect-to-gap-death test successfully. Wire confidentiality, 30 Hz cadence under all test conditions, full reconnect behavior, network adversity acceptance, physical devices and the release checklist remain open for this milestone.
