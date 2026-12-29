# Current status

Last verified locally on **2026-12-29**. The live site was checked signed out only, on **2026-12-29**.
Source code and tests are authoritative.
This is a snapshot, not a changelog: the latest evidence per capability and the
gates that are still open. Ownership is in [WORK-INDEX.md](WORK-INDEX.md),
contracts in [ARCHITECTURE.md](../../ARCHITECTURE.md), and repeatable checks in
[VERIFICATION.md](../VERIFICATION.md).

## Latest change

- Reliability release (2026-12-29), PRs #119 to #132 and #134 to #138, each merged on its own so it can be reverted alone.
  Online backup goes on after sign-in errors, stalled answers and hidden tabs; rides save only to the account
  that started them; Bluetooth reconnects give up after 30 s and try again; Finish releases the trainer after an
  unanswered target; course maps are retried; the route step lists the busiest routes first. Functions run in
  Frankfurt beside the database: one database read took about 0.15 s from Norway, down from 0.33 s.
  `pnpm verify:full` passed on the merged code. Not checked with a physical trainer or phone, in Safari, or
  signed in on the live site. Open: PR #133, which refuses a save shorter than the copy kept online.
- A database fault no longer signs a rider out (2026-12-29). When `/api/auth/session` could
  not check a session, Auth.js deleted its cookie; it is now kept and the request still gets no session.
  Reproduced and fixed against a local dev server with no database, and covered by tests with the real
  handlers; `pnpm verify:full` passed with 1081 suite tests and no skips. An open tab still reads as
  signed out until it is reloaded. Not checked in production.
- Rides on real streets (`MAP-001`, 2026-12-24), released with PR #118. Beside Drammen there are Hokksund, Lillehammer,
  Grimstad, Svelvik, Holmestrand, Kongsberg, Lierbyen, Sande, Slemmestad, Vikersund, Asker and Hønefoss, 5 to 15 km each. They are
  made in the separate map project and fetched with `pnpm ride:import`; a test notices files edited here. Each town is
  measured against the laser scan beside Drammen, and its report in the map project says what does not match yet.
  Several towns have fewer than four photographs that could be compared. Drammen's road, map file and landmarks are
  unchanged; its drawing code is now shared by all towns. All routes load with the ride page, about 55 KB more
  compressed. Not ridden with a trainer or on a phone.
- In-ride chat (`RIDE-TOGETHER-001`, 2026-12-23), released with PR #115. Riders online on the same
  course can write to each other in the course view and delete their own messages. Every
  `pnpm verify:full` step passed, run as separate commands: 874 database-enabled suite tests with no
  skips, 23 browser tests and 43 desktop tests. Two signed-in Chromium pages, five simulated riders and a
  local service covered sending, history, deleting for both, fading and names with messages over riders,
  at 1440 and 390 px and four other sizes; the course held 60 frames a second at 1440 px on a desktop GPU.
  Not checked on a physical phone with its keyboard open, in Safari, or on the live service. There is no
  mute or report. The realtime service must be deployed before the website.
  The chat then moved above the course map, which is about a tenth smaller, and the full gate passed
  again. Eleven sizes were checked for overlap: on phones under about 670 px tall, messages can still
  cover part of the riders-nearby panel.
  The chat and the riders panel are shown and downloaded only while connected with someone else on the
  course. Checked in Chromium for an offline rider (no connection either), a rider alone, a lost service
  and a rider going offline mid-ride. The full gate passed again on top of `main` (875 suite tests).
- Riders online per route and Strava places (2026-12-23). The route step
  shows how many riders are online on each route, with a green dot when somebody is. A rider
  counts while connected and moving, and for five minutes of pausing or standing still. Locally
  a finished ride left the count at once, a closed window within 15 s, and a paused ride after
  301 s. Riders who choose Offline are not counted. Every place that offers Strava shows how many
  of the 10 places are taken and stops offering it when they all are; the server refuses too.
  `STRAVA_ATHLETE_LIMIT` raises the limit. 859 database-enabled suite tests with no skips, 23
  browser tests and 43 desktop tests passed. Checked at 1440 and 390 px, with Strava in light and
  dark. The realtime service must be deployed with the website.
  Sign-in shows Forgot password only once Resend is set up. A browser ride, Strava connect, upload
  and disconnect passed 14 of 14 checks against the local Strava simulator.
- Desktop app 0.8.0 opens `www.temporide.app` (2026-12-23). An install that still
  points at the old address moves on launch, unless a ride there has not been saved;
  no backup is moved between addresses or deleted. 43 desktop tests passed. The real Electron app was
  started headless on Linux with throwaway profiles: a clean one moved, and one with
  an unsaved ride, in the current or the older backup folder, stayed. Windows and macOS
  installs were not started. A ride held only in browser storage at the old address
  is reachable through File → Change Tempo site.
- Ready for Strava's review (`STRAVA-001`, 2026-12-23). Every connection starts with
  Strava's own button, no text claims Tempo reads Strava data, and disconnecting also
  clears the ids of posted rides. The privacy page has a Strava section and `/support`
  is public. 854 database-enabled suite tests, 23 browser tests and 41 desktop tests
  passed; two suite files and the recovery test failed once while other work loaded the
  computer, then passed alone. Connect, post, disconnect and post again passed against the local Strava
  simulator at 1440 and 390 px in light and dark. Open: Strava allows 10 connected athletes and reviews
  a higher limit only once 10 are connected. Live Strava remains unverified.
- Riding with others (`RIDE-TOGETHER-001`, 2026-12-23). Riders choose Online or
  Offline, see the nearest 20 on their course, and join someone who says yes. A
  group stays together on the road while each ride keeps its own watts, distance
  and climbing. Unsaved rides now write to the database once a minute instead of
  every ten seconds. Live since 2026-12-23 with the realtime service at
  `live.temporide.app`. `pnpm verify:full` passed on the merged code: 853
  database-enabled suite tests with no skips, 23 browser tests and 41 desktop tests. Two to three signed-in Chromium pages with
  simulated trainers and a local service covered requests, joining, leaving, a
  12-second service outage, going Offline mid-ride and saving; ten simulated riders
  held 60 frames a second at 1440 px and 390 px on a desktop GPU. Recorded altitude
  can differ from the road by up to about 160 m partway through a lap when riders
  of very different power share a group; climbing stays right. Not checked with a physical
  trainer or phone, Safari, or two real accounts on the live site; five simulated riders
  on the live service stayed within 0.33 m (95th percentile).
- Joined-up courses (2026-12-23). All roads share one style, streets
  open into the ridden road in Drammen, and zebras cross it. Bridges on the
  courses stand on piers and land on abutments or banks; a Drammen motorway ramp
  that ended 15 m up now meets its bridge. Objects stand on the drawn ground.
  Banks rise to bridge decks, rails bend into the ground and earth banks up
  against buildings.
  Compared with the previous version in Chromium at ten places: the same draw calls and median
  frame time, and triangles within 0.5 %. Drammen's map takes about 15 ms longer
  to prepare, once per ride. `tests/course-scenery.test.mjs` and
  `tests/real-routes.test.mjs` check ground contact, bridge landings, meeting decks, junctions and zebras.
  Every `pnpm verify:full` step passed, run as separate commands: 769 database-enabled
  suite tests with no skips, 23 browser tests and 41 desktop tests. Two database tests
  failed once while run beside other checks, then passed in a full run alone. Checked in
  rendered pictures, not on a ride in the app or on a slower computer.
- Course map and full-screen ride view (2026-12-23). The course fills the screen
  behind the header. A map with the rider and nearby elevation replaces the
  elevation strip, every view shows power against its target the same way, and
  the trainer mode and adjustment always stay in the header. Riders can choose 30 or
  60 frames a second. All ride data shows by default, and leaving the course no
  longer asks first; leaving a playing video still does. Every `pnpm verify:full`
  step passed, run as parallel commands: 764 database-enabled suite tests with no
  skips, 23 browser tests and 41 desktop tests. Chromium screenshots with a simulated
  trainer were compared with the previous version at 1440 px and 375 px. On phones
  the panels cover more of the course than before. Not checked with a physical trainer.
- Ride modules (2026-12-23). No change for riders. Saving a finished ride
  (`lib/ride/ride-save.ts`), the 3D rider's motion (`lib/ride/rider-motion.ts`)
  and the look of each course (`course/looks.ts`) moved out of `RideClient.tsx`
  and `nordic.ts`, with unit tests. Old and new motion matched exactly over
  600 random rides (2.7 million frames), and 3D frames from all four courses were
  byte-identical in Chromium. Every `pnpm verify:full` step passed, run as parallel
  commands: 758 database-enabled suite tests with no skips, 23 browser tests and
  41 desktop tests. The ride buttons browser test failed once while everything
  ran together, then passed three of three alone and in a full run by itself.
  Not checked with a physical trainer.
- Desktop app downloads (2026-12-22). The Bluetooth notice on Ride home sits
  below Ride setup with a download button at its right edge, and the account menu
  links to the download page. Both are hidden in the desktop app and on phones.
  Every `pnpm verify:full` step passed, run as parallel commands: 733
  database-enabled suite tests with no skips, 23 browser tests and 41 desktop
  tests. Signed-in Chromium with simulated Firefox on Linux checked the row,
  dialog, focus return and menu at 1440 px in light and dark and 390 px in light.
  Start free ride and Browse workouts also keep their primary style while an
  unsaved ride shows; Chromium measured both before and after at the same sizes,
  with a stubbed unfinished workout.
- White socks only (2026-12-22). Customize still shows every sock color, but only
  white can be chosen. The server refuses other colors and looks saved with one
  show white. Every `pnpm verify:full` step passed, run as parallel commands: 733
  database-enabled suite tests with no skips. The recorded activity chart browser
  test failed once under load, then passed three of three alone. Signed-in
  Chromium checked clicks, arrow keys, saving and an older look with red socks.
- Smoother bike and three hairstyles (2026-12-22). Frame, fork, bars, saddle,
  bottles and wheels are curved, smooth-shaded surfaces (`course/shapes.ts`,
  `bicycle.ts`); hand, pad and wheel positions are unchanged. The female rider can
  have a braid, a ponytail or a low bun, all in the middle of the back (`course/hair.ts`). Looks saved earlier
  keep the braid. The bike went from 12,500 to 41,600 triangles; update time per
  frame is unchanged. Every `pnpm verify:full` step passed, run as parallel
  commands: 732 database-enabled suite tests with no skips, 23 browser tests and
  41 desktop tests, after merging the Tempo rename. In the last parallel run the
  trainer clock and ride recovery browser tests each failed once, then passed
  three and four times in a row alone. Signed-in Chromium saved, reloaded and rode with
  each hairstyle in 3D and 2D. Not measured on a physical phone.
- Renamed to Tempo (2026-12-22). The app, page titles and desktop app say Tempo;
  the privacy page, downloads, password emails and logo artwork say Tempo Ride.
  An untitled ride posts to Strava as "Indoor ride". The public site is
  https://www.temporide.app (temporide.app redirects there). Downloads point to
  `desktop-v0.7.0`, so publish that release before deploying the website.
  Updating an installed app on Windows and macOS remains untested.

- Smooth rider body (2026-12-22). Torso, sleeves, shorts, arms, legs and hands are continuous smooth-shaded
  surfaces (`course/rider-skin.ts`, `rider-torso.ts`, `rider-limbs.ts`). Joint
  positions and bone directions match the previous model in every frame of all
  riding positions and the roadside stop. Rider and motion tests pass with
  unchanged tolerances. Every `pnpm verify:full` step passed, run as parallel
  commands: 731 database-enabled suite tests with no skips, 23 browser tests and
  41 desktop tests. The ride buttons browser test timed out once while everything
  ran together, then passed three of three alone. Not measured on a physical phone.
- Customize rider and bike (`LOOK-001`, 2026-12-22). Riders choose clothes, body,
  frame and wheels at `/customize`; every option is free. The default bike keeps
  its rear disc. Sleeves are plain, with one optional stripe color. Signed-in
  Chromium on seeded demo data at 1440×900 and 390×844 covered keyboard choice,
  failed save and retry, reload, reset, discard, Back, account switch, sign-out
  and WebGL loss. Saved looks appeared on the 3D course and on the 2D course
  used for reduced motion. Physical devices, assistive technology and GPU speed
  remain unverified.

- Desktop app 0.6.0 and offline rides (2026-12-22). A finished
  ride that can't reach the server now saves by itself from its page or from
  Home, and the chosen ride view loads during setup. Without a connection the
  app shows that Tempo can't be reached and any unsaved rides, then
  reconnects by itself. Closing the window now ends the app: it used to keep
  running unseen, so an update could reopen the old version. The app's messages
  use its own dialog. Checked in the Electron window on Linux without a
  display, against a local server, the device simulator and the Strava simulator:
  a lost connection mid-ride, finishing offline, restart before the save, a
  killed app, all four routes, and Strava connect and upload. `pnpm verify:full` passed with 715 database-enabled suite tests and no skips.
  Windows, macOS, a physical trainer and a real Strava account remain untested.
- Ride home main buttons (2026-12-22). Start free ride and Browse workouts are
  both filled with semibold labels. Both turn to outlines while recovery offers a
  primary action. Chromium screenshots checked 1440 and 390 px in light and dark,
  with hover, keyboard focus, the trainer hint and a simulated recovery state.
- Courses worth looking at (2026-12-21). Lakeside Loop and Riverside Flats have
  land on both sides for the whole lap, their own sky and light, and a landmark
  at least every 260 m. A third route, World Tour, passes landmarks from
  Lisbon to London in 9 km. A fourth, Drammen, is a real 20 km loop built from
  OpenStreetMap and Kartverket data. Elevation and bends of the two existing routes are unchanged.
  `tests/course-scenery.test.mjs` checks lap repeat, the lap line, the
  waterline, dry land, sight spacing and a clear road.
  `tests/real-routes.test.mjs` checks the closed loop, clear streets and landmarks.
- Ride views (2026-12-21). The course, data and YouTube views share one bar, so
  the clocks, Previous, Skip, Pause and Finish keep their place when the view
  changes. Messages show in that bar instead of strips under the header, Resume
  pulses while paused, and pedalling a paused ride asks for Resume. One Settings
  dialog replaces Display and Keyboard shortcuts. Picking a workout mid-ride now
  closes the picker. `tests/ui-sdk.acceptance.mjs` checks the positions, the
  message and the header height. A live YouTube video and a physical trainer
  remain untested.

- Course scenery (2026-12-21). The lake is real geometry with a shoreline
  instead of paint on the backdrop, trees, rocks, huts and grass have slightly
  more detail, and the glowing motes and kilometre signs are gone. Road stripes
  were ground shadowing itself, so only objects cast shadows now. On desktop the
  course also fills the area behind the ride controls. Checked with local
  renders of both routes; an old integrated GPU remains untested.
- Nordic Pass (2026-12-21). After 3 seconds at zero power the rider brakes to a stop, gets off, leans the bike on a reflector post and waits. Power brings them back onto the bike. The recorder and the view share the braking, so distance and speed agree. A descent steeper than 2% allows 10 seconds of freewheeling first, and missing power readings never start the braking. Real trainer timing and clearance on steep bends remain unverified.
- Home recent rides (2026-12-20). Home reads the newest 15 recordings and
  their total using the same ownership filter. Chromium with setup visible
  showed 2, 2, 4 and 6 whole rows at 1024×768, 1280×720, 1440×900 and
  1920×1080 in both themes without desktop scrolling. At 390×844 three
  rows flowed normally. A resize fixture checked that the history link
  disappears when all rides fit. The link follows the last ride shown. `pnpm verify` passed with disposable PostgreSQL.

- Library block notes (2026-12-20). Built-in workouts no longer give each block
  riding advice; a note keeps only its cadence target. Migration
  `20261220150000_drop_catalog_block_cues` rewrites exact earlier copies in
  saved workouts and creator layouts and leaves edited or own notes alone.
  Tested on a copy of the local preview database, including a second run.

- Workouts filters (2026-12-20). All three collections share a toolbar sort
  menu and live dialog count. Local authenticated Chromium checks on demo data
  confirmed sort across tabs and stable Library dialog height on clear at 320,
  390, 768, 1024, 1280 and 1440px in both themes. At 320px the existing
  collection tab labels overlap above the toolbar. `pnpm verify` passed with
  database cases skipped. All 17 `pnpm test:ui` tests passed. Coverage in `tests/ui-sdk.acceptance.mjs`
  checks keyboard sorting, live counts through zero and clearing multiple
  choices while retaining sort.

- ERG monitoring (2026-12-19). A sustained shortfall at steady cadence can
  suggest a harder gear or a manual resend of the acknowledged target.
  `pnpm verify` and the final `pnpm verify:full` passed locally with 674 tests
  in the database-enabled suite, Chromium and desktop checks. Earlier runs
  intermittently failed ride-draft streaming and outage checks. Production sync
  code was unchanged. Simulated FTMS covered 234 W at 75 rpm against 265 W,
  a manual resend, pause, resume and a ramp. Physical hint timing remains open.

- Trainer recovery (2026-12-19). The ride checks power independently of ERG
  acknowledgements, refreshes a silent subscription once and offers trainer-only
  reconnect. Finishing requests free mode and disconnects even on the summary
  screen. `pnpm verify` and `pnpm verify:full` passed locally with 670 tests in
  the database-enabled suite, Chromium acceptance and desktop checks. Simulated
  devices covered missing power, reconnect, zero watts and release.
  Missing watts no longer restart an active speed or cadence stream.
  The draft streaming test waits for the final forced write before comparing
  the complete saved recording. Physical trainer recovery and resistance
  release still need validation.

- Nordic Pass (2026-12-20). The 3D camera trails bends and stays 9.2 m
  back through 35 km/h, easing out to 9.8 m. Checked both laps numerically
  and reviewed a standalone Chromium render on Lakeside. The rider's shoulders
  and sleeves deform as one jersey surface, with a realistic face (CC0 base mesh, see
  `docs/third-party/rider-head.md`) under an aero helmet with a full-length visor, on a dark navy triathlon bike with
  a lettered rear disc. Reviewed in seven poses. `pnpm verify:full`
  and `pnpm sim:ride` (37/37) passed.
  Seated riders use aero bars from 25 km/h on the flat. Workouts show the active
  and next block over the course. Free rides omit this panel. Reduced motion and
  unavailable WebGL use the original canvas renderer. The recorder and camera
  share the new bends and braking. Lakeside gains 177 m over 12 km, Riverside
  23 m over 10 km. Older checkpoints retain their original course profiles.
  On 2026-12-19, `pnpm verify` and `pnpm verify:full` passed with 663 database-enabled
  suite tests, Chromium ride and recovery checks and desktop tests. Tested the
  overlay at 320, 375, 1024 and 1280 px, 3D context restoration and reduced
  motion. A separate simulated ride at 1440 px confirmed target changes and pause.
  Physical trainers and iOS WebGL performance remain unverified.

- Restrained colour (2026-12-19). Bright colour now means training intensity:
  zones, workouts and recorded rides. Buttons, links, selection, navigation,
  illustrations and setup terrain use ink, grey and hairline borders in both themes.
  Ride home has two flat cards with line drawings, and
  heart rate is neutral with a dashed chart line. See The Zone Colour Rule in
  [DESIGN.md](../../DESIGN.md). Every page was compared before and after in
  Chromium: 1440 px in both themes and 390 px in dark. `pnpm verify:full`'s checks
  passed with 656 tests, and the simulated ride run passed 41 checks. Not tried: physical
  trainers, live YouTube playback and the signed-in production pages.
- No link loading bar (2026-12-15). Links no longer draw a line under
  themselves while the next page loads; screen readers still hear "Loading…".
  `pnpm verify:full` passed 656 tests.
- Finished-ride polish (2026-12-15).
  A finished ride's stats are centred, climbing has its own box, cadence shows
  average and max, the workout description is hidden, and the ⋯ menu links to
  the library workout it followed. Chromium screenshots checked Ride home at
  1440 and 390 px in both themes and the finished ride at 1440 px in light.
  `pnpm verify:full` passed 656 tests.
- Server ride recovery (2026-12-14). A ride in progress is kept online every ten
  seconds, at once on pause, block change and finish, and on page hide; see
  [ride recovery](../RIDE-RECOVERY.md). `pnpm verify:full` covers it with
  PostgreSQL sync tests over a simulated faulty network and a Chromium run that
  crashes a ride on a simulated trainer and recovers it on a second profile.
  Writes prove the seconds they continue with a rolling digest; saves and discards
  leave markers that refuse late writes. 656 tests passed locally with zero skips.
  Real trainers and devices on production remain to be tried.
- Cycling hardening (2026-12-14). Local Node 24 verification with disposable
  PostgreSQL 17 passed 635 tests with zero skips and the bundle-only build.
  Chromium passed all eight UI tests, both creator checks including authenticated
  mobile editing, and the chart regression. The desktop suite passed 37 tests.
  Delayed navigation showed progress only on the clicked Activities link and
  cleared on arrival. `pnpm verify:full` runs the PostgreSQL and Chromium
  checks locally; there is no hosted CI. Physical trainer acceptance remains open.
- Concurrent workout and Free ride saves plus a later retry yielded one activity
  per recording. Invalid save IDs keep the checkpoint. Tests covered simulated
  heart-rate loss and reconnect, suspension, cancellation, timeout and quota
  failure during a three-hour recording. A store that never responds can still
  stall recovery listing or cleanup.
- For 120 workouts, omitting creator trees reduced materialized records from
  687,117 to 631,797 JSON bytes with identical cards and draft fingerprints.
  Median local reads were 8.11 and 8.01 ms. All client chunks together changed
  from 1,871,595 to 1,849,339 JS bytes (625,662 to 619,713 gzipped).
  Home now fills missing activity traces after the response.

- Prisma 7.10.1 (2026-12-14). `pnpm verify` passed all 628 tests on
  Node 24 with disposable PostgreSQL. A fresh database applied all 34
  migrations with zero drift. The migration-bearing build found zero pending
  migrations. The seed and Auth.js adapter operations passed via TLS
  PgBouncer, and 120 pooled queries and transactions preserved UTC across
  backend reconnects. Chromium signed in to the local production build,
  opened Home, Workouts, My activities, Profile and Settings, then recorded
  a ride with simulated Bluetooth, saved it, and opened the review from
  My activities. Both workout creator checks and all six standalone recovery
  and account-deletion acceptance checks passed.

- Realistic course riding (2026-12-14). Rider position (tops, hoods, drops,
  tuck, seated climb, standing, sprint) follows actual speed, gradient and
  power. Drag varies slightly by position, wheel inertia is added, virtual
  gears set cadence without a sensor, and the view's speed is smooth per frame.
  Local `pnpm verify` passed (database cases skipped), including the
  bundle-only build. Every position was rendered from the real scene code at
  1200 px. The live ride page passed a browser smoke test with a simulated
  trainer and disposable PostgreSQL. Lakeside Loop rendered while accelerating
  and coasting, pause held the timer and showed zero speed, and resume restored
  motion. Finishing saved the ride and showed 219 m of course distance.

- Ride robustness (2026-12-14). Rides checkpoint every 5 s with forced writes,
  one tab holds the writer lock, the screen shows ERG and its target only after
  the trainer acknowledges them (with Retry after control fails), the recorder
  runs on a monotonic clock and skips gaps over 5 s, a save attempt times out
  after 30 s, and stay-awake covers the whole ride (desktop power-save blocker
  only during rides; browser limits in [desktop/README.md](../../desktop/README.md#staying-awake-during-a-ride)).
  `pnpm verify` passed; `pnpm test:db` passed 603 with zero skips; desktop
  tests passed 37. In headless Chromium with the device simulator, a workout
  ride of 22 s reloaded to a 0:24 recovery, a second tab was blocked in-app,
  and finish and save listed the ride in My activities. Real sleep, wake-lock
  loss and physical trainers remain open.

- Legacy data retirement (2026-12-14). Compatibility and data migrations
  preserve the old schema through deployment. Data retirement deletes
  non-cycling sessions and their results, hidden imports and hand logs, and
  dated sessions without a surviving recording. Cycling workouts, started
  copies, Ride and Block timer results, save receipts, and posted and pending
  Strava uploads survive. Old workout saves and starts can replay, and
  ownerless orphaned ride checkpoints offer a local backup. `pnpm verify`
  passed all 592 tests on disposable PostgreSQL with zero skips, including
  migration survivors, old writes during rollout, the draft contract, and
  zero Prisma drift. The migration-bearing `pnpm build` applied all 33
  migrations to a fresh disposable schema and passed. Take a snapshot before
  deploying. Apply the draft contract in a later PR after this deploy is live.
  [Operations](../OPERATIONS.md#retire-legacy-training-data)

- Indoor ride cleanup (2026-12-14). `pnpm verify --fast` passed whitespace,
  typecheck, lint, dead-code checks and tests (569 passed, 27 database cases
  skipped, zero failures). Browser acceptance remains open for the Block timer
  save and discard flows and the saved-workout delete dialog.

- Center and FTP zones (2026-12-13). Local `pnpm verify` passed with 615
  tests on disposable PostgreSQL, including the bundle and simulator exclusion
  checks. The eight UI checks and two creator browser checks passed. In
  authenticated Chromium, a simulated trainer ride covered block navigation,
  presets, pause, resume, Course, the YouTube picker, saving and My activities.
  The default layout fit 1024 × 720. The media controls stayed visible at
  844 × 390 while riding and paused. Live video and physical devices remain open.

- Floating workspace bar, Ride home and focused setup (2026-12-13). Typecheck,
  lint, dead-code and bundle-only `pnpm exec next build` passed. Unit tests
  passed 532 with 29 database skips and zero failures. Database tests passed
  570 on disposable local PostgreSQL with zero failures or skips. Authenticated
  Chromium covered both themes at 390, 768 and 1280 px.

- Retired database schema (2026-12-12). All 30 migrations applied to an empty
  schema on disposable PostgreSQL. A second schema applied the first 29,
  received fixtures in all seven retired tables and all 14 retained tables,
  then applied the new migration. All 19 retained rows matched on every
  retained column, including an app-recorded ride and a hidden Strava import.
  Prisma reported no schema differences for either path. Typecheck, lint and
  dead-code checks passed. Unit tests passed 529 with 30 database skips and
  zero failures. Database tests passed 568 with zero failures or skips.
  The bundle-only `pnpm exec next build` and all four PostgreSQL account
  deletion acceptance tests passed.
  The production database snapshot is a pre-deploy gate in
  [Operations](../OPERATIONS.md#neon-and-vercel).

- Ride home and navigation (2026-12-12). Typecheck, lint, dead-code checks
  and the bundle-only `pnpm exec next build` passed. `pnpm test` passed 530
  with 30 database skips and zero failures. `pnpm test:db` passed 569 with
  zero failures and zero skips on disposable local PostgreSQL.

- Indoor cycling refocus (2026-12-12). Home and Workouts start rides directly.
  The Calendar, training plans, events and plan comparisons have been removed.
  Onboarding keeps optional FTP. My activities retains recorded ride review,
  and Community retains workout publishing and copying.
- Recorded ride history and Strava uploads (2026-12-12). My activities shows
  rides recorded in Tempo, with name search, totals, pagination and
  upload status. The active and recovered ride save still uses
  `POST /api/activity-imports`. Strava import and webhooks, activity-file
  import, hand logging and share links have been removed.
- Local verification (2026-12-12) passed typecheck, lint, dead-code checks,
  `pnpm test:db` (570 passed, 0 failed, 0 skipped on disposable PostgreSQL),
  and the bundle-only `pnpm exec next build`.

## Capabilities

### Authentication, privacy and admin (`AUTH-001`, `FEEDBACK-001`, `ADMIN-USAGE-001`)

- Signed-out welcome (2026-12-23). The description names the browser before
  the desktop app. Three red Zone 5 efforts highlight the library choice above
  building a workout. Both paths join at trainer connection and continue through
  saving, review and optional Strava posting. Checked the local build in light
  and dark at 1440 and 390 px, and checked layout widths from 320 to 1440 px
  during development. `pnpm verify:full` passed with 769 database-enabled
  suite tests, 23 browser tests and 41 desktop tests, none skipped. The ride
  draft outage and trainer clock tests each failed once on earlier attempts,
  then passed alone and together in the full run.

- Shared Google sign-in controls and client password rules (2026-12-14).
  `pnpm verify --fast` passed with 571 tests and 27 database cases skipped.
  Password rule tests cover the 8-character minimum and 72 UTF-8-byte maximum.

- `/privacy` (linked from every auth screen) and Google sign-in are live;
  Google OAuth is published with basic scopes only. Google never joins an
  existing account by email: a password account adds it from Profile →
  Account → Connect Google, verified on production. Linking is validated
  against the current session (`tests/auth-google-link.test.mjs`).
- Sign-in and sign-up limits are durable (`AuthRateLimit`), 30 per client and
  email per 15 minutes. Credential sessions bind to the password version read
  at sign-in; recovery links are revoked on email change; cross-site API writes
  get 403 in `proxy.ts`; auth and deletion bodies are size-limited;
  security headers are set. `instrumentation.ts` logs server errors with the
  route template and allowlisted fields only.
- Send feedback feeds `/admin` (New, Triaged, Resolved) for `ADMIN_EMAILS`;
  admin access is checked against the current account email and sign-up refuses
  those addresses. `/admin` also shows aggregate registrations, unique sign-ins
  and saved completions (Monday weeks, request time zone; sign-in history
  starts when deployed). Chromium at 1440 and 390 px checked counts and
  anonymous/non-admin access (2026-12-01).
- `/admin` lists every account's name, email, latest sign-in and sign-up time,
  capped at the 500 latest sign-ins, in a People section that starts closed (2026-12-23). In local Chromium the page redirected
  a signed-out visitor to sign-in, returned 404 to a signed-in non-admin and fit
  at 1440 and 390 px. The pre-push checks ran in parallel: 860 database-enabled suite
  tests, 23 browser tests and 43 desktop tests passed. One started-workout test failed
  once on a missing database constraint, then passed in a full rerun and four repeats.
  The server ride recovery test once missed a five-second wait while the other checks
  loaded the computer, then passed three times alone.
- `pnpm admin:set-password` replaces email reset until a Resend domain exists.
- Open: password reset email (needs a domain); desktop-app Google sign-in by a
  real user; the Auth.js provider-discovery outage path was not reverified
  after the Next/Auth.js update.

### Account controls and deletion (`ACCOUNT-001`)

- Identity-confirmed account deletion cascades to owned data, including
  feedback, credentials, workouts, activities and save receipts. Independent
  Community copies remain with their owners. Production account deletion
  retired temporary QA accounts on 2026-12-01.
- Open: public support information, live-provider deletion acceptance, and the
  rollout/trust gates in the [account/recovery task](tasks/2026-09-30-account-recovery-home.md).
  Backup erasure and cross-device draft deletion are not implied by account
  deletion. Downloads and email verification are deferred.

### Recovery (`RECOVERY-001`)

- Discarding unsaved Block timer progress asks for confirmation.
- Browser drafts for Profile and workout authoring restore or discard;
  drafts identical to the saved workout are dropped on load. Live checkpoints
  restore paused. Duplicate-safe creation uses `WorkoutSaveRequest`.
- Open: rollout, device and failure-mode gates in the account/recovery task.

### Shell, UI foundation and design (`SHELL-001`, `UI-001`, `DESIGN-001`)

- The top bar scrolls away with the page (no longer sticky, 2026-12-19). The logo and a Home
  tab link to the front page; Workouts and Activities are tabs beside it. Phones stack icon and label
  (2026-12-22). Privacy and the download page have the logo header. The avatar opens downward with Profile,
  Settings, Customize rider and bike, feedback, admin when allowed, Light/Auto/Dark and sign-out.
  Free rides, workout rides, the send window and Block timer use the full viewport.
- Authenticated Chromium checked the workspace bar on Ride, Workouts,
  Activities, session detail, catalog, Community, Profile, Settings and Admin.
  Keyboard checks at 390 and 1280 px covered opening the avatar,
  changing theme, Escape, focus return and navigating with both pills.
- UI SDK owns switches, alert dialogs, menus and filters
  ([integration guidance](../UI-SDK.md)). The workspace uses one dark palette
  across routes. The full-screen Ride uses the night palette. User-facing copy
  follows the **Voice and terms** glossary in [DESIGN.md](../../DESIGN.md). Values
  never split across lines (non-breaking spaces in shared formatters).
- Back navigation: every detail page has one `BackLink` resolved by
  `resolveBackTarget` in `lib/app-navigation.ts` (allowlisted `from=` origin,
  else the page's parent; never `router.back()`).
- Known test limit: headless Chromium reports `(hover: none)`, so Tailwind
  `hover:` styles never apply there; hover checks must unwrap
  `@media (hover: hover)` rules or run headed.
- Open: physical iOS/Android, assistive technology, complete authenticated
  editing journeys. Component fixture viewports do not establish route layout
  acceptance.

### Home and focused setup (`HOME-001`, `SETUP-001`)

- Ride home and setup keep the full ridge height. Trainer marks pairing as
  optional in the step label. On 2026-12-19 Chromium checked both themes at
  390×844, 768×1024, 1440×900, 1920×1080 and 1440×1400 with and without
  simulated pairing. Sampled text and control edges in the heroes met AA.
  Every `pnpm verify:full` check passed (656 tests with database cases).
- Ride home offers Free ride and the three most recently saved or edited
  workouts, with recent Community workouts for a new rider. Recovery appears
  first when a checkpoint exists and gets the filled action. Recent rides open
  the review from the whole row, with independent Strava actions. A Chromium
  fixture checked hover, keyboard focus, navigation and the separate Strava tab
  in both themes at 390, 768 and 1280 px, plus the existing upload dialog.
  `pnpm verify` passed with 626 tests on disposable PostgreSQL and zero skips.
- The setup guide reflects trainer pairing on this device, FTP in Profile
  and a Strava connection. The FTP, Strava, Trainer and Done pages open from
  the guide with a focused bar. FTP saves through the existing Profile API.
- Authenticated Chromium checked returning, partial, new and unsaved states
  and all four setup steps. Simulated Bluetooth verified setup and Free ride
  pairing, the remembered trainer hint and unsupported-browser guidance.
  FTP validation, saving and reopening the value, Skip, Close and reduced
  motion were exercised. A local Strava stub verified OAuth cancellation,
  connection persistence and return to Done. Strava row states used seeded
  records.
- Open: physical trainer pairing, live Strava OAuth and upload.

### Workouts and public library (`LIB-001`, `LIB-CATALOG-001`)

- Built-in workouts use one sentence on cards, detail pages and copies
  (2026-12-20). Saved and Community Notes remain. The migration checks full
  text against 123 historical catalog values, including copies without a slug.
  Tested on disposable PostgreSQL 17: exact copies shorten, edited text and
  notes stay, a second run changes nothing.

- Workout detail (2026-12-20). Chromium checked library, saved and Community
  pages in both themes at 320, 390, 768, 1024, 1280 and 1440 px. Click, tap
  and keyboard selection worked without the stepper. `pnpm test:ui` passed
  all 17 tests and `pnpm verify` passed with 625 tests and 45 database skips.

- Foundation and threshold catalog data is grouped by category (2026-12-14).
  The serialized catalog matched byte for byte before and after the split.
  `pnpm verify --fast` and `pnpm verify` passed. Both ran 571 tests with
  27 database cases skipped. The full gate also verified the bundle and
  simulator exclusion.

- Deleting a saved workout asks for confirmation from both its card and detail page.
- New workout, Edit and Customize open the shared creator. Template and recent
  workouts open with an editable prescription. Save and ride opens the saved
  workout's start chooser.
- Local verification (2026-12-13) passed typecheck, lint, dead-code checks, unit
  tests (505 passed, 31 database cases skipped), bundle-only build and
  disposable PostgreSQL tests (545 passed). The additive creator migration
  ran in a dedicated schema of the local acceptance database.
- Chromium built and reopened the benchmark in light and dark at 390, 768 and
  1280 px with 14 editor actions. The sheet clearance test passed at 390×844
  and 360×740 with the keyboard closed and with a simulated visual viewport
  resize. Browser runs covered Save and ride, legacy editing and Block timer,
  built-in Customize, and Community publishing, Customize and direct copy.
- Open: touchscreen and physical trainer acceptance on a real device.

### Community workouts (`COMMUNITY-001`)

- The Community tab fetches 100 cards per request and keeps all cards in
  memory for filtering and sorting. Authenticated Chromium found the oldest
  of 305 workouts at 360 px. My workouts made no card requests. Anonymous
  access returned 401 and an invalid cursor returned 400.

- Owners can make saved workouts public or private. Others can browse and
  save an independent copy. Requests are idempotent per viewer and request key.
  Changing visibility preserves the workout’s content revision and edited date.
- Open: production acceptance for the updated path.

### Sessions, creator and outcomes (`SESSION-001`)

- Workouts save the nested tree and canonical flat blocks together. The editor
  derives a one-level tree from legacy rows or stale structure data. Cadence,
  cue, explicit ramps, free ride and fixed resistance travel through ride
  copies. Ride and Block timer show the coaching fields from the active block.
- Recorded outcomes keep their measurements and display existing result notes.
  The Block timer auto-advances from one Start and saves from its final screen.

- Block timer (2026-12-05): Chromium at 320, 390 and 1440 px covered Z5 to Z1,
  light and dark themes, pause and reload, BPM, cycling watts,
  and saved completion. Tests (620 passed, 45 database cases skipped), lint,
  and build passed. Build migrations ran on disposable local PostgreSQL.
- Known: Live countdown is browser-local, restores paused, does not sync across
  devices and records no telemetry. A first visit renders once in UTC before the
  `tempo-tz` cookie refresh; the request zone is applied after the browser reports it.
- Open: Block timer sound and wake lock on a real phone.

### My activities (`ACTIVITY-001`)

- Local start dates matched on Home, history and review across midnight in
  Los Angeles and Oslo. Arrow keys move one reading and Shift moves about a
  minute. Chromium verified touch, retry after a 503, focus and long titles
  at 320, 390 and 1280 px. On a synthetic two-hour recording, median cursor
  update time fell from 1.10 to 0.10 ms and p95 from 1.40 to 0.20 ms.

- History, Home and review show Ride recordings and Block timer results.
  Before retiring hidden imports and hand logs, the migration marks older
  rides whose stored execution identifies them as Tempo recordings.
  Ride review retains telemetry and the workouts ridden.

### Strava (`STRAVA-001`, `STRAVA-002`)

- New Strava drafts open with “🚴 rode with temporide.app”.
  Ride metrics follow without repeating workout titles.
  The signed-out homepage invites beta testers. `pnpm verify:full` passed
  on 2026-12-23 with 853 database-enabled suite tests, 23 browser tests
  and 41 desktop tests. No live Strava upload.

- Connect in Settings or from a saved ride. New OAuth requests use
  `activity:write`. The TCX upload polls for completion and links duplicates.
- Disconnect removes the connection and attempts provider revocation. Posted
  rides stay in My activities. A refused
  refresh removes the connection and asks the athlete to reconnect when the
  failed token is still current. An in-flight refresh preserves newer credentials
  saved by a reconnect. PostgreSQL tests cover both outcomes with a stub provider.
- Open: live OAuth and upload, provider revocation, desktop handoff, and whether
  Strava shows the TCX altitude stream as elevation.
- Open (owner, manual): the old Strava webhook subscription is still registered
  at Strava and must be deleted by the owner; the app no longer handles webhooks.

### Indoor ride (`RIDE-001`, `RIDE-ENT-001`)

- Ride setup (2026-12-20). Both entries use Devices, Screen and Route on one
  page. Route defaults first and remembered Data still applies. The steps are a
  centered card with the workout, or the free ride's name, under it. Free ride
  sets its trainer mode with the screen, and routes are painted rows.
  The workout profile in setup names the watts of short interval sets. Free rides
  now use the same header, night palette and full width as workout rides. The Screen
  step says the view can change during the ride. Chromium fixtures checked 320, 390, 768, 1024 and 1440 px.
  `pnpm verify`, UI and recovery acceptance and `pnpm sim:ride` passed. Simulated
  devices only.
- Course view (2026-12-19). On desktop the scene reaches both sides and the bottom
  of the window. ERG, the stepper, Previous, Skip, Pause and Finish share one row
  above it, and the profile chart floats over it. The strip listing workouts and
  free riding is gone from every ride screen. Chromium fixtures checked six sizes
  from 768 to 1920 px, with a controllable trainer, for workout and free rides.
- Ride header (2026-12-19). One row from 320 to 1920 px; controls that don't fit
  move into a menu, with View, the workout button and Devices last. Coaching
  text no longer shows on the ride screen. Chromium fixtures checked 14 widths
  for workout and free rides. `pnpm sim:ride` passed all 37
  checks on this change.
- Ride start (2026-12-19). With a trainer connected, Start waits for its first
  watts before the ride and its clock begin. A silent trainer offers Reconnect
  while waiting, and **Start anyway** skips the wait. Without a trainer the ride
  starts at once. Simulated devices only; a physical trainer remains open.
- Ride controls (2026-12-19). Free riding puts trainer mode before Devices.
  Both rides show the current view and open Settings, with the keyboard shortcuts, from the header.
  Authenticated Chromium checked simulated devices, long names, all five widths
  (390, 768, 1024, 1440 and 1920 px), full screen, recovery and saving.
  `pnpm test:ui` passed all 8 tests and `pnpm sim:ride` passed all 41 checks.
  Every `pnpm verify:full` check passed (656 tests with database cases). Physical
  trainers and live YouTube playback remain unverified.

- Center groups live watts, block navigation and optional averages separately.
  Display preferences persist per browser. Missing FTP and paused live power
  stay neutral. Workout details, the creator, ride charts and activity review
  share the five FTP bands. Historical activity colors use the current profile
  FTP because no ride-time FTP snapshot is available.

- Web Bluetooth FTMS/Cycling Power/HR/CSC with ERG records at 1 Hz from
  notifications and keeps gaps for missing telemetry. Orphaned recordings can
  be saved as activities.
- Crash recovery (local, 2026-12-14) keeps the first recorded second and
  then requests a checkpoint every five seconds in IndexedDB, with an additional disk
  copy in the desktop app. It can restore paused, save what was recorded,
  or discard after confirmation. Chromium fixtures at 390 and 1440 px verified
  offline checkpoints, abrupt renderer crash, cross-tab exclusion, failed
  save and retry, and confirmed discard from Ride and the unsaved-rides notice.
  The desktop-width fixture began a workout mid-ride and recovered to that
  workout. Both fixtures waited for twelve periodic writes and crashed four
  seconds after the last write. Installed-app crash recovery remains open.
- Bluetooth reconnect replaces the browser's notification session so the
  current ride resumes heart rate and power recording. Simulated disconnects
  cover heart rate, FTMS and Cycling Power and retain the gap in each recording.
  Reselecting a device while the old subscription is closing also has
  regression coverage. `pnpm test` passed 634 tests with 48 DB-only skips.
  Lint, typecheck and `pnpm build` against disposable PostgreSQL passed.
  Physical reconnect testing is open.
- Every ride runs on a chosen route (Lakeside Loop, Riverside Flats, World Tour or Drammen);
  distance, speed and elevation come from measured power through the bike
  model (hidden 75 kg rider plus 9 kg bike), trainer speed only without power,
  and the saved activity, TCX and Strava carry the same totals. Replay tests
  cover steady power, ERG low speed, dropouts and both routes.
- Free ride and workout switching (candidate, 2026-12-06): one recording is a
  list of contiguous segments (workout or free). `/athlete/ride/free` starts
  with No ERG, ERG at a set power, or Incline. Start workout picks a planned-today or
  saved bike workout mid-ride, and Switch replaces the workout in progress; End
  workout (or the last block ending) keeps riding free. The recording spans the
  whole ride from start to finish. Checkpoints are recording v2; v1
  checkpoints upgrade on load, and free rides use `tempo-ride-v2-<userId>-free`.
  `tests/ride-segments.test.ts` covers the transitions. Chromium against the
  disposable database rode free → workout → free → save and workout → End
  workout → back → reload/resume → save, and Switch (cancel keeps the workout).
  `pnpm test` passed 645 and skipped 48; typecheck, lint, the dead-code check
  and `pnpm build` passed. No trainer: ERG commands unverified.
- Free ride trainer modes (2026-12-11, local). Setup and the active ride offer
  No ERG, ERG and Incline. The grade starts at 0% and steps by 0.5% from −5% to
  20%. Checkpoints and browser preferences retain mode and grade. Historical
  checkpoints upgrade from the ERG flag. Workout ERG overrides incline;
  turning ERG off reapplies a remembered incline. FTMS simulations cover
  signed grade encoding, deduplication and reconnect replay. Authenticated
  Chromium checked setup and an active Free ride without devices at 390 and
  1440 px. The Ride UI fixture also checked the unavailable trainer controls
  and accepted a save whose returned session differed from the client target.
  `pnpm test` passed 767 with 54 skipped. `pnpm test:ui`, lint, typecheck
  and `pnpm exec next build` passed. The Next build ran directly to avoid
  applying the pending activity migration. Physical incline testing remains open.
- Saved multi-workout rides appear once in My activities. The qualifying
  workout ridden longest supplies the title and the other qualifying
  workouts link to the same recording. Review shows traces and ridden blocks,
  including free-ride spans. Strava uploads one TCX with timed laps.
- Bluetooth notice: the Start workout chooser, ride setup and Devices dialog explain
  why Bluetooth can't work per browser/OS. Electron 45 on Linux scanned nearby
  BLE devices; no trainer was in range. Chrome on Linux lists a Tacx Flux in
  the trainer chooser now that name-prefix filters sit next to service filters.
- Ride device setup (candidate, 2026-12-06): workout rides and Free ride show
  pairing and **Start without devices** in the setup screen. The active ride
  shows connected roles in the header and opens **Devices** for full names and
  pairing controls. Course power and heart-rate values are 4px larger.
  Authenticated Chromium against disposable PostgreSQL checked both entry
  points, the unsupported-browser skip path, and simulated devices at 320,
  390 and 1440px. `pnpm test:ui` passed both viewports, including chooser
  fallback success and failure, keyboard focus, skipping, resume and save.
  `pnpm test` passed 648 and skipped 48 DB-only cases. Typecheck, lint, the
  dead-code check and `pnpm build` passed. Physical pairing remains unverified
  for this change.
- Entertainment (key V) offers the animated course and YouTube. Riders at
  desktop widths bring a video via the Send to Tempo bookmark, drag and
  drop, paste, or `tempo-ride://video`. Playback requires a per-account terms
  agreement and a video eligibility check. Phones offer the course. A stubbed
  Data API and a simulated trainer covered local verification.
- Open: physical trainer acceptance (discovery, reconnect, ERG, FTMS Free Ride,
  wake lock), installed desktop checks,
  a real `YOUTUBE_API_KEY` (waits for terms, privacy and branding), real drag,
  the bookmark in a real bookmarks bar, iOS Safari and YouTube logo attribution.

### Desktop app (`DESKTOP-001`)

- The website pins downloads to
  [desktop 0.5.2](https://github.com/ErikSteLarsen/glowing-couscous/releases/tag/desktop-v0.5.2),
  built with Electron 45.6.1. The app blocks idle sleep during an active ride,
  including when minimized, and releases the blocker when the ride ends.
  The desktop unit suite passed all 37 tests. Physical trainer and actual
  sleep and wake acceptance remain open.
- The app opens the site in its own window and defers update reminders during
  a ride or Block timer. Google sign-in and Strava linking open the system
  browser and return an encrypted receipt. Linux AppImage checks for that flow
  used a simulated release and local provider fixtures.
- Linux deep links work from AppImage and .deb. Desktop ride backups are
  scoped per origin. Published downloads are pinned to
  `desktop-v<RIDE_DESKTOP_VERSION>`.
- Desktop apps before 0.5.0 open Google in the system browser with no hand-off,
  so Auth.js finds no state cookie and shows `error=Configuration` (seen in
  production from 0.2.2 on 2026-12-06). These apps have no update check. The site
  reads `window.tempoDesktop.version` and, below 0.5.0, shows an update note
  in place of Google sign-in, sign-up, Connect Google and the Google
  confirmation for account deletion. `pnpm test` (676, 0 failed), lint and the
  bundle-only `next build --webpack` passed. No browser check yet.
- Open: live Google and Strava handoff, macOS and Windows installation and deep
  links, browser launch into the installed app, Go-menu keys, and physical
  Bluetooth pairing. After the internal rename the app may ask for one more
  sign-in on macOS or Linux with a keyring. macOS keeps the old app until the
  user removes it. GitHub downloads require repository access. A public
  installer host can use `NEXT_PUBLIC_TEMPO_RIDE_DOWNLOAD_URL`.

## Platform and tooling

- On 2026-12-23, Node 26.13.1 and pnpm 10.34.10 passed `pnpm verify` and
  `pnpm verify:full` (769 tests with PostgreSQL, 23 browser and recovery
  checks, 41 desktop tests). Electron 45.8.2 packaged for Linux (unpacked).
  Retested the same day after merging main (PR #110-#114), on the same Node and
  pnpm: `pnpm verify:full` passed with no skips (859 tests with PostgreSQL, 23
  browser and recovery checks, 43 desktop tests), and Electron 45.8.2 started
  headless on Linux. The first full run stopped when `next build` was killed with
  SIGKILL (cause not found; no out-of-memory kill logged); three builds alone and
  the full rerun passed. Packaging was not repeated, and `realtime/` (pnpm
  10.26.0) was neither changed nor checked.

- Next.js 16.5.3, Auth.js 5.0.0-beta.32, Prisma 7.10.1, React 19.3.1,
  Tailwind 4.3.5; Node 26.x and the pinned pnpm version. Production builds
  use Turbopack, the Next.js 16 default (`next build` has no bundler flag).
- `pnpm build` deploys migrations before building. `test:db` validates the
  disposable target and pins every child datasource variable to it.
- Knip has explicit entrypoints; the dead-code gate covers files, dependencies
  and import resolution. Full Knip lists unused exports for case-by-case review.
- The Prisma 7 configuration keeps a scoped `effect` override for
  GHSA-7589-6fvf-x4pw. Prisma ships the fixed deepmerge-ts version.
- node-postgres 8 can emit a concurrent-query deprecation warning for Prisma
  relation queries. Keep this in the driver compatibility checks before
  upgrading to node-postgres 9.
- The root audit is clean. The desktop audit flags GHSA-rwwr-mcmf-whxp
  in the packaging tools. Installed `plist` 3.1.0 only parses XML and lacks
  the affected binary parser. Version 5 removes the default export used by
  `@electron/universal`. Recheck when updating electron-builder. The desktop
  `pnpm-workspace.yaml` overrides electron-builder 26's packaging tools and
  drops `node-gyp` and `electron-winstaller`; restore them before adding a
  native module or a Squirrel target. On 2026-12-07 the Linux and unpacked
  macOS app files matched the previous build, and the Windows installer built
  under Wine.

## Release gates

- Only `main` deploys on Vercel (`vercel.json`).
- The retired training columns are removed by
  `20261214130000_drop_retired_training_columns`. Local PostgreSQL verification
  covered the full migration chain, ride preservation, receipt replays, and zero
  Prisma drift. `pnpm verify` passed with 603 tests, including database tests.
  The migration-bearing `pnpm build` also passed on disposable PostgreSQL.
- Desktop 0.5.2 awaits live provider and device acceptance
  ([task](tasks/2026-11-30-desktop-updates-oauth.md)).
