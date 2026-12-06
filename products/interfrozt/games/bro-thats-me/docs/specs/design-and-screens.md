# Visual design, screens, controls and audio

Revision 0.2 · 2026-12-05. User-selected direction is recorded in [design decisions](../DESIGN-BASELINE.md); numerical defaults and unconfirmed details are prototype hypotheses, not verified behavior.

Original smooth 2D cartoon; rounded-square bodies with tiny legs, expressive eyes and hands, thick readable outlines, simple pastel backgrounds and geometric block terrain. No pixel art/3D, no copied PICO PARK or Among Us assets, maps or character silhouettes. Use four distinctive colors plus shapes/name labels for accessibility. Squash/stretch, eyes follow nearby action, exhausted face, dizzy stun and comic fall. Clear collision silhouette; cosmetics never change hitbox. No gore or flashing strobe.

| Screen | Required behavior |
|---|---|
| Home | PLAY / CUSTOMIZE / PROFILE & STATS / SETTINGS; latter progression screens post-prototype |
| Create/join | Private code/link, generated guest name, error states |
| Playable lobby | Move/jump/punch practice, mic consent, host mode/difficulty, ready |
| Goal reveal | Objective one-line instruction, duration, controls tip |
| Match | Entire fixed-screen map, objective/timer, alive status, next-power countdown; own power + expiry, energy; contextual disaster/challenge warning; mic/mute |
| Ghost | Same view, ghost cue, limited USE action; no secret living slots |
| Results | Win/loss/draw/abort, actual awards and short event recap, ready/leave |
| Bro Break | Clearly labeled ad opportunity after match, no forced next match; skip if no ad; prototype no ad |
| Profile | XP level, wins/losses, mode stats, playtime, cosmetics; no Brodex |

HUD: left/right arrows bottom left, up and USE bottom right, thumb-friendly safe-area placement. USE icon/text changes to own current power; others cannot see it until effect. No player HP bar: one heart/ghost icon. Energy near USE; top next-power and objective timer prominent; auto-use warning distinct from global disaster warning. Avoid obstructing playfield; do not expose secret power names via shared UI or debugging. Lights Out: playfield black except eyes; essential HUD/pings stay readable; optional accessibility alternative agreed before match. Support readable color contrast, reduced motion, scalable text, no-mic synchronized challenge cue. Touch buttons must support simultaneous move+jump+USE, cancel correctly on interruption.

Audio: short exaggerated slap, fall whistle, dizzy cue, energy exhaustion, power reveal, countdown, revive fanfare. Voice remains intelligible; separate sliders for SFX/music/voice and mute. No fake health claims in break copy. Optional practice tips in lobby (onboarding not finalized). Test objective comprehension without lengthy tutorial, landscape safe areas, low-end frame pacing, accessibility and real phone audio interruption.
