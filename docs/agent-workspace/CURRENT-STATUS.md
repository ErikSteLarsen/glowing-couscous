# Current status

Last verified locally on **2026-12-12** and in production on **2026-12-03**.
Source code and tests are authoritative.
This is a snapshot, not a changelog: the latest evidence per capability and the
gates that are still open. Ownership is in [WORK-INDEX.md](WORK-INDEX.md),
contracts in [ARCHITECTURE.md](../../ARCHITECTURE.md), and repeatable checks in
[VERIFICATION.md](../VERIFICATION.md).

## Latest change

- Indoor cycling refocus (2026-12-12). Home and Workouts start rides directly.
  The Calendar, training plans, events and plan comparisons have been removed.
  Onboarding keeps optional FTP. My activities retains recorded ride review,
  and Community retains workout publishing and copying. The Prisma schema and
  migrations are reserved for separate cleanup.
- Local verification results will be recorded here after the checks run.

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
- UI SDK owns switches, alert dialogs, menus and filters
  ([integration guidance](../UI-SDK.md)). The light theme overrides every
  night-palette token; Ride stays dark by design. User-facing copy follows the
  **Voice and terms** glossary in [DESIGN.md](../../DESIGN.md). Values never
  split across lines (non-breaking spaces in shared formatters).
- Back navigation: every detail page has one `BackLink` resolved by
  `resolveBackTarget` in `lib/app-navigation.ts` (allowlisted `from=` origin,
  else the page's parent; never `router.back()`).
- Known test limit: headless Chromium reports `(hover: none)`, so Tailwind
  `hover:` styles never apply there; hover checks must unwrap
  `@media (hover: hover)` rules or run headed.
- Open: physical iOS/Android, assistive technology, complete authenticated
  editing journeys and session-correction layout at 1440 px. Component fixture
  viewports do not establish route layout acceptance.

### Home (`HOME-001`)

- Home keeps Free ride, Start workout, training setup, unsaved ride recovery
  and the five latest saved activities.

### Workouts, public library and guided creator (`LIB-001`, `LIB-CATALOG-001`, `GUIDED-WORKOUT-001`)

### Community workouts (`COMMUNITY-001`)

- Owners can make saved workouts public or private. Others can browse and
  save an independent copy. Requests are idempotent per viewer and request key.
- Open: production acceptance for the updated path.

### Sessions, builder and outcomes (`SESSION-001`)

- WorkoutBuilder is the canonical, profile-first editor; rows drag from anywhere
  (mouse after 6 px, touch after a hold). Canonical block persistence owns
  writes; exact decimals, snapshots, repetitions and skipped state survive.
  Zod validates unknown JSON at session outcome service entry points.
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
  `tempo-tz` cookie refresh; the request zone is applied after the browser reports it.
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

## Release gates

- Only `main` deploys on Vercel (`vercel.json`).
- Desktop 0.5.1 awaits live provider and device acceptance
  ([task](tasks/2026-11-30-desktop-updates-oauth.md)).
