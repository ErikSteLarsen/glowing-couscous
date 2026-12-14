---
version: 1
slug: "app-app-layout-tsx"
primary_target: "app/(app)/layout.tsx"
related_targets: ["components/AppShell.tsx","components/AppProfileMenu.tsx","components/ui.tsx","app/globals.css"]
---

The authenticated shell keeps Workouts, My activities and the profile menu
within reach. Home offers Free ride and structured workouts. Full-screen
riding keeps the focus on the ride controls.

Follow DESIGN.md and the tokens in app/globals.css. AppShell, AppProfileMenu
and lib/app-navigation.ts own navigation and theme behavior. Preserve visible
keyboard focus, focus return, safe areas and reduced motion.

See docs/VERIFICATION.md for acceptance and docs/agent-workspace/CURRENT-STATUS.md
for evidence.
