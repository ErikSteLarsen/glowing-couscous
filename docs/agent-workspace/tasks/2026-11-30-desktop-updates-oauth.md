# Task: Desktop update reminders and browser sign-in

- **Status:** blocked
- **Owner:** desktop updates and OAuth session
- **Started / updated:** 2026-11-30 / 2026-12-03
- **Capabilities:** DESKTOP-001, AUTH-001, STRAVA-001

## Goal and scope

Remind riders about a newer packaged desktop release with the correct installer
and steps. Return Google sign-in and Strava connection from the system browser
to the desktop session.

## Next steps

- [x] Finish the reminder and OAuth handoff.
- [x] Exercise update and OAuth flows in the Linux package and regression check browser sign-in.
- [x] Publish `desktop-v0.5.1`, verify all five release assets, and verify the
  production site's pinned version in source.
- [ ] Verify Google sign-in and Strava linking with live provider accounts.
- [ ] Install and verify desktop link handoff on macOS and Windows.

## Current evidence and blockers

The packaged Linux AppImage and Chromium passed local OAuth acceptance with
provider fixtures. GitHub published
[desktop 0.5.1](https://github.com/ErikSteLarsen/glowing-couscous/releases/tag/desktop-v0.5.1)
with all five installers. Live provider checks are open.
Strava account linking grants activity access. A separate TempoBuilder login
method would require explicit enrollment and a separate Strava OAuth client
to avoid changing the existing integration grants.
