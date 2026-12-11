# Current status

Last verified locally on **2026-12-11** and in production on **2026-12-03**.
Source code and tests are authoritative.
This is a snapshot, not a changelog: the latest evidence per capability and the
gates that are still open. Ownership is in [WORK-INDEX.md](WORK-INDEX.md),
contracts in [ARCHITECTURE.md](../../ARCHITECTURE.md), and repeatable checks in
[VERIFICATION.md](../VERIFICATION.md).

## Latest change

- Free ride desktop menu (2026-12-11). Hiding the sidebar keeps **Show menu**
  beside Back in the dark ride header and removes the separate restore row.
  Signed-in Chromium on the production build verified setup, riding without
  devices, keyboard focus, saved menu state and narrow desktop scrolling in
  light and dark themes from 768 to 1488 px. The mobile drawer and ride at
  390 px also passed. `pnpm test` passed (786 passed, 57 skipped), `pnpm test:ui`
  passed all 8 checks, and lint and the build passed on disposable PostgreSQL.

- Workout detail charts (2026-12-11). Library, community and saved workout
  profiles end with block labels that show duration and zone where space permits.
  A component render check verified the labels and selectable blocks.
  `pnpm test` passed (786 passed, 57 skipped), `pnpm lint` passed, and
  `pnpm build` passed on disposable local PostgreSQL.

- Welcome, onboarding and Home refresh (2026-12-11). Signed-out visits to
  `/` show the animated ridge and account entry points. New accounts can
  confirm the 200 W FTP starting value and plan one library workout, or skip.
  Finishing writes the profile, Calendar entry and completion marker in one
  transaction. Home shows the five latest saved activities and links to their
  reviews. Chromium against the production build at 390 and 1440 px covered
  keyboard entry, reduced motion, first signup, both skip paths, persistence,
  a pre-migration account and navigation into an activity. `pnpm test` passed
  (883 passed, 1 skipped). `pnpm test:db` passed all 884 after a standalone
  rerun. `pnpm test:ui` passed 7 of 7. Lint and the build passed on disposable
  local PostgreSQL. Turbopack estimates put Home client JS at 354 KiB, down
  from 358 KiB, and the ridge component at 1.34 KiB. Credential signup was
  exercised locally. The trainer and timer previews now play one four-second
  sample at one tick per second, pause in hidden tabs and hold a still frame
  under reduced motion. Chromium on the production build at 320, 390 and
  1440 px verified the readouts after 45 simulated idle minutes. The follow-up
  passed lint, build, all 884 database-backed tests and all 8 UI checks on rerun.
  Google provider acceptance remains open.

- Ride friction fixes (2026-12-11, branch `ride-review-multiworkout`, not
  deployed). The false "open in another tab" came from React StrictMode's
  remount: `withRideLock` asked with `ifAvailable` before the first mount let
  go. Requests for one ride now wait for the same tab's previous request (dev
  only; a pre-fix production build did not show it). The mid-ride picker lists
  planned bike workouts from a week either side ("Planned tomorrow", "Missed
  yesterday"). A saved workout with a planned copy in that window starts that
  copy (`start` with `nearby`). At save time a started copy claims that planned
  copy and is deleted. Saves credit only workouts they can claim. The longest
  credited workout owns the entry and the title, and the response returns
  `title`. A recovery save (`standalone`) still credits planned workouts.
  Rides without an execution claim `plannedSessionId`. The finish summary
  and Compare show the ridden time, % done and Counted as done / Under half
  done per workout, plus free-ride time. On phones Start/End workout and
  Finish sit in the bottom bar. Trainer mode and values can be changed without
  a trainer, with a note saying so. Verified with `pnpm test` (873/874 with the
  DB; the remaining `auth-rate-limit` case passes alone), `pnpm test:ui` 7/7,
  lint, typecheck, `pnpm build`, and agent-browser at 1440, 390 and 320.

- Multi-workout ride review fixes (2026-12-11, branch `ride-review-multiworkout`,
  not deployed). Counted workouts read **Counted as done**; a workout moved in
  from another day names it (“planned Sat 12 Dec”, “+ VO2 4×4 from Sat” on the
  ride's Calendar card); an under-half attempt is named on the planned session.
  Free ride is derived from the execution, not the title, and keeps its note.
  Compare lists every counted workout against its own ridden time and load and
  the whole ride against the summed plans. Home's done time uses Weekly
  volume's definition. Card traces fill after the response (`after()`), in one
  batched write, with a JSON null marker. Verified with `pnpm test` (777 pass,
  56 DB skips; 874/874 with `TEMPOBUILDER_TEST_DATABASE_URL`), `pnpm lint`,
  `tsc`, and agent-browser at 1440 and 390 on seeded `tempo_main`.

- Workout lists send card summaries instead of full workouts (2026-12-07,
  branch `t3/workouts-list-payload`, not deployed). Blocks load for `?edit=`
  and on a card's Edit; picker intensity shapes are number tuples. RSC bytes
  (raw / gzip) on a local production build with 100 saved and 150 shared
  30-block workouts: Workouts 2,369,519 / 110,592 to 442,132 / 40,749,
  Training plans 490,227 / 36,156 to 222,167 / 27,166, Calendar Add workout
  480,182 / 34,473 to 212,122 / 25,541. With no workouts: Workouts unchanged
  (161 KB, the public catalog), Training plans 223,330 / 22,721 to
  110,750 / 19,719. 83 Chromium DOM snapshots at 1280 px of lists, search,
  tabs and Back, editing, direct links, Customize, Add to Calendar, draft
  recovery and Training plans matched the base. Lint, typecheck, dead-code,
  `pnpm test` (747 passed, 49 skipped), `pnpm test:db` (837/837, run as a
  standalone user service after host SIGKILLs), `pnpm test:ui` (2/2) and the
  build passed.

- Second architecture pass (2026-12-07, local only). Dependencies: Next.js
  16.5.0, patch and minor bumps, audit overrides (0 findings) and Node's native
  type stripping. Calendar no longer reads telemetry (4.8 MB in the measured
  week), identity reads per page render fell from 3 or 2 to 1, and session
  detail's activity row for an imported file fell from 2.9 MB to 1.6 KB (17.5
  to 3.1 ms). Client JS as downloaded, gzip: Workouts -86 KB, Events -75 KB,
  Send to Ride -75 KB, Session detail -27 KB, Free ride -25 KB. Activity filter
  fix: Clear and Back cancel a pending search; typing and then clicking a link
  within 300 ms drops the unsent text. `pnpm lint`, `pnpm typecheck` and
  `git diff --check` passed; `pnpm test` passed 758 tests with 51 skips in
  three consecutive runs (two other runs each had one whole-file runner
  failure). `pnpm test:db` passed 846/848 before the two lazy-editor markup
  tests were added; both failures were host flakes that passed on rerun.
  `pnpm test:ui` has an intermittent controls dialog timeout that also occurs
  on the base (about 3 in 18 runs).

- Architecture pass (2026-12-07), behavior-preserving apart from three
  efficiency changes: the lazy share editor (with a retry boundary), one plan
  lookup per week in multi-date saves, and one fewer account query on Live and
  Ride (3 to 2). New owners: `lib/ride/checkpoint-codec.ts` (ride checkpoint encoding,
  validation, recording v1 upgrade), `lib/ride/trainer-command.ts` (when to
  change the trainer mode), `FtmsControlSession` in `lib/ride/ftms-control.ts`
  (per-connection control point), `lib/planned-metrics.ts` and
  `lib/session-load.ts` (planned and recorded TSS), `lib/activity-source.ts`
  predicates (Compare, planned fallback, Calendar compliance),
  `lib/athlete-activity-upload-service.ts` (TCX/FIT/GPX dispatch),
  `components/WorkoutPreview.tsx` and `components/SessionStructure.tsx`.
  `lib/workout-blocks.ts` owns the step IDs and signatures Live and Ride share.
  Multi-date saves reuse one plan lookup per week, so `Plan.updatedAt` is
  written once per week and fewer plan sequence values are consumed. The share page loads the
  workout builder only in the editor: client entry 106,561 to 24,386 gzip
  bytes. Lint, typecheck, `pnpm check:deadcode` and `git diff --check` passed;
  `pnpm test` passed 743 tests with 49 database-only skips, `pnpm test:db`
  833/833, `pnpm test:ui` 2/2 and the build passed on the final head; Workouts server rendering matched the base
  byte-for-byte in six states.

- Scope cleanup went live on 2026-12-03 in
  [PR #18](https://github.com/ErikSteLarsen/glowing-couscous/pull/18) and
  [PR #19](https://github.com/ErikSteLarsen/glowing-couscous/pull/19).
  The release retired account roles, `/setup`, AI workout generation and
  activity analysis, the Strava post image, and the Ride hub. The guided
  creator uses standard workout patterns at `/api/athlete/workouts/guided`.
  Calendar calls `/api/athlete/planner/placements`. Prisma maps the existing
  `Session.coachBaselineJson` column to `plannedBaselineJson`.
  `pnpm typecheck`, lint, and the dead-code check passed on the rebased
  migration branch. `pnpm test` passed 620 tests and skipped 45 DB-only tests.
  `pnpm test:db` passed all 706 tests, and `pnpm build` passed against the
  disposable database. The guided creator's six-minute cap on hard efforts
  for sparse or recently hard history has test coverage.
  Vercel applied `20261202120000_drop_retired_schema` after the 15-minute Undo
  window. On both deployments, `/` and `/athlete` redirected to the sign-in
  page. `/athlete/ride` returned a 308 to `/athlete` and `/setup` returned
  404. Signed-out placement and guided-workout POSTs both returned 401.
  Vercel no longer has `ACTIVITY_ANALYSIS_WORKER_SECRET` in production.
  Live Google sign-up and signed-in Calendar placement still need browser
  verification.

- Zone colors (2026-12-06): one zone palette per theme. Dark mode now uses the
  DESIGN.md night zone colors instead of an older bright set. Zone tints are the
  zone color at 16% in every theme, including Ride mode. `TEMPO_ZONE_META` points
  at the CSS tokens. The workout preview's block rows, Profile heart-rate and pace
  zones, and Ride's Next readout carry zone swatches; Ride pauses stay neutral.
  Shared-workout snapshots ignore stored segment colors when validating, so links
  saved with the old hex colors keep working. `pnpm test` passed 627 tests,
  typecheck, lint, dead-code check and `next build --webpack` passed. Chromium
  checked the preview block list and Profile zones in light and dark at 1440 px.

- Bluetooth discovery on Linux (2026-12-06): Chrome on Linux (BlueZ 5.87)
  listed no devices when every chooser filter was a service filter, even though
  a Tacx Flux nearby advertised FTMS and Cycling Power. Each role's chooser now
  also matches common brand name prefixes, which makes Chrome's service filters
  match again. Picking a device that's already connected in another role shows an
  error and leaves the other role connected. Google Chrome 156 with Web Bluetooth on, driven over CDP, now
  lists the Tacx Flux, an Assioma power meter and a third FTMS device for the
  trainer, and an HRM-Pro for heart rate. Chromium without the Web Bluetooth flag has no
  `navigator.bluetooth`. `pnpm test` passed 630 tests and skipped 48;
  typecheck, lint and `next build --webpack` passed.
  Shipped to production on 2026-12-06 as `85a38e2`.
- Bluetooth discovery fallback (2026-12-06, branch `t3/trainer-discovery-fallback`):
  more trainer name prefixes (`TACX`, `WAHOO KICKR`, `AVANTI`, `ELITE`, `Volt`,
  `VANRYSEL-HT-`, ThinkRider `THINK X`/`THINK-`/`THINK_`). Closing the filtered
  chooser shows "Not in the list? Show all devices", which opens Chrome's chooser
  without the app's role filters, listing every device Chrome discovers. A failed
  pairing keeps that link. A picked device without the role's service says what
  it lacks. Chrome 156 on Linux listed the Tacx Flux in the filtered chooser and
  71 devices in the full list. Tacx NEO/NEO 2T/Flow/Vortex/Bushido, older KICKR
  firmware and older Saris/Kinetic units pair for power only: their ERG uses
  proprietary protocols the app doesn't speak. `pnpm test` passed 633 tests.
  `pnpm test:ui` reaches the new step and then fails at a stale "Advanced options"
  step that also fails on `main`.

## Capabilities

### Authentication, privacy and admin (`AUTH-001`, `FEEDBACK-001`, `ADMIN-USAGE-001`)

- `/privacy` (linked from every auth screen) and Google sign-in are live;
  Google OAuth is published with basic scopes only. Google never joins an
  existing account by email: a password account adds it from Profile →
  Account → Connect Google, verified on production. Linking is validated
  against the current session (`tests/auth-google-link.test.mjs`).
- Sign-in and sign-up limits are durable (`AuthRateLimit`), 30 per client and
  email per 15 minutes. Credential sessions bind to the password version read
  at sign-in; recovery links are revoked on email change; cross-site API writes
  get 403 in `proxy.ts`; auth, deletion and webhook bodies are size-limited;
  security headers are set. `instrumentation.ts` logs server errors with the
  route template and allowlisted fields only.
- Send feedback feeds `/admin` (New, Triaged, Resolved) for `ADMIN_EMAILS`;
  admin access is checked against the current account email and sign-up refuses
  those addresses. `/admin` also shows aggregate registrations, unique sign-ins
  and saved completions (Monday weeks, request time zone; sign-in history
  starts when deployed). Chromium at 1440 and 390 px checked counts and
  anonymous/non-admin access (2026-12-01).
- `pnpm admin:set-password` replaces email reset until a Resend domain exists.
- Open: password reset email (needs a domain); desktop-app Google sign-in by a
  real user; the Auth.js provider-discovery outage path was not reverified
  after the Next/Auth.js update.

### Account controls and deletion (`ACCOUNT-001`)

- Identity-confirmed personal erasure, anonymized retained shares, unshare and
  session revocation are implemented; production account deletion retired
  temporary QA accounts on 2026-12-01.
- Open: public support information, live-provider deletion acceptance, and the
  rollout/trust gates in the [account/recovery task](tasks/2026-09-30-account-recovery-home.md).
  Backup erasure and cross-device draft deletion are not implied by account
  deletion. Downloads and email verification are deferred.

### Recovery (`RECOVERY-001`)

- Browser drafts for Profile and workout authoring restore or discard;
  drafts identical to the saved workout are dropped on load. Live checkpoints
  restore paused. Duplicate-safe creation uses `WorkoutSaveRequest`.
- Open: rollout, device and failure-mode gates in the account/recovery task.

### Shell, UI foundation and design (`SHELL-001`, `UI-001`, `DESIGN-001`)

- The hamburger drawer is the only mobile navigation; sticky actions and toasts
  sit at the viewport bottom with safe-area padding. The desktop sidebar has a
  single Hide menu control.
- UI SDK owns switches, alert dialogs, comparison selection, menus and filters
  ([integration guidance](../UI-SDK.md)). The light theme overrides every
  night-palette token; Ride stays dark by design. User-facing copy follows the
  **Voice and terms** glossary in [DESIGN.md](../../DESIGN.md). Values never
  split across lines (non-breaking spaces in shared formatters).
- Counted switches (2026-12-05) size to their contents and wrap whole options.
  Authenticated local Chromium checked counts from 0 to 1,000,000 at 320, 390
  and 1440 px across the three Workouts tabs, Training plans, the Calendar
  workout picker, Activity, the Strava inbox and Admin feedback. Workouts and
  Training plans kept a 12 px inset. `pnpm test` passed (620 passed, 45 skipped),
  as did lint and the build on disposable local PostgreSQL.
- Back navigation: every detail page has one `BackLink` resolved by
  `resolveBackTarget` in `lib/app-navigation.ts` (allowlisted `from=` origin,
  else the page's parent; never `router.back()`).
- `pnpm test:ui`: 2 Chromium component checks at 390 and 1440 px (switch
  keyboard/disabled states, comparison, dialog focus/Escape, pending deletion,
  retry).
- Known test limit: headless Chromium reports `(hover: none)`, so Tailwind
  `hover:` styles never apply there; hover checks must unwrap
  `@media (hover: hover)` rules or run headed.
- Open: physical iOS/Android, assistive technology, complete authenticated
  editing journeys and session-correction layout at 1440 px. Component fixture
  viewports do not establish route layout acceptance.

### Home (`HOME-001`)

- Compact overview: header Start workout link to Workouts, Today with a
  Start workout chooser and Details, This week, Coming up and summary
  tiles. Unsaved rides are surfaced here through `UnsavedRidesNotice`.
- This week (2026-12-06): one ruled tile from `md`, phone day chips below. Each
  workout card shows its title and one word: Easy, Moderate, Hard or Very hard
  from the saved RPE (`lib/perceived-effort.ts`), or Done, Planned, Missed or
  Skipped. Cards open the Calendar workout preview, which now also shows RPE.
  The header is time done of planned, unplanned time and missed count; the
  progress bar and TSS are gone. Chromium checked a local throwaway account
  with every card state at 1440 px (light and dark), 1024 and 390 px,
  including the preview panel and phone sheet. `pnpm typecheck`, lint, the
  dead-code check and `next build --webpack` passed; `pnpm test` passed 626
  tests with the DB-only tests skipped.

### Calendar and planning (`PLAN-001`, `CALENDAR-001`)

- Workout profiles (2026-12-06): identical sets of intervals with the same
  recovery between them nest (`nestSessionStructure` in
  `lib/session-structure.ts`). Each set gets a "10 × 1m" bracket, and one
  phase names the block, e.g. "3 × 10 × 1m". Recoveries never name a set, and
  short bracket labels name the effort. The builder keeps flat set rows. The
  saved workout's Blocks list counts reps stored on blocks inside a set.
  `pnpm test` passed 638 tests with the DB-only tests skipped; lint, typecheck
  and `next build --webpack` passed. No browser check was run.
- Calendar workout cards and month entries open a preview on the same page.
  The preview uses the workout profile and expandable block prescriptions.
  Open workout preserves the Calendar view and selected day on return.
  Chromium checked week and month at 1440 px and the month agenda at 390 px,
  including mouse drag, keyboard drag activation, Escape and focus return,
  block selection, Calendar shortcuts, and return navigation. The preview API
  returned 401 signed out and 404 for missing, unscheduled, or other-owned
  workouts. `pnpm test` passed 620 tests with 45 DB-only skips. Lint and the
  Webpack production build passed against a disposable local database.

- Add workout (saved and public library, any sport) and Add training plan
  (1–12 Monday weeks, built-in or personal) are dialogs over the Calendar via
  `?place=workout|template`; closing returns to `back=`. One placement adds at
  most 150 workouts. Calendar shortcuts are off while a dialog is open.
- Calendar Undo is single-use and restores the workout without its former
  share links. Planned edits, completion and corrections claim the row in their
  transaction and return 409 if a ride or completion committed first; Ride now
  is serialized with `pg_advisory_xact_lock`; Schedule replays retries through
  `PlacementRequest`. Weekly plans are unique
  (`20261201120000_unique_weekly_plan`).
- Last browser evidence: Chromium at 1440 and 390 px (2026-11-26, a fresh
  account added a public workout and a 4-week built-in plan) and Undo at
  1440 px (2026-12-01).
- Open: Calendar placement through the renamed `/api/athlete/planner/placements`
  route is not browser-checked; drag-and-drop with mouse or touch and a real
  409 double submit were never exercised; repeats on a day are allowed and not
  warned about.

### Workouts, public library and guided creator (`LIB-001`, `LIB-CATALOG-001`, `GUIDED-WORKOUT-001`)

- Workouts has My workouts, Library and Community tabs sharing one URL-backed
  query, toolbar and filter function; one page sport drives lists and counts.
- The public library holds bike, run and swim workouts. Runs offer the Block
  timer only; swims have no start. Customize opens a draft in the owned editor;
  copies keep their source slug. 91 built-in bike workouts match their
  converted session blocks for TSS.
- Minute units in workout titles (2026-12-05). Public workout titles with
  bare minute counts and demo titles with prime marks now use `min`.
  Compared all 121 public definitions, confirmed 11 title-only changes,
  and checked the titles in built-in plan previews. The PostgreSQL
  regression test confirms a renamed public workout resumes the original
  unfinished session and a change to its instructions starts a new one.
  `pnpm test:db` passed all 713 tests. Lint and the build passed against
  the current `main`, with a fresh disposable database for the build.
- `WorkoutDetail` (2026-12-01): chart, stat tiles, Blocks beside Time in zone
  from `xl`, labelled key efforts; checked as Mara at 1440 px light/dark and
  390 px light. `pnpm test` (612) and build passed.
- The guided creator builds deterministic standard patterns from recent
  training and Profile targets.
- Known limits: saved and planned swims keep distances only in block notes;
  personal plans with public workouts need the current parser (not readable
  after a rollback).
- Open: guided creator authenticated browser acceptance; native launch
  acceptance from the library.

### Training plans and Community (`TEMPLATE-001`, `COMMUNITY-001`, `SHARE-001`)

- Built-in triathlon weeks (Essentials, Build, High Volume) with selectable
  alternatives; owned plans compose saved and public workouts.
- Weekly plan options (2026-12-05, branch `t3/plan-workout-options`). A day
  in a personal plan can hold options (`choiceGroup` in `routineJson`; no
  migration) next to fixed workouts. Add training plan picks an option per week
  for built-in and personal plans: rotation by default, one option every week
  per slot, and per-week dropdowns in the review. Local Chromium at 1440 and
  390 px checked the builder, saving, both dialog steps, and that four weeks
  placed 5×8, VO2 (a hand-changed week), VO2, then 5×8 on Tuesdays.
  On top of current `main`, `pnpm test:db` passed (712), and typecheck, lint,
  the dead-code check and the build passed (migrations ran on a disposable
  database). Community previews show options as "A or B". Production checks
  remain open.
- Community (2026-12-01): plans and saved workouts can be made public; a public
  plan shares its workouts after a listing dialog. Visibility changes take a
  per-owner advisory lock. Save a copy is idempotent per request key
  (`CommunityCopyRequest`); a copy the viewer deleted returns 410 once.
  Two temporary accounts verified publishing, Community tabs, and Save a copy
  in production. Repeated plan requests and a workout double-click each
  produced one copy after [PR #16](https://github.com/ErikSteLarsen/glowing-couscous/pull/16).
  The revised single-workout publish notice from
  [PR #17](https://github.com/ErikSteLarsen/glowing-couscous/pull/17)
  deployed without a follow-up visual check.
- Open: physical phone and built-in plan production acceptance. Shared
  workout-to-plan intake uses two service saves and is not atomic: a failed plan
  save can leave the recipient's library copy. Pending product decision:
  refusing share links for completed sessions without a planned baseline.

### Sessions, builder and outcomes (`SESSION-001`)

- WorkoutBuilder is the canonical, profile-first editor; rows drag from anywhere
  (mouse after 6 px, touch after a hold). Canonical block persistence owns
  writes; exact decimals, snapshots, repetitions and skipped state survive.
  Zod validates unknown JSON at session/plan service entry points.
- Recorded outcomes keep their data: completed sessions from a recording or
  import only accept note edits (409 otherwise). The Block timer runs the whole
  workout from one Start with auto-advance. The zone-tinted card shows the
  target and countdown. The timeline shows block position and time left, and
  Workout blocks contains the coaching notes and full targets.
- Block timer (2026-12-05): Chromium at 320, 390 and 1440 px covered Z5 to Z1,
  light and dark themes, pause and reload, BPM, running pace, cycling watts,
  and saved completion. Tests (620 passed, 45 database cases skipped), lint,
  and build passed. Build migrations ran on disposable local PostgreSQL.
- Known: Live countdown is browser-local, restores paused, does not sync across
  devices and records no telemetry. History totals can count a legacy import
  with missing load as zero. A first visit renders once in UTC before the
  `tempo-tz` cookie refresh; the training-load day for activities without a
  source offset still uses the server zone.
- Open: builder touch drag on a device; Block timer sound and wake lock on a
  real phone; the 0–0% relative pace hint in the builder.

### Activities and imports (`ACTIVITY-001`, `GPX-001`, `FIT-001`)

- My activities has source tabs (All, Recorded here, Imported, Logged by hand)
  from nullable `Activity.recordedWith` (older activities not backfilled),
  search, sport filter and month groups. Import accepts FIT/TCX/GPX up to
  20 MB, previews before saving and stores normalized series and laps; raw
  uploads and GPS coordinates are not persisted. Totals-only imports can be
  deleted and paired workouts recover their original date and plan.
  Imports with neither power nor heart rate save `tss: null`.
- Known: the older 5 MB summary-only upload endpoints remain separate
  compatibility paths. The seeded "Recorded ride repro" session shows
  "Activity not found." under Recorded data (pre-existing).

### Strava (`STRAVA-001`, `STRAVA-002`)

- OAuth, leased webhook retries, the Import inbox with explicit review, and
  durable dismiss/restore are owner-scoped. The Strava webhook worker runs from
  a daily Vercel Cron (`0 4 * * *`) with `CRON_SECRET`.
- Posting uploads a GPS-free TCX with polling, links duplicates, allows one
  post per activity and reconnects with forced consent for `activity:write`.
  The draft text leads with hard efforts, then power/TSS and heart-rate lines.
  Verified only against a local stub Strava API.
- Open: live Strava OAuth, delivery, upload, retry, update/privacy/delete/
  deauthorization and provider-side account deletion; the first live cron run;
  whether Strava shows the TCX altitude stream as elevation; webhook sender
  authentication; obsolete webhook receipts retrying; a refresh error after a
  racing reconnect.

### Indoor ride (`RIDE-001`, `RIDE-ENT-001`)

- Web Bluetooth FTMS/Cycling Power/HR/CSC with ERG records at 1 Hz from
  notifications and keeps gaps for missing telemetry. Orphaned recordings can
  be saved as activities.
- Crash recovery (candidate, 2026-12-06) keeps the first recorded second and
  then about one checkpoint per minute in IndexedDB, with an additional disk
  copy in the desktop app. It can restore paused, save what was recorded,
  or discard after confirmation. Chromium fixtures at 390 and 1440 px verified
  offline checkpoints, abrupt renderer crash, cross-tab exclusion, failed
  import and retry, and confirmed discard from Ride and the unsaved-rides notice.
  The desktop-width fixture began a workout mid-ride and recovered to that
  workout. On the stacked branch, `pnpm test` passed 647 tests with 48 DB-only
  skips. `pnpm test:db` passed 736 tests. Typecheck, lint, dead-code check,
  `pnpm test:ui`, nine desktop storage tests, and the build against disposable
  PostgreSQL passed. Installed-app crash recovery remains open.
- Bluetooth reconnect replaces the browser's notification session so the
  current ride resumes heart rate and power recording. Simulated disconnects
  cover heart rate, FTMS and Cycling Power and retain the gap in each recording.
  Reselecting a device while the old subscription is closing also has
  regression coverage. `pnpm test` passed 634 tests with 48 DB-only skips.
  Lint, typecheck and `pnpm build` against disposable PostgreSQL passed.
  Physical reconnect testing is open.
- Every ride runs on a chosen route (Lakeside Loop or Riverside Flats);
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
- Multi-workout Ride credit and review (2026-12-11, local). Saving a ride
  creates one Calendar and Activity entry. The workout ridden most among
  those at least 50% complete supplies the primary when it can be claimed.
  Linked workouts are completed and omitted from Calendar lists. Their URLs
  open the shared recording with their spans highlighted, and deletion
  restores their prior status and scheduling. Rides without a qualifying
  workout are titled Free ride and use measured intensity. Activity search
  matches every workout ridden. Preview and review show the whole
  recording, its workout visits and completion, and free-ride spans. Strava
  uses the saved title and uploads one TCX with timed laps.
  Migration `20261211120000_activity_workout_links` applied on `tempo_main`.
  The chart hatches missed blocks only when the rider stops inside their
  workout. The review follows the recording in order, with clock ranges on
  individual free spans. Calendar and Home show the same ride summary and
  link to workouts that stay planned. Authenticated Chromium at 1440px and
  390px verified the seeded reviews (162, 163, 164 and 166), Calendar
  previews, Home week preview and Last activity.
  `pnpm test` passed 863/863 using isolated schemas in `tempo_main` with a
  process-local test target override. Lint, `tsc --noEmit`, `pnpm build`
  against `tempo_main`, and `git diff --check` passed. Live Strava
  acceptance remains open.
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
  desktop widths bring a video via the Send to TempoBuilder bookmark, drag and
  drop, paste, or `tempo-ride://video`. Playback requires a per-account terms
  agreement and a video eligibility check. Phones offer the course. A stubbed
  Data API and a simulated trainer covered local verification.
- Open: physical trainer acceptance (discovery, reconnect, ERG, FTMS Free Ride,
  wake lock); ride browser checks after the power-based distance change;
  design feedback on the [Focus redesign](tasks/2026-11-23-ride-screen-redesign.md);
  a real `YOUTUBE_API_KEY` (waits for terms, privacy and branding), real drag,
  the bookmark in a real bookmarks bar, iOS Safari and YouTube logo attribution.

### Desktop app (`DESKTOP-001`)

- The website pins downloads to
  [desktop 0.5.1](https://github.com/ErikSteLarsen/glowing-couscous/releases/tag/desktop-v0.5.1).
  GitHub published all five installers on 2026-11-30. The app opens the site in
  its own window, checks GitHub for newer installers, remembers
  a 24-hour deferral or a skipped version, and waits until the user leaves a
  ride or Block timer. Google sign-in and Strava linking open the system
  browser and return an encrypted receipt. Linux AppImage checks used a
  simulated release and local provider fixtures; `pnpm test` (662), desktop
  tests (35) and Linux packaging passed.
- `tempo-ride://`, the app ID, the `Tempo Ride` data folder and session
  partition are unchanged. Linux deep links work from AppImage and .deb;
  desktop ride backups are scoped per origin. Published downloads are pinned to
  `desktop-v<RIDE_DESKTOP_VERSION>`.
- Source is on Electron 45.6.1; the published 0.5.1 installers are not. On
  2026-12-07 the Linux .deb and AppImage built from it launched under a virtual
  display (sandbox off, in a container) and opened the production sign-in page
  with Web Bluetooth exposed.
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
  installer host can use `NEXT_PUBLIC_TEMPOBUILDER_RIDE_DOWNLOAD_URL`.

### Events (`EVENT-001`)

- Event milestones, results and activity links are implemented; no open gate
  beyond the general browser/device gates.

## Platform and tooling

- Next.js 16.4.6, Auth.js 5.0.0-beta.32, Prisma 6.19.3, React 19.3.1,
  Tailwind 4.3.5; Node >=24 and the pinned pnpm version. Production builds
  use Turbopack, the Next.js 16 default (2026-12-07). The earlier webpack pin
  dated from an interrupted Turbopack build and a Google Fonts fetch failure
  that self-hosting the font fixed.

- Next.js 16.5.0, Auth.js 5.0.0-beta.32, Prisma 6.19.3, React 19.3.1,
  Tailwind 4.3.5; Node >=24 and the pinned pnpm version. Webpack is the
  verified production bundler; earlier Turbopack stalls were not investigated.
- `pnpm build` deploys migrations before building. `test:db` validates the
  disposable target and pins every child datasource variable to it.
- Knip has explicit entrypoints; the dead-code gate covers files, dependencies
  and import resolution. Full Knip lists unused exports for case-by-case review.
- `pnpm audit` reports no known vulnerabilities. A scoped `pnpm-workspace.yaml`
  override pins `@prisma/config`'s deepmerge-ts to 8.0.2
  (GHSA-ggr8-5vv4-36mx); remove it when upgrading to Prisma 7.
- `pnpm audit` in `desktop/` reports no known vulnerabilities. Its
  `pnpm-workspace.yaml` overrides electron-builder 26's packaging tools and
  drops `node-gyp` and `electron-winstaller`; restore them before adding a
  native module or a Squirrel target. On 2026-12-07 the Linux and unpacked
  macOS app files matched the previous build, and the Windows installer built
  under Wine. Native Windows and macOS packaging is unverified until the next
  release workflow run.

- `pnpm audit` reports no known vulnerabilities. Scoped overrides in
  `pnpm-workspace.yaml` name their advisories; remove the `@prisma/config` ones
  when upgrading to Prisma 7.
- Known flakes: the disposable-schema `athlete-session-adjustment-service`
  test and occasional whole-file runner failures pass on rerun. The Node
  DEP0205 warning remains.
- `next-env.d.ts` is untracked and gitignored.

## Release gates

- Only `main` deploys on Vercel (`vercel.json`).
- Desktop 0.5.1 awaits live provider and device acceptance
  ([task](tasks/2026-11-30-desktop-updates-oauth.md)).
