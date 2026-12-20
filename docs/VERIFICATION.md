# Verification and release acceptance

Methods live here; actual results and open gates belong in
[CURRENT-STATUS.md](agent-workspace/CURRENT-STATUS.md). Owners and boundaries
belong in [ARCHITECTURE.md](../ARCHITECTURE.md). Mock/preview fixtures establish
component behavior, not authenticated persistence or live provider delivery.

## Automated checks

`pnpm verify` is the done gate. It runs `git diff --check`, typecheck, lint
(zero warnings), dead-code check, the unit suite, a bundle-only `next build` and
the simulator-leak check, stopping at the first failure. With
`TEMPOBUILDER_TEST_DATABASE_URL` set it runs `pnpm test:db` instead of `pnpm test`.
`pnpm verify:fast` skips the build. It never deploys migrations.

`pnpm verify:full` is the pre-push gate; there is no hosted CI. It starts a
throwaway PostgreSQL 17 container on port 55432 (Docker) unless
`TEMPOBUILDER_TEST_DATABASE_URL` is set, runs every `pnpm verify` step with
database cases, then the Chromium ride recovery, server ride recovery
([ride recovery](RIDE-RECOVERY.md)), activity review and creator component checks
and the desktop tests. It removes the container afterwards.
The authenticated creator check below needs a running local server and an account.

Run smallest relevant checks during iteration. Use `pnpm typecheck` for
Prisma generation, Next route type generation and TypeScript together.
`pnpm check:deadcode` checks files, dependencies and import resolution; full
`pnpm exec knip` also exposes unused exports for review. The config explicitly
includes operational scripts, standalone acceptance checks and the UI fixture
so string-loaded entrypoints are not mistaken for dead code.

`pnpm test:db` loads `.env` when present and enables the full default suite's
PostgreSQL cases. It accepts `TEMPOBUILDER_TEST_DATABASE_URL`, or derives the disposable
`tempo_acceptance` database from a local `DATABASE_URL`. It refuses remote hosts,
other ports and explicit non-disposable database names before running tests;
it never starts, resets or seeds a database. Database tests create/drop isolated
schemas and require local PostgreSQL on port 55432. `pnpm test` remains available
without a database, with persistence cases explicitly skipped. Before finishing behavior changes
run `pnpm test`, `pnpm lint` and `pnpm build` when allowed by the environment.
The build **deploys migrations**: confirm the target database first.
`pnpm exec next build` is a bundle-only check and must be labeled that
way. See [operations](OPERATIONS.md) for dependency preflight and client generation.
Prose-only edits need reference/source checks and `git diff --check`, not a
migration-bearing build or application tests.

A whole test file can fail at `1:1` with only `'test failed'` and no failed
subtests. Rerun with `--test-reporter=tap`. If it shows `signal: 'SIGKILL'`, the
environment killed the process; no test failed. Inside agent sessions on the
maintainer's T3 host, busy test process trees are sometimes SIGKILLed: about 2
in 10 `pnpm test` runs, more with parallel suites. The same suites pass from a
standalone systemd service. Rerun and record the rerun. Do not lower the test
concurrency to hide it.

Use an isolated disposable **PostgreSQL** database with current migrations for
persistence, missing-record, rollback, uniqueness and concurrency checks.
Historical SQLite evidence does not certify current PostgreSQL behavior;
permissive mocks and source regex checks alone cannot prove transactional behavior.

When changing the database driver or Prisma CLI, run the migration-bearing
build against disposable PostgreSQL and check schema drift with
`pnpm exec prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code`.
Exercise credentials sign-in and ride save and review against that build. For
runtime connection changes, also exercise a transaction pooler with TLS and
check that timestamp values survive backend reconnection.

`tests/postgres-recovery.acceptance.ts` is an explicit integration check, outside
the unit-test glob. It requires the disposable local database named
`tempo_acceptance` on port 55432 and rejects other targets. Apply current
migrations there, set DATABASE_URL/DIRECT_URL for that process, then run
`node --experimental-strip-types --test tests/postgres-recovery.acceptance.ts`.
It creates/cleans its own synthetic accounts and covers concurrent creation,
stale edit claims, rollback after block removal, Profile conflicts
and session-version revocation. Never point it at a real account database.

`tests/postgres-deletion.acceptance.ts` uses the same disposable-only guard.
Run explicitly with `node --experimental-strip-types --test
tests/postgres-deletion.acceptance.ts`. It verifies account and dependent data erasure, preservation of independent Community copies,
durable attempt throttling, stale sessions, Google proof expiry, provider outage,
transaction rollback and simultaneous deletion. Live Google/Strava callbacks
require separate acceptance; do not delete a real account to verify this flow.

`tests/http-deletion.acceptance.ts` additionally requires a local production
server at `http://localhost:3100` with the same disposable DATABASE_URL/DIRECT_URL
and AUTH_URL/NEXTAUTH_URL set to that origin. It creates its own account and
checks actual credentials sign-in cookies, cross-site rejection, password
confirmation, session revocation and removal
of the export endpoint. Run using Node's experimental strip-types test mode.

`pnpm test:ui` exercises ride recovery in Chromium at phone and desktop
widths with stubbed workout and ride-save responses. It advances the ride while
offline using the page timer fallback, waits for each five-second IndexedDB
snapshot for a minute, then crashes the renderer four seconds into the next
interval without a page hide. It checks the last completed snapshot, paused
restore, a failed save followed by retry, and confirmation before discard.
The desktop-width fixture starts a workout during a free ride and saves the
recovered recording to that workout. It also verifies a readable localStorage
fallback when IndexedDB is blocked, recovery of a save receipt, and backup-only
access when a browser lacks Web Locks.

## Repeatable performance checks

- With the same disposable test URL as `pnpm test:db`, run
  `node scripts/benchmark-workouts.mjs`. It compares full and list reads of
  120 saved workouts, checks card equality and reports median read time over
  11 runs and JSON sizes for materialized records.
- After the production bundle build, run `node scripts/benchmark-bundle.mjs`
  for raw and gzipped JavaScript across all client chunks. This includes
  chunks a given route may never request.
- Run `node --test tests/activity-review.acceptance.mjs` for Chromium chart
  interaction checks and cursor timings on a synthetic two-hour ride. Compare
  timings on the same machine under similar load.

## Device and Strava simulators

[SIMULATORS.md](SIMULATORS.md) describes the virtual trainer, sensors and Strava server. Unit tests in
`tests/dev-sim-*.test.ts` check the encoders against hand-computed byte vectors, round-trip them
through the app's parsers and run `RideDeviceManager` against the virtual stack. `pnpm sim:ride` and
`pnpm sim:strava-flow` drive full rides in a headless browser against a local dev server (opt-in).
After `pnpm exec next build`, `pnpm check:no-sim-in-prod` proves no simulator code is in the build.

## Workout creator browser regression

Run `node --test tests/workout-creator.browser.acceptance.mjs` against a local
server started with a disposable database. Set
`TEMPOBUILDER_CREATOR_ACCEPTANCE_URL`, `TEMPOBUILDER_CREATOR_ACCEPTANCE_EMAIL`
and `TEMPOBUILDER_CREATOR_ACCEPTANCE_PASSWORD` to the loopback server and its
seeded test account. Set `TEMPOBUILDER_CREATOR_BROWSER_CHANNEL=chrome` to use
system Chrome. The test checks both phone widths and simulates a keyboard
resize through the visual viewport while the sheet input has focus.

## Accounts and evidence

A dedicated local Athlete account was used on the configured Neon branch.
If present, its credentials are in gitignored
`.opencode/visual-test-account.local.md`; never copy them into tracked docs.
On another machine create a disposable personal account through signup.
Confirm the database is appropriate for test data; do not seed/reset an existing
branch to gain access. Record created data and restore review-only preferences.

Record dates, commands, actual outcomes, routes, themes, viewports, data source
and limitations. Distinguish authenticated routes, synthetic fixtures,
user-reported production behavior and live integrations. Screenshots support
interaction/persistence checks; they do not replace them.

## Athlete Workouts

Check at 390px and 1440px with local Athlete accounts with and without saved
workouts. Verify the default tab, arrow-key selection, explicit tab URLs, browser
Back, and Workouts access from the top bar. Search and filter the Public
library, then reload and check the selected tab and filters. At 320, 390, 768,
1024 and 1440px in light and dark themes, choose Longest first with the
keyboard beside Filters. Check the badge excludes sort. Select multiple
filters, including two in one group, and check the dialog count through zero
matches. Clear filters should leave search and sort intact without resizing
the dialog. Check X, Escape and outside dismissal. Switch collections and
check the order persists and only applicable chips appear.

Check that a catalog card opens its detail and that Ride now opens ride setup. From a detail opened through Workouts, Back returns to Public library.

Open **Customize** from a card and a detail page. Check the title, notes,
blocks, and unsaved draft status. Close a clean draft and confirm the owned
workout count stays the same. Edit a new draft, reload, and restore it. Verify the
restored draft takes precedence over the initial catalog values. Save a
customized workout and confirm the owned workout API created exactly one row.
Check the `edit` URL, close the editor to Public library, and delete the test
workout.

## Indoor ride journey

1. Sign up without seed data. Verify the initial 200 W FTP, saving a changed
   value and skipping setup with a separate account. Confirm Profile and Home.
   Check both sample previews and reduced-motion behavior.
2. Create, save and reopen a workout. A 300-second block repeated four times
   shows 1,200 seconds. Verify reorder, targets, undo/redo and draft recovery.
   Pick Ride now from the saved workout and from the public library.
3. Pair a trainer and optional sensors. Try both a workout and Free ride.
   While recording, start or switch a workout and confirm that the timer and
   recording continue. Try the route without devices.
4. Save and reopen My activities after refresh. Confirm one saved activity,
   measured traces, ridden blocks and result notes. Confirm a failed save can
   be retried and that a second account cannot read or change the result.
5. Connect Strava from Settings. Check the Post to Strava flow, upload status
   and the link to the posted activity with a dedicated test account.

## Integration acceptance

| Area | Required checks |
|---|---|
| Workout creator | Template and nested interval saves, desktop and phone reopening, field validation, sheet clearance, and Save and ride |
| Strava | Connect with `activity:write`; return to Settings or the ride; preview, upload, poll, retry and verify the link in My activities and review; disconnect and confirm revocation |
| Community workouts | Publish, browse, save an independent private copy, make private, and reject unauthorized mutations |
| Auth | Configured recovery email delivery, expiry/single use/session invalidation and optional Google OAuth |

## Responsive and accessibility acceptance

Check actual routes in both themes at desktop, 768px and 320–430px. Include
empty/populated/long content, expanded tables, overflow, 200% zoom/text scaling,
keyboard/focus, names/labels, landmarks, contrast, reduced motion and non-color
feedback. Shell checks include the three destination links and current state,
account popover focus and Escape, responsive layout and theme persistence.

On phones, check Ride, Workouts, Activities and Profile. Verify top-bar
labels, history filters and pinned Profile save state.

Physical iOS Safari and Android Chrome checks include portrait/landscape,
safe areas/browser chrome, keyboard/autofill, one-handed reach,
Live sleep/lock/resume and VoiceOver/TalkBack on a
representative lower-memory phone. Desktop emulation does not close those gates.
