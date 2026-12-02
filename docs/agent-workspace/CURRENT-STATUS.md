# Current status

Last verified locally on **2026-12-02**. Source code and tests are authoritative.
This is a snapshot, not a changelog: the latest evidence per capability and the
gates that are still open. Ownership is in [WORK-INDEX.md](WORK-INDEX.md),
contracts in [ARCHITECTURE.md](../../ARCHITECTURE.md), and repeatable checks in
[VERIFICATION.md](../VERIFICATION.md).

## Latest change

- Scope cleanup (2026-12-02, branch `t3/scope-cleanup-analysis`).
  Removed: the coach role and all coach residue; the account role system and
  the `/setup` step (Google sign-ups go straight to Home); AI workout
  generation (the deterministic guided creator remains at
  `/api/athlete/workouts/guided`); AI analysis of imported activities
  (`ActivityAnalysis`, its worker and cron); the Strava post chart image; and
  the `/athlete/ride` hub page (now a redirect to Home). The Calendar placement
  route moved from `/api/athlete/planner/assignments` to
  `/api/athlete/planner/placements`. `Session.coachBaselineJson` stays in the
  database, mapped to `plannedBaselineJson` in Prisma.
  Checks: `npx tsc --noEmit` clean, `pnpm lint` clean, `pnpm check:deadcode`
  clean, `pnpm test` 664 tests (619 pass, 45 DB-only skipped), `pnpm test:db`
  705 pass against the disposable local database (which still had the old
  columns; 706 after review fixes). `pnpm build` passed with no pending
  migrations, and an HTTP check on the built app confirmed a role-less account
  signs in to Home, Calendar and Workouts, `/setup` is 404 and `/athlete/ride`
  redirects to Home. A review restored the guided creator's six-minute cap on
  hard efforts for sparse or recently hard history (now tested).
  Open:
  - Migration `20261202120000_drop_retired_schema` (branch
    `t3/scope-cleanup-drop-schema`) drops `User.role`, `RetainedSessionAuthor`,
    `ActivityAnalysis`, `AiProviderHealth`, `Template.sport`,
    `Block.templateId`, `ShareLink.templateId` and
    `StravaInboxActivity.notifiedAt`, and removes the temporary Undo alias for
    the baseline rename. It applied cleanly to a fresh disposable database
    (no drift from the Prisma schema; `pnpm test:db` 706 pass) and to the
    populated local dev database through `pnpm build`. Deploy it only after the
    cleanup release is live and at least 15 minutes old (Undo window).
  - Browser acceptance of Google sign-up without `/setup` and of Calendar
    placement after the route rename has not been run.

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
  Start workout chooser and Details, This week (phone day chips; equal-height
  day cards from `md` with Add pinned to the bottom), Coming up and summary
  tiles. Unsaved rides are surfaced here through `UnsavedRidesNotice`.
  Last checked as Mara at 1440, 1024 and 390 px (2026-12-01); `pnpm test`,
  lint and build passed.

### Calendar and planning (`PLAN-001`, `CALENDAR-001`)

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
- Community (2026-12-01): plans and saved workouts can be made public; a public
  plan shares its workouts after a listing dialog. Visibility changes take a
  per-owner advisory lock. Save a copy is idempotent per request key
  (`CommunityCopyRequest`); a copy the viewer deleted returns 410 once.
  Production (`99dfe03`) with two temporary accounts verified publishing,
  Community tabs and Save a copy; both accounts were then deleted.
  `pnpm test:db` (729), lint, typecheck, dead code and build passed.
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
  workout from one Start with auto-advance; zone-only blocks show Olympiatoppen
  I-1–I-5 heart-rate ranges.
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

- Web Bluetooth FTMS/Cycling Power/HR/CSC with ERG, 1 Hz recording from
  notifications, gaps for missing telemetry, per-user checkpoints
  (`tempo-ride-v2-<userId>-<sessionId>`), and uploads that keep the device copy
  until the server confirms. Orphaned rides can be saved as activities.
- Every ride runs on a chosen route (Lakeside Loop or Riverside Flats);
  distance, speed and elevation come from measured power through the bike
  model (hidden 75 kg rider plus 9 kg bike), trainer speed only without power,
  and the saved activity, TCX and Strava carry the same totals. Replay tests
  cover steady power, ERG low speed, dropouts and both routes.
- Bluetooth notice: the Start workout chooser and Connections dialog explain
  why Bluetooth can't work per browser/OS. Electron 45 on Linux scanned nearby
  BLE devices; no trainer was in range.
- Entertainment (key V): YouTube on desktop widths only via the Send to Tempo
  bookmark, drag and drop, paste or `tempo-ride://video`, with a made-for-kids
  check and per-account terms agreement; phones get the course only. Verified
  with a stubbed Data API and a simulated trainer.
- Open: physical trainer acceptance (discovery, reconnect, ERG, FTMS Free Ride,
  wake lock); ride browser checks after the power-based distance change;
  design feedback on the [Focus redesign](tasks/2026-11-23-ride-screen-redesign.md);
  a real `YOUTUBE_API_KEY` (waits for terms, privacy and branding), real drag,
  the bookmark in a real bookmarks bar, iOS Safari and YouTube logo attribution.
  `pnpm test:ui` failed at the Ride fixture's "Advanced options" step when last
  run, so its Live acceptance steps are unverified.

### Desktop app (`DESKTOP-001`)

- The app is the website in its own window (version 0.5.0 on branch
  `t3/desktop-updates-oauth`): it checks GitHub for newer installers, remembers
  a 24-hour deferral or a skipped version, and waits until the user leaves a
  ride or Block timer. Google sign-in and Strava linking open the system
  browser and return an encrypted receipt. Linux AppImage checks used a
  simulated release and local provider fixtures; `pnpm test` (662), desktop
  tests (35) and Linux packaging passed.
- `tempo-ride://`, the app ID, the `Tempo Ride` data folder and session
  partition are unchanged. Linux deep links work from AppImage and .deb;
  desktop ride backups are scoped per origin. Published downloads are pinned to
  `desktop-v<RIDE_DESKTOP_VERSION>`.
- Open: release publication and approval, live providers, macOS and Windows
  installers and link hand-off, an in-browser click into the installed app,
  Go-menu keys in a running app, and pairing-dialog fixes that need a desktop
  release. After the internal rename the app may ask for one more sign-in on
  macOS (and Linux with a keyring); macOS keeps the old app until trashed. The
  repository is private, so signed-out visitors get 404 from GitHub downloads
  until it is public or `NEXT_PUBLIC_TEMPO_RIDE_DOWNLOAD_URL` points elsewhere.

### Events (`EVENT-001`)

- Event milestones, results and activity links are implemented; no open gate
  beyond the general browser/device gates.

## Platform and tooling

- Next.js 16.4.6, Auth.js 5.0.0-beta.32, Prisma 6.19.3, React 19.3.1,
  Tailwind 4.3.5; Node >=24 and the pinned pnpm version. Webpack is the
  verified production bundler; earlier Turbopack stalls were not investigated.
- `pnpm build` deploys migrations before building. `test:db` validates the
  disposable target and pins every child datasource variable to it.
- Knip has explicit entrypoints; the dead-code gate covers files, dependencies
  and import resolution. Full Knip lists unused exports for case-by-case review.
- `pnpm audit` reports no known vulnerabilities. A scoped `pnpm-workspace.yaml`
  override pins `@prisma/config`'s deepmerge-ts to 8.0.2
  (GHSA-ggr8-5vv4-36mx); remove it when upgrading to Prisma 7.
- Known flakes: the disposable-schema `athlete-session-adjustment-service`
  test and occasional whole-file runner failures pass on rerun. The Node
  DEP0205 warning remains.
- `next-env.d.ts` is untracked and gitignored.

## Release gates

- Only `main` deploys on Vercel (`vercel.json`).
- Desktop 0.5.0 awaits release approval and live provider acceptance
  ([task](tasks/2026-11-30-desktop-updates-oauth.md)).
- Scope cleanup: deploy `t3/scope-cleanup-analysis` first; merge the drop
  migration (`t3/scope-cleanup-drop-schema`) only once it is live.
