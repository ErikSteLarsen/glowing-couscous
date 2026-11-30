# Task: Desktop update reminders and browser sign-in

- **Status:** blocked
- **Owner:** desktop updates and OAuth session
- **Started / updated:** 2026-11-30 / 2026-11-30
- **Capabilities:** DESKTOP-001, AUTH-001, STRAVA-001

## Goal and scope

Remind riders about a newer packaged desktop release with the correct installer
and steps. Return Google sign-in and Strava connection from the system browser
to the desktop session.

## Next steps

- [x] Finish the reminder and OAuth handoff.
- [x] Exercise update and OAuth flows in the Linux package and regression check browser sign-in.
- [ ] Confirm release and production deployment with Erik.
- [ ] After publishing `desktop-v0.5.0` and deploying the site, verify live
  provider accounts and verify all five installers are on the release.

## Current evidence and blockers

The packaged Linux AppImage and Chromium passed local OAuth acceptance with
provider fixtures. The release and main deployment are waiting for approval.
Strava account linking grants activity access. A separate TempoBuilder login
method would require explicit enrollment and a separate Strava OAuth client
to avoid changing the existing integration grants.
