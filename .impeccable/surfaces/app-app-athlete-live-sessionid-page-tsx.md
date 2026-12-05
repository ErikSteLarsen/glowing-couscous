---
version: 1
slug: "app-app-athlete-live-sessionid-page-tsx"
primary_target: "app/(app)/athlete/live/[sessionId]/page.tsx"
related_targets: ["app/(app)/athlete/live/[sessionId]/LiveSessionClient.tsx","app/(app)/athlete/session/[sessionId]/page.tsx","components/SessionPlanCanvas.tsx","lib/athlete-execution.ts"]
---

SCOPE: The authenticated athlete live execution route. Mode: Operate. The athlete needs to start and follow a scheduled workout accurately, primarily by reading the current block countdown, while controlling the whole session.

AUDIENCE AND TASK: An athlete uses the screen during training from a phone or desktop. Start, pause/resume, go back, finish a block early, skip a block, restart, and explicitly save completion. Block progress stays local; only completion is persisted. The final countdown offers a finish action and never completes the session without consent.

THESIS: Live mode is a working timer, not a static checklist. The current block owns the visual focus while a quieter session-remaining clock and complete workout score preserve orientation.

OWN-WORLD: Follow DESIGN.md's Monolith light/dark layers, contrasting actions, semantic zones, duration-weighted bars, tabular metrics and shared focus states. Do not introduce a competing palette.

STORY: Begin with a ready state and a prominent Start workout action. During execution the zone-tinted card shows the zone, target, large countdown, and a compact preview of the next block. Open Workout blocks to read names, repeats, and coaching notes. Timed blocks advance automatically. Pausing is reliable, going previous rewinds safely, and the final block stops at zero and offers completion.

FIRST VIEWPORT: On desktop, place the current-block card beside the compact workout strip and Workout blocks disclosure. On mobile, stack the card, strip, and disclosure above the pinned controls. The strip shows the block position and the time left. Previous, Start or Pause, and Next block remain visible and labeled.

FORM: Extend the current authenticated shell and WorkoutCanvasEditor system in code. The experience remains familiar and quiet while the timer makes the current block unmistakable. Keep density responsive and the current block above the fold on a phone; reduced motion must not remove state information.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
