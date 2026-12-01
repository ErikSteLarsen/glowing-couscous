# Current status

Last verified locally on **2026-12-01**. Source code and tests are authoritative.
This is the current snapshot; ownership is in [WORK-INDEX.md](WORK-INDEX.md),
contracts in [ARCHITECTURE.md](../../ARCHITECTURE.md), and repeatable checks in
[VERIFICATION.md](../VERIFICATION.md).

## Verification

- Community sharing (2026-12-01, branch `t3/public-shared-plans`). Training
  plans and saved workouts can be made public; making a plan public lists and
  shares its saved workouts. Workouts and Training plans have Community tabs
  where other athletes view and save independent copies. Visibility changes and
  plan edits take a per-owner advisory lock, and publishing refuses workouts the
  owner didn't confirm. `pnpm test:db` passed (729), and lint, typecheck, the
  dead-code check and the build passed; the build applied
  `20261201170000_public_sharing` to the local dev database. One earlier run hit
  the known disposable-schema flake in `athlete-session-adjustment-service`,
  which passed on rerun. Local Chromium at 1280 and 390 px checked the
  make-public dialog, the blocked Make private, and a second account's
  Community tabs, plan copy and workout copy. Production (2026-12-01, deploy
  `99dfe03` on glowing-couscous-delta.vercel.app): two temporary accounts
  verified the make-public dialog listing both workouts, publishing, the
  viewer's Community plan and workout tabs (author shown as "QA B."), and Save a
  copy into My plans and My workouts; both accounts were then deleted through
  account deletion.

- Community copy retries (2026-12-01, branch `t3/community-copy-retry`). Save a
  copy sends a per-item request key; `CommunityCopyRequest` (migration
  `20261201180000_community_copy_request`) records it in the copy's
  transaction, so a retry or concurrent double submit returns the first copy.
  Pending keys persist in localStorage per plan or workout, so a reload or the
  detail page retries with the same key; a key clears only when its copy is
  confirmed, and copied workouts stay "Saved" on the page. Replaying a copy the
  viewer deleted returns 410 once, then allows a new copy.

- Admin usage (2026-12-01, local branch `admin-usage-stats`). `/admin` shows
  aggregate registrations, unique successful sign-ins, and saved completions
  from five minutes, with Monday-start weeks in the request time zone. Sign-in
  history starts when deployed. `pnpm test` passed (641 passed, 42 skipped),
  `pnpm test:db` passed (724), and lint, the dead-code check, and the build
  passed. The build applied `20261201160000_user_last_sign_in` in a disposable
  schema. Chromium at 1440 and 390 px checked the counts, anonymous and
  non-admin access, and the Feedback section. Failed sign-ins and session
  refreshes left the timestamp alone. Live provider and production checks
  remain open.

- Small-group testing candidate (2026-12-01, branch `t3/friction-fixes-release`).
  The integrated review fixes validate Google linking against the current session,
  revoke recovery links on email change, and check admin access against the current
  account email. Calendar Undo is single-use and restores the workout without its
  former share links. Totals-only imports can be deleted, and paired workouts
  recover their original date and plan. `pnpm test` passed with 641 passed and 41
  skipped. `pnpm test:db` passed all 723 tests. Lint, typecheck, the dead-code check,
  and the build passed. The build applied `20261201150000_session_removal_undo`
  on the disposable audit database. Local browser checks covered Calendar Undo and
  the block timer return path at 1440 px, and invalid duration persistence, a
  corrected workout save, and the email-change form at 390 px. Undo is offered
  from Calendar's workout actions. History totals can still count a legacy import
  with missing load as zero. Live Google, recovery email,
  and Strava checks remain open. The candidate awaits release approval.
- Workout detail restructure (2026-12-01, branch `t3/restructure-workout-detail`).
  `WorkoutDetail` (public library and saved workouts) now runs chart, stat
  tiles (no longer collapsible, tags hidden), Blocks beside Time in zone from
  `xl`, then How to ride it. Key efforts are labelled on the chart and drawn as
  larger block rows with %FTP and an FTP bar; the selected-block readout shows
  watts, %FTP and duration large. Checked as Mara (local dev DB, FTP 325 W) on
  Long Bobbin, Four-Minute Ridge and a saved workout at 1440 px light and dark
  and 390 px light. A Sol review found ranges shown as one midpoint value, power
  rows losing %FTP beside heart-rate blocks, and narrow labels that could
  overlap; all fixed. `pnpm lint`, `pnpm test` (612 pass, 0 fail) and
  `pnpm build` passed.
- Equal-height Home week cards (2026-12-01, branch `t3/equal-height-week-cards`).
  Day cards in a row now stretch to the tallest card and pin Add to the bottom,
  so past rest days without Add line up. Checked as Mara (local dev DB) at 1440,
  1024 and 390 px, including a simulated three-workout day; the phone day picker
  is unchanged. `pnpm lint`, `pnpm test` (611 pass, 0 fail) and `pnpm build` passed.
- Friends readiness (2026-12-01, branch `t3/friends-production-readiness`).
  `/privacy` (linked from every auth screen) and Google sign-in are live;
  Google OAuth is published ("In production") with only basic scopes. Google
  never joins an existing account by email: a password account adds it from
  Profile → Account → Connect Google, and Google sign-in with a taken email
  shows that hint. Sign-in and sign-up limits are durable (`AuthRateLimit`).
  Both workers accept `CRON_SECRET` over GET and run from daily Vercel Cron
  (Hobby plan). `instrumentation.ts` logs server errors with the route
  template and allowlisted error fields only. In-app Send feedback feeds
  `/admin` (New, Triaged, Resolved) for `ADMIN_EMAILS`; sign-up refuses those
  addresses. `pnpm admin:set-password` replaces email reset until a Resend
  domain exists. The `/design/*` previews are gone. Bug fixes: single-value
  HRmax targets no longer show low above high, relative pace from 0% leaves
  the slow end open, import and inbox times use the viewer's zone, the
  activity search debounce keeps a newer sport and is dropped by Clear search
  and sport, and weekly plans are unique (migration
  `20261201120000_unique_weekly_plan` locks Plan and Session while it folds
  duplicates into the oldest plan; checked on seeded duplicates). Gates:
  typecheck, lint, dead code, `pnpm test` (610 passed, 33 skipped),
  `pnpm test:db` (683 passed), `pnpm build` on a fresh local schema, and a
  Chromium smoke test at 390 and 1440 px (sign-up, Home, Calendar, Workouts,
  Ride, Settings, Profile, Privacy, feedback, admin access and triage, admin
  email sign-up refused, filter clear). An independent Sol review found four
  blockers (admin email squatting, email-based Google linking, non-atomic
  link cleanup, share tokens in error logs); all are fixed or designed out.
  Connect Google first failed live: Auth.js looked up the session's string
  `sub` on the integer User.id; `auth.ts` now wraps `getUser`, covered by an
  end-to-end callback test (`tests/auth-google-link.test.mjs`). Erik then
  linked Google and signed in with it on production. Sign-in limits were
  raised to 30 per client and email per 15 minutes after a lockout.
  Open: desktop-app Google sign-in by a real user, the first live cron runs,
  the 0–0% pace hint in the builder, password reset email (needs a domain).
- Staged coach rollout (2026-12-01). Vercel deployed the compatible app at
  `e9ce797` before Neon removed the old schema at `b500fdb`. The removal
  preserved all 6 accounts, 25 athlete sessions, and 6 activities. Both
  migrations completed and the temporary triggers were removed. Production
  credential sign-in, Home, Workouts, Calendar, Ride, Settings, Download,
  and the signed-out front-page redirect passed. The account-deletion API
  retired the demo account and revoked its session. Neon confirmed 5 accounts,
  22 sessions, and 6 activities after demo retirement. The pre-removal
  snapshot `snap-royal-dew-b2ghkk45` expires on 2026-12-08 at 12:00 UTC.
  The same local build passed a seeded HTTP rehearsal on both schema
  versions, and deleting a former coach during the compatible stage
  preserved a late legacy assignment. Typecheck, lint, dead-code checks,
  unit tests (604 passed, 29 skipped), database tests (673 passed), and a
  fresh migration-bearing build passed.

- Cleanup at `6f416e6` removes the coach role, unused code, three legacy
  redirects, and the demo sign-in hint. The coach migration passed on a fresh
  schema and on pre-change seed data. The seeded check retained all 6 accounts,
  147 athlete-owned sessions, and 112 activities. The migration converted both
  coach accounts to `ATHLETE`. The migration retains author IDs for account
  erasure. The seeded migration check and six deletion acceptance tests passed,
  including redaction of a retained assignment and its public share. The
  integrated branch passed typecheck, lint,
  `pnpm check:deadcode`, `pnpm test` (604 passed, 29 skipped), `pnpm test:db`
  (673 passed), and `pnpm build` on an isolated local schema. Full Knip reports
  three pre-existing unused exports. Local Chromium loaded Home, Workouts,
  Calendar, Ride, Settings, and Download at 390 and 1440 px after sign-in. It
  saved a workout and a three-workout plan to Calendar at 1440 px and opened
  the Strava settings dialog. Live Strava was outside this check. The
  independent review identified the erasure gap and the production cutover
  risk. The staged rollout above addresses both.

- Hardening pass (2026-11-30, branch `t3/hardening-integration`). Seven
  parallel lanes fixed bugs without changing features. Security: credential
  sessions bind to the password version read at sign-in; cross-site API
  writes get 403 in `proxy.ts` (compared with the browser-addressed host);
  auth, account-deletion and webhook bodies are size-limited before parsing;
  HSTS, frame, nosniff, referrer and permissions headers; generic Strava
  error messages. Data: multi-date saves are atomic, event edits guard races,
  narrower Home and history queries, indexes on `Template.ownerId` and
  `Session.templateId`. Strava: refresh-lease and webhook-receipt races,
  private activities refused before streams, string `"false"`
  deauthorization honored, 5 MiB uploads accepted. Ride: cancelled GATT
  connections close, cadence clears after 3 s without crank data, recovery
  copies survive storage failures, desktop pairing-dialog failures decline
  (needs a desktop release). Domain: repeated-midnight day starts, swim fixed
  pace shows `/100 m`, corrupt drafts skipped, training load uses the
  athlete's day. Route IDs above 2^31-1 return 400. Not merged, pending a
  product decision: refusing share links for completed sessions without a
  planned baseline. Open: Strava webhook sender authentication, durable
  sign-in throttling, coach request accept/reject race, duplicate weekly
  plans, obsolete webhook receipts retrying, refresh error after a racing
  reconnect, HRmax target rounding (`172–171 bpm`). Gates: typecheck, lint,
  dead code, `pnpm test` (682 passed, 29 skipped), `pnpm test:db` (751
  passed), `pnpm build` on local `tempo_dev`, and a Chromium smoke test at
  390 and 1440 px (sign-up, sign-in/out, calendar workout and plan, Home,
  ride, settings). An independent Sol review found no blockers; its findings
  were fixed or listed above.

- Power-based ride distance and route elevation (2026-11-30, branch
  `t3/accurate-indoor-distance-elevation`). Every ride runs on a chosen route
  (Lakeside Loop or Riverside Flats, picked on the setup screen next to Data,
  Route or YouTube); the recorder turns measured power into distance, speed
  and elevation with the bike model, so ERG gearing and speed dropouts no
  longer shorten rides. The course view follows the recorder. Saved activities,
  TCX and the Strava dialog carry the same totals and a "estimated from your
  power" label; older rides and checkpoints keep trainer distance. Elevation gain
  is summed over exactly the points the TCX carries, and distance stops at the
  import limit, so the saved totals equal the file. `pnpm test` (692 pass after rebasing on the hardening pass),
  `pnpm lint` and `pnpm build` pass; replay tests cover steady power, ERG low
  speed, dropouts, no-power fallback, both routes, downsampled long rides and
  TCX totals. Sol review findings fixed. The model assumes a hidden 75 kg rider plus 9 kg bike. Strava upload settings
  are unchanged (GPS-free TCX); whether Strava displays our altitude stream as
  elevation is unverified until a live test upload. Browser checks remain.
- Desktop update reminders and OAuth (2026-11-30, branch
  `t3/desktop-updates-oauth`). Version 0.5.0 checks GitHub for a newer
  installer, offers per-system steps, and remembers a 24-hour deferral or
  a skipped version. Automatic prompts wait until the user leaves a ride or
  block timer. Google sign-in and Strava linking open the system browser and
  return an encrypted receipt to the desktop session. Independent Sol review
  and the Linux AppImage checks covered the reminder, installer URL, deferral,
  skip across restarts, Google sign-in with verified PKCE, and linking Strava
  to the signed-in account.
  Chromium completed both ordinary website OAuth flows. These checks used a
  simulated release and local provider fixtures. `pnpm test` (662 passed,
  24 skipped), lint, build, desktop tests (35), and Linux packaging passed.
  Live providers, macOS and Windows device checks, release publication, and
  the production deployment remain open. Existing Strava connections grant
  activity access.

- Strava post text (2026-11-30). The draft leads with hard efforts
  (`4 × 4 min: 312, 305, 298, 301 W`), followed by `Avg 204 W, NP 235 W, TSS 72`
  and `HR 139 avg, 168 max`. If the recorded efforts cannot be matched to the
  plan, the draft shows planned durations without watts. Missing metrics are
  omitted. The Strava tests cover max-only heart rate and check the exact
  three-line draft in the multipart upload. `pnpm test` passed (659 passed,
  24 skipped), as did `pnpm lint` and `pnpm build` on local disposable
  PostgreSQL `tempo_acceptance`. Live Strava delivery remains unverified.

- Desktop app renamed and made the website in a window (2026-11-30, branch
  `t3/desktop-app`, not released). The desktop app is "TempoBuilder"
  (installers `TempoBuilder-*`, version 0.4.0) and the website calls it "the
  desktop app"; the `tempo-ride://` scheme, app ID, `Tempo Ride` data folder,
  session partition and `tempo-ride.desktop` are unchanged. A plain launch and
  the start page open the site's Home with the full navigation; Go → Back,
  Forward and Home (browser keys, mouse buttons, macOS swipes) never return to
  the local start page. The ride's "Can't open this ride" state, a dead end in
  the chrome-less ride route, now has a Back link, names the signed-in email
  and offers Sign out; `.page-back` stays in flow on full-bleed pages. Checked
  in Electron 45 from source against local dev (signed-out link → sign-in →
  ride, launch → Home, Start workout in the app, a link handed to the running
  app landing on the error state) and in Chromium (chooser, app-not-opened
  help, error state, download page). The packaged 0.4.0 AppImage opened Home;
  Back/Forward/Home keys are unit-tested only. `pnpm test` (659), lint,
  typecheck, dead code, build, desktop `node --test` (26) and
  `pnpm dist:linux` passed. The site links to release `desktop-v0.4.0`, so the
  tag must be published before this merges. Pre-release verification: a fresh
  GPT 6.2 Sol review (no P0/P1; its P2/P3 findings fixed: sign-out keeps the
  ride as callback, Back/Forward skip the start page in either direction,
  AppImage registration honours `XDG_DATA_HOME`, update and Gatekeeper copy);
  a sandboxed end-to-end run of the packaged AppImage (first run, sign-in,
  site navigation, `xdg-open` tempo-ride:// hand-off, error path, Sign out and
  return, page history, Connections) passed; a sandboxed 0.2.2 → 0.4.0 Linux
  upgrade kept settings, sign-in, ride backups and the link handler; a browser
  regression pass over every desktop-app page passed. The block timer's "Can't
  open this workout" got the same back link and account line. Open risks: the
  internal app name changed from "Tempo Ride", so on macOS (and Linux with a
  keyring) the app may ask for one more sign-in after upgrading; macOS keeps
  the old app until it is trashed; there is no auto-updater; Go-menu keys were
  not exercised in a running app; Google sign-in and Strava linking don't work
  inside the app (pre-existing).

- Bluetooth notice and desktop picker (2026-11-30, branch
  `t3/bluetooth-notice`, not released). When Bluetooth can't work, the Start
  workout chooser and the ride's Connections dialog say why in one line and give
  the fix (`lib/ride/bluetooth-support.ts`, `components/BluetoothNotice.tsx`):
  Linux Chrome/Chromium/Edge/Opera/Vivaldi flag, Brave settings, Firefox,
  Safari, iPhone/iPad, insecure page, and a fallback "can't work in this
  browser". Brave with the API present gets a caution, since its setting only
  refuses once Connect is tried. `NotFoundError: ... globally disabled` (Brave's
  setting or Chromium's kill switch) is no longer treated as a cancelled
  chooser. The Connections dialog says Bluetooth looks unavailable when
  `getAvailability()` is false, and keeps one live region mounted. In the desktop picker, `[hidden]` now beats
  `.hint`, the dialog has a fixed size (Hyprland floats it), and after 12 s with
  no match it says to wake the trainer and disconnect it from other devices.
  Flagless Chromium 155 showed the Linux notice; spoofed user agents showed the
  others. Electron 45 on this Linux laptop scanned and listed nearby BLE
  devices; no trainer was in range, so trainer discovery is unverified.
  `pnpm test` (658 passed), lint, typecheck, dead code, build and desktop
  `node --test` (24) passed.

- My activities and shared add paths (2026-11-26, branch
  `t3/picker-share-move-activities`). Activity is now My activities, with
  source tabs (All, Recorded here, Imported, Logged by hand) and counts, instant
  search and sport, month groups and a source pill per card. New nullable
  `Activity.recordedWith` (migration `20261126120000_activity_recorded_with`):
  Ride uploads send `recorder: 'ride'`, the guided player's Mark as done sends
  `via: 'live'`; older activities are not backfilled. The training plan editor
  picks workouts with the Calendar's workout browser (`PlanWorkoutDialog`), a
  newly saved workout offers Add to Calendar, athletes add a shared workout
  through a My workouts copy and the Calendar dialog (`action: 'library'`), and
  Move workout uses the shared dialog frame. `pnpm test`, `pnpm test:db`, lint,
  dead code and build passed; Chromium at 1440 and 390 px covered each flow.

- Calendar add flows (2026-11-26, branch `t3/calendar-workout-plan-flows`, not
  released). Add workout and Add training plan are dialogs over the Calendar
  (`?place=workout|template`). Add workout offers every saved workout and the
  whole public library (bike, run, swim) with search, focus, sport, profiles,
  TSS and IF; only the day is needed, start time and extra days sit under More
  options. Add training plan goes Plan → Dates (start week, 1–12 weeks,
  built-in choices) → Review. The server now accepts 1–12 whole Monday weeks
  for built-in and personal plans (built-in weeks repeat; one calendar month
  is still accepted for personal plans). The Calendar ⋯ menu no longer repeats
  plans; library Schedule, My workouts and Training plans buttons are "Add to
  Calendar" and open the same dialogs (the old `/athlete/library/<slug>/schedule`
  URL redirects). One placement adds at most 150 workouts (plan rows are looked
  up once per week, 20 s transaction). Calendar shortcuts are off while a
  dialog is open; closing replaces the history entry and returns to the page
  that opened the dialog (`back=`: Home, Workouts with its filters, a workout,
  Training plans). Home's days from today on each have an Add; Plan a workout
  picks tomorrow once today is done. Repeats on a day are allowed and not
  warned about. `pnpm test` (648 passed), `pnpm test:db` (706 passed),
  types, lint and dead code passed. Chromium on a local dev server at 1440 and
  390 px: a fresh account added a public workout and a 4-week built-in plan;
  the demo athlete browsed saved and library workouts and plans.

- Workouts controls and shared filters (2026-11-26, branch
  `t3/workouts-shared-filters`). Both tabs share one URL-backed query
  (`useCollectionQuery`), one toolbar (`CollectionControls`) and one filter
  function (`filterCollection`). One page sport (default Bike, plus Other for
  saved non-library sports) sits in a ghost chooser beside the Workouts title
  and drives both lists and tab counts. New workout is at the right end of the
  search row on both tabs; on phones Filters and New workout are icon buttons
  on that row. Workout cards carry a tinted sport badge. My workouts' Sport
  filter group is gone and its Name sort now sorts by name. `pnpm test`, lint,
  types, dead code and build passed. Chromium (local demo athlete) at 1440 and
  390 px, dark theme: sport switching, URL, counts, reload, shared search
  across tabs and the New workout menu worked with no overflow or page errors.
  After review: Clear search and Clear filters touch only the active tab's
  filters, leaving My workouts closes the guided form (late results are
  dropped), a workout built from the library tab lands in My workouts on its
  sport, and the saved-workout detail Back keeps its sport. The coach fallback
  library no longer has a Sport filter (coach routes redirect today). Light
  theme was not checked in the browser.

- TempoBuilder rename (2026-11-26, released to `main` after the Home week day
  picker, Start workout and Training trends work). Wattonaut becomes
  TempoBuilder in names, docs, identifiers, files and dev env vars (`TEMPOBUILDER_URL`, `TEMPOBUILDER_TEST_DATABASE_URL`,
  `TEMPOBUILDER_SHARP_MODULE`); the download URL still reads both older names.
  The Strava OAuth cookies are renamed (10-minute lifetime). Erik picked the
  two-tone wordmark: lowercase, "tempo" 600 in the text color and "builder" 500
  in the mark's ground blue (`.brand-name-accent`), monogram "tb"; `build.py`
  regenerated the brand kit, share image and icons. `pnpm test` (643 passed,
  23 skipped), desktop tests (24), lint, types, dead code and build passed;
  Chromium at 1440 and 390 px in light and dark showed the sign-in header
  with no page errors.

- Home week day picker (2026-11-26). On phones, This week shows seven day
  chips with a dot per workout and only the selected day's workouts; today is
  selected on load, so there is no sideways scrolling. From `md` up, day
  columns are top-aligned and size to their own content. Owner:
  `components/HomeWeekDays.tsx`. `pnpm test` (643), lint, types and build
  passed; Chromium checked the demo athlete's Home at 390, 1024 and 1440 px,
  including switching days, 44 px chips at 320 px and light theme.
- Home Start workout (2026-11-26). The Home header has a primary Start
  workout link to Workouts (full width on phones); Today's Start workout
  chooser (named "Start workout: <title>") and Details are ghost buttons;
  Details stays secondary when the session can't be started. `pnpm test`
  (643), lint, types and build passed; Chromium at 1440 and 390 px checked
  the header link reaching Workouts and the ghost Start opening the chooser
  for a planned session.

- Mobile bottom navigation removed (2026-11-26). The hamburger drawer is the
  only mobile navigation; it already lists Home, Calendar, Workouts, Training
  plans, Activity (now also active on Import) and Events. The old coach bottom
  links were dead because `proxy.ts` redirects `/coach` to `/athlete`.
  `getMobileNavigation`, `--mobile-nav-clearance` and `--mobile-nav-height`
  are gone; Workouts' sticky editor actions, the Profile save bar and toasts
  sit at the viewport bottom with safe-area padding. Home no longer has a
  header Events button. `pnpm test` (643), lint, types, dead code
  and build passed; Chromium at 390 px checked Home, the drawer, Events and the
  Profile save bar.

- Wattonaut rename, second pass (2026-11-26). d75739f is in production. This
  pass renames internal names: `components/wattonaut/`, CSS classes and DOM
  IDs, design preview routes, TypeScript and desktop identifiers, the package
  name, and the dev env vars `WATTONAUT_URL`, `WATTONAUT_TEST_DATABASE_URL` and
  `WATTONAUT_SHARP_MODULE`. `NEXT_PUBLIC_WATTONAUT_RIDE_DOWNLOAD_URL` replaces
  the Tempo name, which is still read. Downloaded ride files are now named
  `wattonaut-ride-*`. ARCHITECTURE rule 16 lists the persisted names that stay.

- Wattonaut rename (2026-11-25). The product name, mark, icons, share image and
  desktop shell say Wattonaut; `brand/kit` owns the logo. `tempo-ride://`, the
  desktop app ID, installer names, storage keys and Strava external IDs keep
  their old names, and the desktop app keeps the `Tempo Ride` data folder. On the
  combination with the multi-sport library: `pnpm test:db` (693), desktop tests
  (24), lint, types, dead code, build and Chromium at 1280 and 390 px passed.
  Desktop installers were not built, and published downloads are still Tempo
  Ride 0.3.0. Entries below use the old name. Production deployment remains.

- Combined release branch `release/2026-11-26` (2026-11-26): `main` (d75739f)
  + Wattonaut rename (695721a) + Start workout chooser and Block timer
  + started-workout flow from `ride-entertainment` (96d547c). The merge keeps
  the redesigned chooser and timer, moves the started-workout service to
  catalog lineage and the swim start refusal from `rideNow`, and ports that
  database test. `pnpm test:db` (700 passed), lint, types, dead code and build
  passed; Chromium at 390 and 1440 px started a library workout, finished it
  in the Block timer and found it in the Calendar as Unplanned, and opened the
  ride screen, with no page or server errors. No new migrations.

- Start workout chooser redesign (2026-11-26, local branch
  `start-workout-dialog`, on top of `wattonaut-everywhere`). Icon rows with short
  hints, details in a disclosure, and a device-based **Recommended** option for
  bikes (browser with Bluetooth, else desktop app, else Block timer). Follow
  along is renamed **Block timer**. `pnpm test` (638 passed, 21 skipped), lint,
  `tsc --noEmit` and build passed. Chromium at 1440, 390 and 320 px in light
  and dark had no overflow or page errors for the Bluetooth, no-Bluetooth and
  phone cases; keyboard focus return, the app retry help and Change workout
  mode were checked. Bluetooth and OS were simulated in the browser.
  The Block timer now runs the whole workout from one Start and moves into
  the next block by itself (full-bleed page, bottom controls, beeps, optional
  spoken cues, screen wake lock). After that change: `pnpm test` (641 passed,
  21 skipped), lint, types and build passed; Chromium at 390×844, 375×667,
  320×568 and 1440×900 in light and dark had no overflow or page errors, and a
  fast-forwarded clock confirmed auto-advance, catch-up, paused reload and the
  finish. `pnpm test:ui` fails at the Ride fixture's "Advanced options" step on
  this branch and on its unchanged base, before reaching the Live checks, so
  the updated Live acceptance steps are unverified there. Not checked: sound and
  wake lock on a real phone. Follow-up: beeps are softer and off by default,
  vibration was removed, and zone-only blocks show Olympiatoppen I-1–I-5
  heart-rate ranges from the maximum heart rate. Demo HR targets now use
  Olympiatoppen HRmax zones and Mara has a 190 bpm maximum heart rate.

- Multi-sport public library, plan copies and lineage (2026-11-25). The library
  holds bike, run and swim workouts, opens on bike, and states and changes sport
  in its results heading. Runs offer Follow along only; swims have no start.
  Built-in plan workouts are public workouts with the same slug. Customize makes
  an editable copy of a workout or plan; copies keep their source slugs in
  `Session` and `Template` columns (additive migration). Local checks passed:
  `pnpm test:db` (693), lint, types, dead code and build. Chromium as a fresh
  athlete at 1440, 390 and 320 px had no overflow or page errors, and three
  first-time-user passes (bike only, triathlete, phone runner) had no blockers.
  Known limits: saved and planned swims keep distances only in block notes, and
  personal plans with public workouts need this parser (not readable after a
  rollback). Production deployment remains.

- Built-in triathlon weeks (2026-11-25). Training plans and Calendar offer
  Essentials, Build and High Volume with selectable interval sets, recovery
  days and endurance alternatives. Applying a plan creates versioned workout
  copies for one Monday-starting week. Chromium as a fresh Athlete at 1440,
  390 and 320 px verified discovery, previews, default and explicit dates,
  applying selected alternatives and Calendar reload. The temporary account
  was removed. `pnpm test` passed (562 passed, 18 database cases skipped),
  `pnpm test:db` passed (615 passed), and `pnpm lint`, `pnpm check:deadcode`,
  `pnpm build`, the PostgreSQL routine check and authenticated HTTP acceptance
  passed. The build and acceptance used disposable local `tempo_acceptance`.
  Physical phone and production deployment remain unverified.
- Ride entertainment (`RIDE-ENT-001`, 2026-11-24; desktop fixes
  released as Tempo Ride 0.3.0).
  The active ride has an **Entertainment** toggle (key V) with two views.
  YouTube (desktop widths only) has no in-app search: the rider browses
  YouTube itself and brings a video in with the Send to Tempo bookmark (a
  small `/athlete/ride/send` window that hands it to the ride tab over a
  BroadcastChannel), drag and drop, Ctrl/Cmd+V or a `tempo-ride://video` link
  to the Tempo Ride app; each video gets a made-for-kids check (1 Data API unit) before the
  youtube-nocookie player plays it beside the stats. Phones get Ride a course
  only (stick-figure rider, speed from power and gradient).
  `pnpm exec tsc --noEmit -p .`, `pnpm lint`, `pnpm test` (618 passed, 17
  database cases skipped) and desktop tests (31 passed). Headless Chromium
  with a simulated FTMS trainer and a local Data API stub (never the real
  API or youtube.com pages): send window with and without a ride tab, the
  real bookmark code run against a faked YouTube page (pauses, opens the send
  window, ride plays at the video position), synthetic drop and paste while
  watching and with entertainment off, made-for-kids card, non-video drop,
  1440×900 and 1100×800, and 402×874 showing the course with no YouTube tab.
  Earlier checks (ride pause pausing the video, dialogs hiding the player,
  course physics) still apply. Review fixes (same day): the bookmark carries a
  per-browser send key (`tempo.ride.sendKey`) in the URL fragment (never sent
  to the server or kept through sign-in) and a send window without it asks
  before sending; the send window survives sign-in (then asks once); delivery is
  offer → available → addressed play → ack, so one ride tab plays; Open
  YouTube opens its own window; paste and drop are ignored under a modal
  dialog and stray drops never navigate; a restored video is checked again;
  the bookmark opens the window before pausing, sends an explicit 0 and none
  for live.
  Desktop fixes (same day): the app's embedded YouTube window is removed
  (Google can refuse sign-in there); the rider's own browser and
  `tempo-ride://video` replace it. The player is driven by messages, with no
  YouTube script in the ride page and a 15 s deadline. Apps at 0.2.2 and
  earlier get an update notice instead of a blank player. `pnpm test` 627
  passed (17 skipped), desktop 24 passed (YouTube window tests removed), lint,
  types and build passed. Headless Electron 45 and the packaged Linux app each
  passed 11 checks against the real youtube-nocookie player (Data API stubbed,
  simulated trainer): link hand-off, pause/resume with ride and dialog, no
  remote script, blocked player. Headless Chromium passed 5 (bookmark page
  after sign-in, app link, send to ride tab, old-app notice and card).
  Not verified: a real `YOUTUBE_API_KEY`, a real drag, the bookmark in a real
  bookmarks bar, OS link prompts, Windows and macOS packages, iOS Safari, and
  YouTube's logo attribution.

- YouTube terms, privacy notice and logo (2026-11-25, local branch
  `ride-entertainment`). First video per account and browser asks for agreement
  before any lookup or embed; the picker ends with YouTube's logo, terms and an
  inline privacy notice. `pnpm test` 626 passed (17 skipped; earlier runs failed intermittently in `tests/athlete-calendar.test.ts`, cause unknown), types, lint and
  build passed; headless Chromium 6 notice and 12 player checks passed (stubbed Data API, real player; the Tempo Ride app simulated).
  The player is controlled by YouTube's documented IFrame Player API script in
  browsers (the undocumented messages of 0.3.0 are gone). In the Tempo Ride app
  that script would run next to the recording bridge, so the player there has
  YouTube's own controls only. The lookup limit is per server instance.
  Same day: entertainment is a header menu with a direct way back to data and
  a confirmation when a video plays or a course is under way; the player fills
  the space left; profile blocks show their effort when it fits. 23 headless
  Chromium checks passed (real player, stubbed Data API, simulated trainer),
  with the menu clear of the player at eight window sizes.
  Starting unplanned workouts (same day, local, not deployed): nothing enters
  the Calendar until a result is saved; unsaved work is recoverable from Home,
  Ride and Activity; Finish offers Keep riding, Discard and Finish and save;
  week totals keep unplanned work apart. A persona test plus 11 headless
  Chromium checks with a simulated trainer.
  Data screen (same day): Now, This block and Workout columns with More data
  inside them, profile filling the window, block lengths on the profile, and
  recorded lines that stop at skipped time. Max HR, IF and distance are no
  longer on the desktop data screen.

- Post to Strava (2026-11-23, local). Workout pages for saved activities with
  recorded data show **Post to Strava** (preview sheet with editable title and
  description, chart PNG from `next/og`, Download image) and a .tcx download in
  the ⋯ menu; the ride summary offers the same sheet beside **Open workout**.
  Migration `20261123120000_activity_strava_post` applied to `tempo_ride_focus`.
  Checked end to end against a local stub Strava API (never strava.com) with a
  fake connection: read-only scopes open the Reconnect step (connect URL now
  requests `activity:write` and returns to the activity), upload with polling
  stored the Strava id and the page then shows **Posted to Strava · View on
  Strava**, re-posting is a no-op, a duplicate links to the existing activity,
  Strava-imported activities offer no post (409). Real Strava OAuth and upload
  are not verified. `pnpm exec tsc --noEmit -p .`, `pnpm lint` and `pnpm test`
  (580 passed, 17 database cases skipped) passed; `pnpm build` was not run.
  Also fixed: TCX files with `Sport="Biking"` imported as Other.

- Strava posting (2026-11-24). Tempo requests `activity:write` on connect.
  Reconnect now forces Strava’s consent screen, and polling has a shared time
  limit so a pending upload can be resumed. Authenticated HTTP on a disposable
  local database with a Strava stub verified the consent redirects, return
  after cancellation, saved trainer telemetry in the TCX, and one upload
  across pending and completed retries. `pnpm test` (582 passed, 17 skipped),
  `pnpm lint`, and `pnpm build` passed. The combined checkout with
  `ride-entertainment` at `928e160` also passed the HTTP check, build, lint,
  app tests (624 passed, 17 skipped), and desktop tests (34 passed). Live
  Strava OAuth and upload remain open.

- Indoor ride Focus candidate (2026-11-23, local redesign branch). The active
  view prioritizes three-second power, cadence, and current-interval average
  power and heart rate. The interval countdown and next step sit above the
  compact workout profile. Workout totals are available in the ride summary.
  `pnpm test` passed (560 passed, 17 database cases skipped). `pnpm lint` and
  `pnpm build` passed. The build used the isolated local `tempo_ride_focus`
  PostgreSQL database. T3 browser checked the authenticated ride at 1440×900
  and 390×844, without devices and with simulated FTMS telemetry. Verified
  power, cadence, interval average reset on skip, ERG toggle, pause and resume,
  reload recovery, and finish and save. Both test sessions had saved activities
  in PostgreSQL. Physical Bluetooth acceptance and design feedback remain open.

- The athlete workspace calls saved weekly schedules **Training plans** across
  navigation, Calendar, editing, and shared-workout intake. Existing URLs and
  data formats are preserved. `pnpm test` (560 passed, 17 database cases skipped),
  `pnpm lint`, and `pnpm typecheck` passed.

- App-wide copy pass (2026-11-23). User-facing text in `app/`, `components/`
  and `lib/` (including service and API errors the UI shows) follows the new
  **Voice and terms** glossary in [DESIGN.md](../../DESIGN.md): workout /
  planned workout / activity / result / routine / step, "Mark as done",
  "unsaved changes … only on this device". The athlete Templates page is
  labelled **Routines** (route unchanged) and the BIKING label reads Cycling.
  Workout catalog prose, stored formats, URLs and enums are unchanged.
  `pnpm lint`, `pnpm typecheck`, `pnpm test` (560 passed, 17 database cases
  skipped), `pnpm test:ui` (2 passed) and `pnpm test:db` (612 passed) passed;
  `pnpm build` was not run. Chromium on `tempo_dev` as Mara at 1440px and
  390px: builder draft notice after edit and reload (then discarded), session
  pages (planned and recorded), Home, Calendar, Activity, Import, Settings,
  Profile, Routines, download, login, signup and forgot password; no
  horizontal scroll. The seeded "Recorded ride repro" session shows
  "Activity not found." under Recorded data; that load failure predates this
  pass (only its wording changed).

- Workout builder redesign (2026-11-23). The builder is profile-first: the
  shared `WorkoutProfile` is the selectable canvas, steps are one-line rows with
  repeated sets folded into a × N row, and one step editor (side panel from
  `lg`, inline below) shows duration and intensity with the rest under More
  options. `pnpm lint`, `pnpm typecheck`, `pnpm check:deadcode`, `pnpm test`
  (560 passed, 16 database cases skipped; one whole-file runner failure passed
  on rerun), `pnpm test:ui` (2 passed), `pnpm test:db` (612 passed) and
  `pnpm build` (local `tempo_acceptance`, no pending migrations) passed.
  Chromium on `tempo_dev` as Mara: at 1440×900 a 4-row and a 6-row workout
  fit without page scrolling (before: 1264px tall); 390px and 320px have no
  horizontal scroll; both themes. Checked: create from scratch with a
  5 × (3m Z5 + 2m Z1) set and save, reopen and edit via the profile, keyboard,
  pointer and handle-drag reordering, set and step removal, undo, Day-After
  Reset customization, draft restore, and the session adjustment editor at
  1440px and 390px (cancelled). The test workout was deleted.

- Workspace display unification (2026-11-23). Workouts uses the shared page
  header. Surfaces, headings, compact metric pairs, notices, empty states,
  passive badges, and session/activity row text reuse the shared owners in
  [DESIGN.md](../../DESIGN.md). `pnpm lint`, `pnpm typecheck`,
  `pnpm test` (540 passed, 17 database cases skipped),
  `pnpm check:deadcode`, and `pnpm build` passed. The build used local
  `tempo_acceptance` with no pending migrations. Agent-browser compared Home,
  Calendar, Workouts, Activity, Events, Templates, Import, Profile, and Settings
  on `tempo_dev` as Mara at 1440px and 390px in dark and light themes.
  Calendar's compact load totals also rendered on demand. Coach pages remain
  behind the existing proxy redirect and were covered by automated checks.

- Interactive controls (2026-11-23). `pnpm lint`, `pnpm typecheck`,
  `pnpm test` (540 passed, 17 database cases skipped), `pnpm test:ui`
  (2 passed), and `pnpm build` passed. `pnpm test:db` passed all 592 tests
  on rerun after a whole-file runner failure. The build used local
  `tempo_acceptance` with no pending migrations. Chromium as Mara on
  `tempo_dev` covered Workouts tab keys, Library search and filter URLs,
  Activity name and sport filters and manual form, Calendar menu keys and
  placement search, and Template discard at 1440px and 390px in both themes.
  Temporary templates and events were saved and deleted. Additional checks
  covered the workout editor menu, draft popover, Home summary, workout chooser,
  and Settings Strava dialog. Headless Chromium reported `(hover: none)`.
  Connected Strava inbox actions and redirected coach pages were outside
  authenticated browser coverage.

- Shared workout profile and session layout (2026-11-23). `pnpm lint`,
  `pnpm typecheck`, `pnpm test` (546 passed, 17 database cases skipped),
  `pnpm test:db` (598 passed), `pnpm test:ui` (2 passed) and
  `pnpm check:deadcode` passed. `pnpm build` was not run. Chromium on a local
  dev server against `tempo_dev`, signed in as Mara, checked at 1440px, 390px
  and 320px in both themes: a scheduled catalog bike session with repeated sets
  (then removed), a planned bike session with a repeated block, a completed
  session, the skipped state, the adjustment editor at full width, the library
  detail profile with step selection, Live with the current step outlined, and
  the comparison dialog. The header Log completion link scrolls to the card and
  focuses the note in both layouts. No page scrolled horizontally. The builder
  preview was seen only inside the session adjustment editor.

- Clickable control feedback (2026-11-23). `pnpm lint`, `pnpm typecheck`,
  `pnpm test` (540 passed, 17 database cases skipped), `pnpm test:ui`
  (2 passed), and `pnpm build` passed. The build used local
  `tempo_acceptance` with no pending migrations. Chromium on the local dev
  server verified pointer and hover colors in both themes using the seeded
  Athlete account. The spot checks covered buttons, tabs, cards, navigation at
  desktop and 390px, disclosures, a native select and file picker, and SDK
  dialog, menu and switch controls. Disabled Clear filters, Save changes and
  Restart workout kept their resting colors and showed the disabled cursor.
  RideClient's FTP links and disabled Skip icon, and the SettingsClient
  disclosure, were fixed after the merge. An automated pass on the merged code
  found every visible clickable on Home, Workouts, Settings, Activity and
  Calendar with the right cursor (pointer, or not-allowed when disabled).
  Headless Chromium reports `(hover: none)`, so Tailwind `hover:` styles never
  apply there; hover checks must unwrap `@media (hover: hover)` rules or run
  headed.

- Athlete Workouts tabs (2026-11-21). `pnpm typecheck`, `pnpm lint`, and
  `pnpm test` passed (538 passed, 17 database cases skipped). `pnpm test:db`
  passed all 590 tests against the disposable local database. `pnpm build`
  passed against local `tempo_dev` with no pending migrations. Chromium at 1440px
  and 390px covered both tab defaults, keyboard selection, browser Back,
  search and filter URLs, the legacy redirect, catalog detail and schedule,
  the Ride browse link, and Templates in the mobile drawer. Customize from the
  card and detail opened a prefilled draft. Closing it clean created no row,
  recovery restored local edits over the prefill, and Save created one owned
  workout. Test workouts were deleted. The coach route still redirects
  through the existing proxy, so the coach editor itself was outside browser
  coverage.

- UI simplicity pass P1–P17 (2026-11-21): one shared **Start workout** chooser
  (`components/WorkoutStartChooser.tsx`, options in `lib/workout-start.ts`)
  replaces every direct start on Home, session detail, Library detail, Ride home
  and the Live header; per-page simplifications moved secondary actions into ⋯,
  Filters, Connections, Advanced options and More details. `pnpm typecheck`,
  `pnpm lint`, `pnpm test` (532 passed, 17 skipped) and `pnpm build` passed on the
  integrated branch. Every changed screen was browser-checked as Mara at 1440 and
  390 by its implementer, and an integrated Chromium sweep loaded all athlete
  pages and routed the chooser's Follow along to Live. Not verified: physical
  Bluetooth pairing/ERG, desktop-app handoff on each OS (simulated), and live
  Strava connect/import (no local credentials).

- Demo login on 2026-11-21 passed against the existing local `tempo_dev`
  database after its PostgreSQL container was restarted. The advertised Mara
  credentials created an Athlete session through Auth.js and `/athlete`
  returned HTTP 200. No reseeding was needed.
- Production demo login on 2026-11-21 initially returned `CredentialsSignin`.
  The advertised account was missing. The live signup endpoint created it as a
  self-coached Athlete, and an HTTP check verified the Auth.js session and
  authenticated `/athlete` response. No deployment or database seeding was needed.
- `pnpm test:db`: **455 tests passed, zero skips**, using the disposable local
  PostgreSQL database. Tests use isolated schemas and synthetic records.
- `pnpm test:ui`: **2 Chromium component checks passed**, at 390px and 1440px.
  These cover SDK switch keyboard/disabled states, comparison selection, dialog
  focus containment/return, Escape, pending deletion, error retention and retry.
- `pnpm typecheck`, `pnpm check:deadcode` and `pnpm build` passed. The latest
  production build targeted the disposable `tempo_acceptance` database.
- `pnpm lint` passes with zero warnings. Signed-out share actions use router
  navigation to login/setup; a local production Chromium check confirmed the
  login handoff keeps the share `callbackUrl` without a document reload. The
  roleless `/setup` handoff was not browser-checked. Sign-out, sign-out-everywhere
  and account deletion intentionally reload through `loadSignedOutDocument` in
  `lib/client-recovery-cleanup.ts`. The Node DEP0205 warning remains.
- Local production HTTP acceptance passed credentials sign-in, roleless setup,
  same-role retry, JWT refresh and role boundaries after the Next/Auth.js update.
  Its temporary account was deleted. No production deployment or push occurred.
- Independent reviewers checked deleted-file callers, canonical persistence,
  datasource isolation and valid JSON client/response contracts. These checks
  do not certify the full authenticated browser journey or physical devices.

### Tempo Ride desktop shell

- On 2026-11-20, the standalone desktop install, all six Node tests, JavaScript
  syntax checks, and release workflow lint passed. An unpacked Linux build
  contained the shell, preload scripts, and bundled start and Bluetooth UI.
- Repo checks passed on the same branch. `pnpm test` passed 413 tests with seven
  database cases skipped. `pnpm lint`, `pnpm check:deadcode`, and `pnpm build`
  passed. The build used a disposable local PostgreSQL database.
- The Windows cross-build reached NSIS and stopped because Wine is unavailable
  on this host. Open acceptance includes the Windows and macOS installers, tag
  release, GUI, OS-level deep links, and the ride page with physical Bluetooth
  devices.

## Current implementation

- Tempo prioritizes self-directed personal training in the Athlete workspace.
  Coach pages redirect, while coach APIs retain their own authorization.
- WorkoutBuilder is the canonical authoring interface. Duplicate unmounted
  editors, their exclusive helpers and abandoned discovery UI were removed.
  Routed design previews and the active drag-and-drop dependencies remain.
- Canonical block persistence owns writes across athlete corrections and coach
  planner/library/training plans. Legacy integer targets round consistently;
  exact decimal strings, snapshots, repetitions and skipped state survive.
- Zod schemas validate unknown JSON at seven session/plan service entry points.
  Eleven routes no longer cast arbitrary objects to typed drafts. Malformed
  shapes return 400 before database access; semantic validation and ownership
  remain service-owned. Transport schemas do not coerce or invent defaults.
- UI SDK owns settings switches, session-removal alert dialogs, comparison
  selection and Strava inbox filters, retaining Tempo's tokens and explicit
  mutation controls. See [integration guidance](../UI-SDK.md).
- Personal sessions support completion, correction, rescheduling, removal,
  Skip and Plan again with ownership/status checks. Planner supports optional
  start times and warns about repeated placement of a source on selected dates.
- Training plans groups saved workouts into weekly schedules. `Template.routineJson`
  owns authoring; the schema still retains legacy columns/relations restored by
  a later migration. Public links publish workout definitions. An Athlete may
  explicitly save one into their library and a one-entry Monday training plan.
- The mounted Import workspace accepts recorded FIT/TCX/GPX files up to 20 MB,
  previews before saving and persists normalized measurement series and optional
  laps for review. Raw uploads and GPS coordinates are not persisted. Older
  5 MB summary-only upload endpoints remain separate compatibility paths.
- Imported running workout interpretation is implemented: opt-in file analysis,
  measured segments/pooled pace, leased processing and correction. Model output
  is bounded by calculated evidence. Strava-derived records are excluded.
- Strava OAuth/inbox/webhook recovery is optional and owner-scoped; importing
  requires explicit review. Manual activities, event links, sanitized sharing,
  Profile targets, draft recovery and account deletion retain their owners.

## Maintenance tooling and dependencies

- Next.js/ESLint config 16.4.6, Auth.js 5.0.0-beta.32, Prisma pair 6.19.3,
  React/DOM 19.3.1, Tailwind pair 4.3.5 and compatible dependency updates passed
  the checks above. Removed unused bcryptjs type stubs and autoprefixer.
- Node >=24 and the pinned pnpm version are declared. Build/test/type commands
  generate Prisma explicitly; the unreliable schema-text cache was deleted.
- `test:db` validates the local disposable target and sets all child datasource
  variables to it. Seven runner safety tests include rejected targets, secret
  redaction and explicit/derived child-environment probes.
- Knip has explicit script/acceptance/UI-fixture entrypoints. The dead-code gate
  passes files, dependencies and import resolution. Full Knip also lists unused
  exports for case-by-case review; they were not blindly removed.
- `pnpm audit` reports **no known vulnerabilities** (down from 75). A scoped
  `pnpm-workspace.yaml` override moves `@prisma/config`'s deepmerge-ts from 7.1.5
  to 8.0.2 (GHSA-ggr8-5vv4-36mx), matching Prisma 7's own pin. Config loading,
  validation, generation and the DB suite were rechecked. Remove the override
  when upgrading to Prisma 7.

- Indoor bike rides (`RIDE-001`, 2026-11-20): BLE regressions cover standard
  and legacy FTMS packets, control acknowledgements and reconnect, zero-watt
  coasting, cadence decay, and CSC wheel event rollover. The recorder uses
  Bluetooth notifications and elapsed deltas for 1 Hz samples, preserves
  fractional active time through pauses, and records gaps when the renderer
  receives no telemetry. Checkpoint tests cover v1 recovery, desktop keys,
  session matching, and three hours of recording through upload conversion.
  Uploads retain the device copy until the server confirms the planned session.
- Ride reliability verification on the shared checkout: `pnpm test` passed
  465 tests with seven database cases skipped. `pnpm test:db` passed 507 tests
  with zero skips. `pnpm lint`, `pnpm typecheck`, and `pnpm build` passed.
  The build used local disposable PostgreSQL `tempo_acceptance`.
  `pnpm --dir desktop test` passed all eight Node tests.

- Public library (`LIB-CATALOG-001`) is the read-only tab on Athlete Workouts.
  The 91 built-in bike workouts retain URL-synced filters, %FTP metrics, detailed
  profiles, Ride now, and Schedule. Customize starts an unsaved draft in the
  owned workout editor. The old library index redirects with its filters, and
  the chrome-less Ride home links to the new tab.

- Planned cycling load (2026-11-20) uses one power calculation for catalog and
  session TSS. All 91 catalog workouts match their converted session blocks.
  PostgreSQL acceptance verifies both Schedule and Ride now through session,
  planner, calendar, Ride hub, Home totals, and projected training load.
  `pnpm test` passed 473 tests with eight database cases skipped.
  `pnpm test:db` passed 516 tests with zero skips. `pnpm lint`,
  `pnpm typecheck`, and `pnpm build` passed. The build used the local
  disposable `tempo_acceptance` database.

## Shipped log (2026-11-21)

- Tempo Ride 0.2.2: remembered site, direct launch, per-origin backups (see below).
- Ride save: the finish screen and the saved Activity share one power-load
  calculation (`lib/measured-power-load.ts`), so a powered ride without heart
  rate no longer saves 0 TSS. Imports with neither power nor heart rate save
  `tss: null` (unknown, not zero). Rides upload their real finish time, and
  `completedAt` is the finish (or start + duration), so a ride across midnight
  counts on its finishing day. `pnpm test` 485 passed, 8 skipped;
  `pnpm test:db` 528 passed; lint and typecheck passed. No live ride was
  recorded against a trainer.
- Recorded outcomes keep their data: on a completed session whose outcome
  came from a recording or import (any source other than `manual-actual` or
  `manual-planned`), the completion service only updates the note. Rebuilding
  from edited blocks and "Mark planned again" return 409, and the page points to
  Import for deletion. A database regression test covers a 25-minute ride on a
  60-minute plan, and it was checked in a local browser before and after.
  `pnpm test` 486 passed; `pnpm test:db` 530 passed.
- Ride checkpoints are per user (`tempo-ride-v2-<userId>-<sessionId>`), so
  another account on the same browser or desktop app no longer sees them. Old
  v1 checkpoints appear only after `GET /api/athlete/ride-checkpoints` confirms
  that the session is the rider's own. Rides whose session was deleted, skipped
  or completed show Download backup and Discard on Ride home and on the
  "Ride unavailable" page. These orphaned rides can also be saved with **Save
  as activity**. That uploads the normal ride payload without `plannedSessionId`
  through the existing import path, which creates a completed `activity-import`
  session. The import fingerprint makes retries and double clicks return the
  same activity. Checked in a local browser: a 20-minute ride at 220 W saved
  26 TSS with its real finish time. `pnpm test` 499 passed; `pnpm test:db` 551
  passed.
- Write races: a planned edit (session adjustment and planner edit) claims the
  validated row (status, `updatedAt`, no Activity) inside its transaction and
  returns 409 if a ride or completion committed first. Ride now is serialized
  per athlete + workout + day with `pg_advisory_xact_lock`. Library Schedule
  requires a client `requestKey` stored in `PlacementRequest`, and retries
  replay the original result. No migration. Completion, actual correction and
  "Mark planned again" use the same claim, which also checks the outcome
  source. A ride attaching to a planned session claims it too.
  `tests/athlete-completion-race.test.ts` runs five DB races; four failed before
  the fix. `pnpm test` 494 passed; `pnpm test:db` 546 passed.
- Planner reads only the activity summary fields and skips the unused week
  query. Riders without FTP see the %FTP target (for example "40–50 % FTP")
  instead of "Free ride", with a link to `/profile#training-metrics`.
- Combined verification: `pnpm test` 494 passed; `pnpm test:db` 541 passed;
  lint and typecheck passed. A local browser smoke test passed: Ride now twice
  reused one session, the targets-only ride showed %FTP, the checkpoint was
  saved under the v2 key and listed on Ride home, and library Schedule returned
  201.
- Deployed and confirmed live on Vercel: e3dfe88 (ride save), 31b0120
  (recorded outcomes), 265b48c (per-user checkpoints, write races, planner,
  %FTP). The production checkpoint endpoint returns 401 when signed out. The
  demo test session made during deep-link verification was removed.
- Back navigation is unified (DESIGN.md "Back navigation"): top-level pages
  have none. Every detail page has one `BackLink`, top-left above the title,
  showing "← <Destination>". It resolves through `resolveBackTarget` in
  `lib/app-navigation.ts`, which uses an allowlisted `from=` origin or else the
  page's parent and never `router.back()`. The ride page uses the compact form.
  Checked in a local browser at 390 and 1440 px across origins and deep links.
  The coach athlete page has unit tests only, because coach routes redirect.
  `pnpm test` 505 passed.
- Calendar and Planner are one page at `/athlete/calendar`. The default shows
  the week or month with prev/Today/next, **Add workout** and a ⋯ More menu
  (Week/Month, Show load totals (off by default, cookie), Apply a routine,
  Events, Import an activity). Each session card has a ⋯ menu with Open, Move
  to… and Remove…. Add workout opens the existing placement desk
  (`?place=workout|template`) with "← Calendar" and Done. Start time is under
  Advanced. `/athlete/planner?date&source` redirects to the same state, the
  Planner nav entries are gone, and `from=planner` returns to Calendar. Routine
  apply now treats day-cadence routines as one week; before, this was rejected
  by the server on both old pages. There is still no whole-month routine
  option. Checked in a local browser at 390 and 1440 px: add, start time,
  routine, move, remove and the redirect. Drag-and-drop with mouse or touch and
  a real 409 double submit were not exercised. `pnpm test` 509 passed;
  `pnpm test:db` 561 passed.
- Add workout and Apply a routine use a short single-column flow
  (`CalendarPlacement.tsx`, rules in `lib/calendar-placement.ts`). Pick the
  workout or routine; pick when (date chip plus "Add more dates", or for
  routines One week / Whole month, the only ranges the server accepts); start
  time under Advanced; one confirm button ("Add to Tue 24 Nov", "Apply to
  December"). The athlete flow no longer uses PlannerDesk; coach still does.
  The repeated-placement warning covers the starting month and the next one.
- The desktop sidebar has only the top-right Hide menu control. The icon-rail
  collapse mode, its bottom button, the stored mode and the pre-paint script
  were removed.
- `next-env.d.ts` is untracked and gitignored, because `next dev` rewrites it;
  `pnpm typecheck` and `next build` regenerate it. A persistent local preview
  runs from the main checkout at http://localhost:3100 against `tempo_dev`
  (log in `.preview/dev.log`).
- Home is a compact overview (DESIGN.md "Home overview"). At 1440×900 the
  whole page fits without scrolling: a compact Today card with Start workout
  and Details, Coming up (next 3), This week, and three summary tiles
  (Training trends, Weekly volume, Last activity) with sparklines. Each tile
  opens `HomeSummaryDialog` with the full chart and details. The missed
  workouts row and its unused overdue query are removed. `pnpm test:db` 590
  passed.
- Workouts' two tabs share one `WorkoutCard` grid and `CollectionToolbar`;
  Activity uses the same compact cards in a responsive grid. Workout drafts
  show as an "N unsaved draft(s)" chip with a popover on the tabs row, plus an
  inline restore prompt in the editor. Drafts identical to the saved workout
  are dropped on load. Profile keeps its inline draft notice. On phones the
  drafts chip wraps below the tabs. The coach Workouts page also renders the
  new cards and was not browser-checked.
- The light theme is light: `:root[data-workspace-theme="light"]` in
  `app/globals.css` overrides every night-palette token. Checked in a local
  browser across Home (with dialog), Calendar, Workouts, Activity, Library,
  session, Templates, Events, Import, Profile, Settings and phone Home. Dark
  mode is unchanged; Ride stays dark by design.
- Tempo Ride downloads (2026-11-23): a public `/download` page detects the OS
  and recommends its installers, with install steps and the other systems below.
  It is linked from the Start workout chooser (under Open in Tempo Ride), the
  ride page's no-Bluetooth notice, the install fallback, Settings, and a
  Desktop app link in the sign-in header (hidden inside Tempo Ride, where the
  page says the app is already in use). Mid-workout links open a new tab. On a Mac,
  Chromium's `userAgentData` chip hint narrows the choice to one `.dmg`; Safari
  and Firefox show both, Apple silicon first, with a how-to-check note. Links
  are pinned to `desktop-v<RIDE_DESKTOP_VERSION>` instead of `releases/latest`,
  and a test keeps that constant equal to `desktop/package.json`. Checked in a
  local browser on Linux, simulated Intel Chrome Mac, Safari Mac, Android and
  390px phone width, plus the Settings card. The repository is private, so
  signed-out visitors still get 404 from GitHub until it is made public or
  `NEXT_PUBLIC_TEMPO_RIDE_DOWNLOAD_URL` points at public hosting.
- Values never split across lines (2026-11-23): durations ("1h\u00A030m"),
  number-unit pairs (TSS, W, bpm, rpm, km, m, /km, min ago) and display dates
  ("Tue\u00A024\u00A0Nov") use non-breaking spaces in the shared formatters and
  in display strings across app/ and components/. Dot-separated meta lines
  attach each "·" to the item before it, so a line breaks only after a dot.
  Stored text (plan names, generated workout copy, catalog step text) keeps
  normal spaces. Calendar cards reserve the menu gap only beside the title,
  and show time and sport on one line, then duration, distance and load on the
  next. A text-node scan found no breakable unit or date on Home, Calendar
  (week and month), Workouts, Library, Activity, Events, Templates, Import,
  Profile and Ride home; workout descriptions are prose and wrap normally.
  `pnpm test` 540 and `pnpm test:db` 592 passed; lint and typecheck passed.
- Builder whole-row drag (2026-11-23): step and set rows drag from anywhere on
  the row, not only the handle (mouse after 6px, touch after a hold).
  Buttons, fields, the open editor and steps inside a set are excluded; a set
  drags from its header. Checked in a local browser: a row dragged by its
  name moved two places, a click still selected, a set step did not drag, the
  set header moved the set, and pressing ⋯ opened its menu. Touch was not
  tested on a device.

## Remaining risks and acceptance gates

- Live Strava OAuth/delivery, retry, update/privacy/delete/deauthorization and
  provider-side account deletion need acceptance against the live provider.
- Resend password-reset email and optional Google OAuth need configured live
  acceptance. Auth.js provider-discovery outages previously redirected to its
  error page; that failure mode was not reverified after the update.
- Imported interpretation needs scheduler/live-model and full authenticated
  browser acceptance. The worker secret/schedule remains an operational gate;
  opportunistic after-response work is not guaranteed delivery.
- Before broad signup: public privacy/support information, server-side signup
  abuse controls and live-provider deletion acceptance remain open. Backup
  erasure and cross-device draft deletion are not implied by account deletion.
- Shared workout-to-routine intake uses two service saves. A failed routine save
  can leave its recipient-owned library copy; this flow is not atomic.
- "Today" and week bounds follow the browser time zone (`tempo-tz` cookie,
  `lib/user-time.ts`) on Home, Calendar, Ride home, session detail, planners,
  events and activity logging. Coach-only services and the training-load
  completion day for activities without a source offset still use the server
  zone. A first visit renders once in UTC before the cookie refresh.
- Live countdown/progress is browser-local guidance, restores paused, does not
  sync across devices and does not record sensor telemetry or auto-completion.
- Linux deep links (2026-11-20): the AppImage registers `tempo-ride://` on first
  launch and `xdg-open` launched it with a link on Hyprland; the .deb rewrites
  its desktop Exec to `/usr/bin/tempo-ride` because xdg-open cannot parse the
  quoted `/opt/Tempo Ride` path. Windows/macOS link handoff and an in-browser
  click into the installed app remain unverified.
- Ride sign-in return (2026-11-21): logged-out visits to `/athlete/ride` and
  `/athlete/ride/<id>` now go to `/login?callbackUrl=…`, and login, signup and
  setup return there, so a deep link into a signed-out desktop app still opens
  its workout. Deployed in 85fdee6 and verified on 2026-11-21 with the
  released 0.2.1 AppImage against production on Hyprland. Cold start with a
  ride link showed the trust prompt, then signed-out login with the ride
  callback, then the ride. A link sent with `xdg-open` to the already running
  app navigated to it and focused the window.
- Tempo Ride 0.2.2 (2026-11-21): the app remembers the last opened site (start
  page, or an accepted ride link). A plain launch opens its ride home directly,
  and the File menu has **Change Tempo site…**. Packaged builds prefill the
  production site and hide the localhost option. A site that fails to load
  returns to the start page with an error. Desktop ride backups are scoped per
  origin, so a localhost backup no longer appears on production. Older loose
  backups move to the saved site's folder, or to `recordings/legacy/` when no
  site is saved. A packaged AppImage was checked against production for fresh
  prefill, Open Tempo, a relaunch straight to ride home with the sign-in kept,
  the trust prompt for a new site through the running app, and the offline
  fallback. Desktop tests passed (19). The menu was not clicked by hand, and
  macOS and Windows were not run.
- Tempo Ride still needs browser and physical-device acceptance for reconnect,
  FTMS Free Ride support, wake lock, and desktop picker/deep-link behavior.
  A fully suspended renderer can recover elapsed time and sample slots, with gaps
  for telemetry that never arrived. Browser backups are keyed by session within
  an origin. Desktop backups are scoped per origin.
- Physical iOS/Android, assistive technology, complete authenticated editing
  journeys and session-correction layout at 1440px remain distinct gates.
  Component fixture viewports do not establish route layout acceptance.
- Webpack is the verified production bundler. Previous Turbopack stalls were not
  investigated in this maintenance run. The production check above covers demo
  sign-in and Athlete Home.
- The separate [account/recovery task](tasks/2026-09-30-account-recovery-home.md)
  retains its rollout/trust gates. Downloads and email verification are deferred.
