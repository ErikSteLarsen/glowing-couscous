# Task: Riding online with friends, in natural groups

- **Status:** `in-progress`
- **Owner:** Claude thread "Zwift-style real-time hosting"
- **Started / updated:** 2026-12-23 / 2026-12-23
- **Capabilities:** RIDE-001, RIDE-ENT-001, riding online

## Goal and scope

A friend group (under 50 riders at once) sees each other live, at the lowest cost and without lag.

Decisions, final:
1. One shared live room per course, Cloudflare Durable Object, Europe (`locationHint: 'weur'`). Each rider gets the nearest 20, plus everyone in their group. No position ever reaches PostgreSQL.
2. **Online or Offline** is one account setting. Chosen in first-time setup, changeable in Settings and in ride setup. Default Offline until chosen. Offline means no connection at all; recording, saving and Strava are identical.
3. In ride setup an online rider also chooses **Ride on my own** (default; still visible) or **Join someone** riding a course now. Join also works mid-ride from the nearby list.
4. Joining asks first. The other rider gets a prompt "Kari wants to ride with you" with **Ride together** and **Not now**; no answer in 30 s counts as no. On yes the ASKER is moved to the other rider at once.
5. A group stays together whatever each rider's power: once a second a follower's PLACE ON THE ROAD is nudged (`lib/ride-together/group.ts`). Own watts, speed, distance and climbing stay the rider's own. Drafting is only visual; it never changes speed.
6. Formation and wandering come from `lib/ride-together/formation.ts`: computed on each screen, no messages.
7. Any failure means a normal solo ride. The ride never waits for the service.
8. Ride drafts go to the server every 60 s instead of 10 s (still at once on pause, block change, finish and page hide). The device checkpoint every 5 s stays.
9. The old "Keep together" display squeeze (`shownGap`, `TogetherMode`) is removed: groups replace it.
10. No " · " separators in copy; in-app dialogs only; follow DESIGN.md. Feature exists only with `RIDE_TOGETHER_URL` and `RIDE_TOGETHER_SECRET`.

## Contract

Road place vs distance: `RideCourse` gains `roadShiftM?: number` and `climbShiftM?: number` (absent = 0).
- `roadM(recording) = distanceMeters + (course.roadShiftM ?? 0)`, exported from `lib/ride/recorder.ts`. Always >= 0. Everything about the ROAD (gradient, elevation lookup, trainer incline, scenery, map, live position) uses it. Everything about the RIDE (samples' `d`, totals, TCX, Strava, distance on screen) keeps `distanceMeters`.
- `shiftRoad(recording, metres): RideRecording` moves the road place. Recorded elevation must stay continuous across a shift: `climbShiftM` absorbs the jump, so a shift adds no climbing. If the result would be negative add whole laps.
- `EntertainmentRide['course']` gains `roadShiftM: number`.

Messages (protocol `ride-together.2`), client to room: existing `u` and `p`; `u` gets a trailing `hop: number` (0..999, counts jumps); `['j', id]` ask to ride with; `['a', id, 0|1]` answer; `['l']` leave the group.
Room to client: existing; `i` rows become `[id, name, look]`; rows in `r` carry `hop`; `['s', ownId]` at join; `['k', id, name]` someone asks; `['k0', id]` that request is over; `['x', id, 'no'|'late'|'gone'|'busy']` your request failed; `['t', ids[]]` your group in order, leader first, `[]` when you are in none.
Rules: ids are random 31-bit. Asking someone in a group joins that group; the prompt goes to the rider asked. One open request per asker; a declined pair waits 60 s. Groups hold at most 20. The leader leaving makes the next in order leader; a group of one ends. A dropped connection keeps its place for GRACE_MS. Long-paused riders don't take nearest places. Group members are always sent.

`createTogether` additions: `ownId`, `group: readonly number[]` (leader first), `asks: ReadonlyArray<{ id, name }>`, `asking: { id, name } | null`, `failed: { id, name, reason } | null`, `ask(id, name)`, `answer(id, yes)`, `leaveGroup()`, `dismissFailed()`; `update()` takes `hop`. `OtherRider` gains `look: RiderLook`. A changed `hop` makes a remote track snap instead of slide. An `ask` made before the connection is up is sent once it is.

`GET /api/ride-together` gives `{ available, settings, riding: { [courseId]: { count, riders: [{ id, name }] } } }`; `riders` is empty unless the caller is Online.

Hook `useRideTogether` returns `RideTogether | null` with: `link, state, riding, nearby, ownId, group, asks, asking, failed, ask, answer, leaveGroup, dismissFailed, goOffline`.

## Budgets
- At most about 1 message/s per rider, under 1 KB/s each way with 20 around.
- Position error at 100 ms delay each way: p95 under 1 m at steady speed.
- Ten riders in the picture add under 2 ms per frame on desktop; no single frame over 25 ms while one appears.
- Not a byte of this in pages other than ride and setup. No re-render of RideClient more often than once a second because of others.

## Finish
Update current status and affected contracts/owner rows, remove this brief. Never deploy, push or merge to main without Erik's OK.
