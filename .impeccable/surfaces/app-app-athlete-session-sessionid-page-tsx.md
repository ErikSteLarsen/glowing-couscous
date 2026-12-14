---
version: 1
slug: "app-app-athlete-session-sessionid-page-tsx"
primary_target: "app/(app)/athlete/session/[sessionId]/page.tsx"
related_targets: ["components/SessionStructure.tsx","components/RecordedActivityReview.tsx","components/WorkoutStartChooser.tsx","components/UnsavedRidesNotice.tsx","lib/athlete-service.ts"]
---

**Workout detail.** The signed-in athlete can inspect their workout profile,
prescribed blocks and description, then choose how to start. A workout in
progress offers resume and recovery. The Block timer saves from its own final
screen.

**Recorded ride review.** Lead with measured stats and a shared chart timeline.
Label workout and free-ride spans, highlight the linked workout when opened
from its URL, and keep the saved result note and ride parts alongside the
review when present. The header shows Strava actions or upload status. Use the
More actions menu for TCX download and activity deletion when available.

Use the shared page heading, controls, status, zone colors and workout profile
components from DESIGN.md. Session and recording data are scoped to the owner.
