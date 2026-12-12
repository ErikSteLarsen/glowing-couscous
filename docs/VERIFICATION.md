# Verification and release acceptance

Methods live here; actual results and open gates belong in
[CURRENT-STATUS.md](agent-workspace/CURRENT-STATUS.md). Owners and boundaries
belong in [ARCHITECTURE.md](../ARCHITECTURE.md). Mock/preview fixtures establish
component behavior, not authenticated persistence or live provider delivery.

## Automated checks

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
way. See [operations](OPERATIONS.md) for dependency preflight and DLL locks.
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
tests/postgres-deletion.acceptance.ts`. It verifies credential/provider/webhook
erasure, anonymized share preservation, unshare ownership,
durable attempt throttling, stale sessions, Google proof expiry, provider outage,
transaction rollback and simultaneous deletion. Live Google/Strava callbacks
require separate acceptance; do not delete a real account to verify this flow.

`tests/http-deletion.acceptance.ts` additionally requires a local production
server at `http://localhost:3100` with the same disposable DATABASE_URL/DIRECT_URL
and AUTH_URL/NEXTAUTH_URL set to that origin. It creates its own account and
checks actual credentials sign-in cookies, cross-site rejection, password
confirmation, public deleted-owner rendering, session revocation and removal
of the export endpoint. Run using Node's experimental strip-types test mode.

`pnpm test:ui` exercises ride recovery in Chromium at phone and desktop
widths with stubbed workout and import responses. It advances the ride while
offline, crashes the renderer, and checks the last IndexedDB snapshot, paused
restore, a failed save followed by retry, and confirmation before discard.
The desktop-width fixture starts a workout during a free ride and saves the
recovered recording to that workout. It also verifies a readable localStorage
fallback when IndexedDB is blocked, recovery of a save receipt, and backup-only
access when a browser lacks Web Locks.
A separate case fails the share editor's first workout builder import and checks
that Back and Save stay usable and Try again loads the builder. It simulates the
rejected import; it does not exercise the production chunk loader.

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
Back, and Workouts access from the mobile drawer. Search and filter the Public
library, then reload and check the selected tab and filters. Check that a catalog card opens its detail and that Ride now opens ride setup. From a detail opened through Workouts, Back returns to Public library.

Open **Customize** from a card and a detail page. Check the title, sport, notes,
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
| Guided creator | Pattern choice from recent history, cautious hard choices, authenticated desktop/phone save/reopen |
| Files | FIT/TCX/GPX parsing/errors, duplicates, matching/standalone import, measurements, removal restoring planned work |
| Strava | HTTPS challenge/OAuth return, live webhook, leased retry/recovery, updates/privacy/delete/deauthorization, duplicate-safe explicit import |
| Strava inbox | Visit/explicit refresh arrival, newest-first Needs review/All activities, discard/restore beyond provider recent page, matching/standalone, failure draft retention, dialog keyboard/Escape; no shell polling or automatic arrival dialog |
| Sharing | Public workout previews, sanitization, long content, explicit authenticated intake and unauthorized mutation rejection |
| Auth | Configured recovery email delivery, expiry/single use/session invalidation and optional Google OAuth |

## Responsive and accessibility acceptance

Check actual routes in both themes at desktop, 768px and 320–430px. Include
empty/populated/long content, expanded tables, overflow, 200% zoom/text scaling,
keyboard/focus, names/labels, landmarks, contrast, reduced motion and non-color
feedback. Shell checks include drawer focus return/containment, Escape, inert
content, scroll lock, resize/history cleanup and desktop menu/theme persistence.

On phones, check Home, Workouts, My activities and Profile. Verify the drawer,
history filters and pinned Profile save state.

Physical iOS Safari and Android Chrome checks include portrait/landscape,
safe areas/browser chrome, keyboard/autofill/file picking, one-handed reach,
Live sleep/lock/resume, VoiceOver/TalkBack, and maximum supported imports on a
representative lower-memory phone. Desktop emulation does not close those gates.
