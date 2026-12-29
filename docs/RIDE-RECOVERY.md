# Ride recovery

A ride in progress is kept in three places, so losing any one of them loses at most a few seconds:

1. **Memory** in the ride page.
2. **This device**: a checkpoint in IndexedDB (localStorage fallback, plus the desktop app's file store) every
   five seconds and at once on pause, block change, finish and page hide. Code:
   [`lib/ride/recording-store.ts`](../lib/ride/recording-store.ts).
3. **The server**: a ride draft, updated every 60 seconds and at once on pause, block change and finish. A last
   `keepalive` write goes out when the page is hidden or closed. A device that is lost without that write leaves the
   server up to a minute behind. Code:
   [`lib/ride/ride-sync.ts`](../lib/ride/ride-sync.ts) (browser),
   [`lib/ride-draft-service.ts`](../lib/ride-draft-service.ts) (server),
   [`lib/ride/ride-draft.ts`](../lib/ride/ride-draft.ts) (shared protocol).

## The server copy

A ride is named by its athlete and start instant, the same key as the import fingerprint. `RideDraft` holds the
recording without its seconds. `RideDraftChunk` rows hold the seconds, appended in order and never rewritten.

- **Each second is sent once.** A write carries the seconds the server hasn't confirmed, compact rows of
  `[power, hr, cadence, speed, distance, target, elevation?]`, plus the small state. Laps and segments go along
  only when they changed. An hour of riding is about 60 writes, at under 100 bytes per recorded second.
- **A write proves which copy it continues.** It names the seconds it expects the server to hold (`fromSec`) and
  a rolling digest of them. The server appends only when both match its own, so two devices that recorded the same
  ride apart never get their seconds mixed. A writer that doesn't match gets 409 with the server's count; if it
  holds those seconds too it resends from there, otherwise another device continues the ride and it stops.
- **The usual write is one statement.** A data-modifying CTE moves the draft forward only if this writer left it
  at `fromSec` with that digest and an older `rev`, and inserts the chunk. Anything else takes the draft's row lock
  and is decided in one place:
  - the first write from a tab
  - a retry or an out-of-order write
  - a gap
  - another device taking over
- **Retries are safe.** A repeated or delayed write, including an earlier write from the same tab that arrives
  late, is refused with the count the server holds, so it never replaces newer state.
- **Offline backlogs upload in parts** of up to 3,600 seconds. Only the last part carries the state. Until it
  arrives, the list and the download offer the seconds the last state describes (`stateSec`). A device restoring
  that copy may take it over from there; the seconds after it, which nothing could restore, give way.
- **One writer at a time.** Each page load is a new writer, which becomes the draft's writer once a write of its
  is accepted. An older writer, such as a laptop waking after the ride moved to a tablet, gets `taken-over` and
  stops. A takeover is granted only to a writer holding exactly the server's seconds. The older writer may learn this only at
  its next write, up to a minute later.
- **A ride is saved once.** Saving closes the draft: its seconds go and the row stays as a marker, so a late write
  for a saved ride gets 410, even from a device that recorded more. A repeated save returns the activity. Listing
  closes drafts whose ride was saved elsewhere.
- **A shorter copy never replaces a longer one kept online.** A save is refused while the draft can restore more
  seconds than the recording being saved; the rider saves the online copy, or discards it first. The draft is closed
  along with making the activity, so no write can lengthen it in between. A save on the server never holds up a
  write: if one lengthens the draft meanwhile, the longer copy is loaded and saved instead. Seconds beyond the last
  state (a backlog still arriving in parts) can't be restored and don't count.
- **Discarding is final too.** The row stays as a `discarded` marker (created if no write arrived yet), so a write
  still on its way can't bring the ride back.
- **Each page writes only to its own account.** Every request carries the page's athlete id
  (`X-Ride-Athlete`); after a switch of account in another tab the server refuses it and the page keeps the ride on
  the device. The final save (`POST /api/activity-imports`) is refused the same way, though it still accepts a
  request without the header, as an older open tab sends.
- **Limits.** Each athlete can keep 20 open drafts; first writes of new rides are counted under a per-athlete
  advisory lock. Drafts and markers untouched for 30 days are removed when another ride starts. Requests are
  capped at 512 KiB, every state is fully validated and stored with only known fields, and drafts go with the
  account.

## Recovery

- **The ride page** compares this device's checkpoint with the drafts for the same page. It offers the online copy
  when it holds more of the same ride, or when the device has none (storage cleared, another device). A different
  unsaved ride on this device stays first, because it is the only copy of that ride.
- **The unsaved-rides list** shows online copies this device lacks or holds less of. From there the rider can
  continue the ride (the link names it, `?resume=<start>`, and is not offered where this device keeps another
  unsaved ride on that page), save it on the server without the recording device
  (`POST /api/athlete/ride-drafts/:start/save`), or discard it. Discarding there removes only as many seconds as
  the server held when the list loaded (`heldSec`): a copy recorded further since stays, and is listed again.
- **A finished ride saves by itself.** If the save can't reach the server, the ride page tries again every 15
  seconds and when the browser reports a connection. If that page is gone, the unsaved-rides list saves the
  finished ride once it loads with a connection. It tries once per page load: a refused save, a workout that is
  gone or already done, and unfinished rides wait for the rider.
- **While riding**, the rider sees a notice when a write has failed and 90 seconds are unconfirmed. A 401 can be a
  sign-out or a passing server fault, so it ends neither the online copy nor riding together: the notice says at once
  that the sign-in couldn't be confirmed, and writes are retried like any other failed write. Syncing stops with a
  notice if another device took over, saved or discarded the ride, another account signed in, the rider reached the
  limit or the server refused the ride. A discard whose online copy couldn't be removed says so.

## Place on the road

Riding in a group moves a rider along the road without giving them distance or climbing (`shiftRoad` in
[`lib/ride/recorder.ts`](../lib/ride/recorder.ts)). The course selection keeps `roadShiftM` and `climbShiftM`, so
every copy of the ride restores at the same place with continuous elevation. A shift is no write of its own: it goes
with the next recorded second. Saved activities, TCX and Strava see only the rider's own distance and elevation.

## Verification

- `tests/ride-draft.test.ts` (PostgreSQL) drives the browser sync against the real service over a simulated
  network. It covers random outages, lost answers, closing-page writes racing regular ones, an hour offline,
  takeover by another device, devices that recorded apart, a restore after a cut-off backlog, delayed writes,
  saves racing writes, a shorter save elsewhere, discards, an account switch, limits under concurrent first
  writes, privacy, account deletion, and 40 riders at once.
- `tests/ride-recovery.acceptance.mjs` (Chromium and PostgreSQL) records from a simulated trainer and flushes on
  page hide. It then crashes the renderer, recovers on a second browser profile with no local copy, continues
  there, saves through the importer, opens a second lost ride from the list's Continue link and saves it from the
  list. Both run in `pnpm verify:full`.
