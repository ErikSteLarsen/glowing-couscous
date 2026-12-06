# Task: Completed rides show the blocks ridden

- **Status** `in-progress`
- **Owner** Actual ride structure thread
- **Started / updated** 2026-12-06
- **Capabilities** `RIDE-001`, `ACTIVITY-001`, `CALENDAR-001`, `STRAVA-002`

## Goal and scope

Preserve the order, duration, and identity of ridden blocks through workout
navigation, checkpoints, activity saves, and Strava drafts. Keep the original
workout available for comparison and calculate Ride TSS from measured power.

## Next steps

- [ ] Record the block visited by each lap and persist the execution on Activity.
- [ ] Use actual blocks in the ride summary, Calendar, My activities, and Strava.
- [ ] Exercise the extra-interval case and run the local gates.

## Current evidence and blockers

Ride already records a lap whenever the rider changes steps. The current upload
keeps lap times and drops their step identity. Reuse the labels from PR #29.

## Finish

Update current status and the ownership index, remove this brief, and open a
candidate PR.
