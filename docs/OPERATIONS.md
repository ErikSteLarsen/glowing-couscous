# Setup and operations

Canonical runbook for setup, database deployment and optional integrations.
`package.json`, `.env.example` and service code define commands and environment
names. Never copy real secrets into tracked documentation.

## Install and commands

Use Node.js 26 (declared in `package.json`) and the pinned pnpm
10.34.10. First run `pnpm run setup` to install locked dependencies and generate
Prisma Client into gitignored `lib/generated/prisma`. Build, test and typecheck
also generate the client.

| Command | Effect |
|---|---|
| `pnpm dev` | Generate Prisma Client and start Next.js |
| `pnpm test` | Generate Prisma Client and run Node source/service and architecture tests |
| `pnpm test:db` | Run the same suite with guarded disposable local PostgreSQL coverage; start the database first |
| `pnpm typecheck` | Generate Prisma Client and Next route types, then check TypeScript |
| `pnpm check:deadcode` | Check unused files/dependencies and unresolved/unlisted imports |
| `pnpm lint` | Run full ESLint |
| `pnpm build` | Generate Prisma Client, **deploy database migrations**, build Next.js with Turbopack |
| `pnpm start` | Serve existing production output |
| `pnpm db:migrate` | Apply committed PostgreSQL migrations |
| `pnpm db:push` | Prototype local schema without creating migrations |
| `pnpm db:seed` | Generate Prisma Client, **delete application data**, then create demo data |
| `pnpm db:setup` | Apply migrations and run destructive seed |

## Local Setup

Use `pnpm`.

1. Copy `.env.example` to `.env`.
2. Set a real `AUTH_SECRET`, for example with `openssl rand -base64 32`.
3. Optionally set `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` for Google OAuth.
4. In the project root `.env`, paste the Neon pooled PostgreSQL connection
   string into `DATABASE_URL` and the matching direct connection string into
   `DIRECT_URL`. Keep the surrounding quotes. The pooled host contains
   `-pooler`; the direct host does not. For a local PostgreSQL database, the
   same URL can be used for both values.
5. Review pending migrations, then run `pnpm db:migrate`.
6. Run `pnpm dev`.

For production credential password recovery, verify `temporide.app` in Resend, then
set `RESEND_API_KEY` and `PASSWORD_RESET_FROM_EMAIL` in the server environment and
redeploy. See `.env.example`. Reset links open `AUTH_URL`, or the public site when it is unset.
Until then sign-in shows no Forgot password link, and an admin can set a temporary password:

```bash
DATABASE_URL="<production pooled or direct URL>" pnpm admin:set-password friend@example.com           # dry run: prints the target
DATABASE_URL="<production pooled or direct URL>" pnpm admin:set-password friend@example.com --confirm
```

The script writes a random 16-character password to a new owner-only file
under the system temp directory and prints only that path. It also bumps
`sessionVersion` (signing the account out everywhere) and expires any emailed
reset link. Send the password privately and delete the file. Settings has no
change-password control and email reset needs Resend, so the password stays
until the next reset; suggest Profile → Account → Connect Google instead.
If the database update fails, the file holds an unused password; delete it.

For a fresh, disposable development database only, run `pnpm db:seed` after
the migration to create demo accounts. Seeding deletes existing application
data. If demo sign-in stops working on a previously seeded local database,
check the host and port in `DATABASE_URL` with `pg_isready -h <host> -p <port>`.
If its PostgreSQL container is stopped, start the existing container to restore
access to the seeded accounts and their data.

## Indoor trainer and the desktop app

`/athlete/ride/[sessionId]` uses Web Bluetooth, which needs Chrome or Edge
(desktop or Android) on HTTPS or `localhost`. Chrome and Chromium on Linux turn
it off until `chrome://flags/#enable-web-bluetooth` is enabled, and Brave needs
`brave://flags/#brave-web-bluetooth-api`. Other browsers get a targets-only
ride. `lib/ride/bluetooth-support.ts` names the reason and fix shown in the
Start workout chooser and the ride's Connections dialog. The desktop app turns
Web Bluetooth on itself on Linux. The desktop app is the site in its own
window: it opens the site's Home, and Go → Back, Forward and Home work like a
browser's. When the site can't be reached, it shows its own page and opens the
site again once it answers; see
[Without an internet connection](../desktop/README.md#without-an-internet-connection). Installer links (the public
`/download` page, linked from Settings, and the Start workout fallback) point at
the GitHub release `desktop-v<RIDE_DESKTOP_VERSION>` from `lib/ride/launch.ts`,
so publish that release (push the `desktop-v<version>` tag) before deploying a
website that names a new version.
Optional `NEXT_PUBLIC_TEMPO_RIDE_DOWNLOAD_URL` (build-time, public; the old `NEXT_PUBLIC_TEMPOBUILDER_RIDE_DOWNLOAD_URL` and `NEXT_PUBLIC_WATTONAUT_RIDE_DOWNLOAD_URL` still work) replaces that
base: a folder that serves the five installer file names. While the repository
is private, the GitHub links only work for signed-in collaborators. Unsaved rides are kept in browser localStorage under
`tempo:ride:v1:<sessionId>` until the server confirms the ride save.

## Strava uploads

Register a Strava API application and set `STRAVA_CLIENT_ID`,
`STRAVA_CLIENT_SECRET` and `STRAVA_TOKEN_ENCRYPTION_KEY` in the server
environment. Generate the encryption key with `openssl rand -hex 32`.
Register the callback domain with Strava and set `STRAVA_OAUTH_REDIRECT_URI`
to the public HTTPS URL ending in `/api/strava/callback` if it differs from
the callback derived from `AUTH_URL`.

Athletes can connect or disconnect Strava in Settings. OAuth requests only
`activity:write`. Disconnect removes local credentials and attempts provider revocation. If a token refresh is refused because access was
revoked, the connection is removed and the athlete is asked to reconnect. If Strava does not confirm it, Settings links to Strava’s
connected-app controls.
Disconnecting or detecting revoked access clears the athlete’s Strava upload and activity IDs and posting timestamps in the same transaction as the credentials. Tempo keeps the rides.

Strava limits how many athletes may connect. Tempo counts its Strava connections, shows the count wherever Strava
can be connected, and offers no connection once every place is taken. The limit is 10; when Strava approves more, set
`STRAVA_ATHLETE_LIMIT` in Vercel and redeploy.

### Posting to Strava

Tempo asks only for `activity:write` when connecting.
For an older connection without it, **Reconnect Strava** opens Strava’s consent screen
again and returns the athlete to the activity. Apply `20261123120000_activity_strava_post`
(`pnpm db:migrate`) before deploying. No new production environment variables
are needed. `STRAVA_API_BASE_URL` is a development-only override (accepted only
for `http://localhost` or `127.0.0.1`, ignored when `NODE_ENV=production`) for
running against a local stub; never point it at a real host. Every saved
activity with recorded data also offers **Download .tcx file** (session ⋯ menu)
for manual upload at strava.com/upload/select.

`prisma.config.ts` loads `.env` for the Prisma CLI, so a database-only
`.env.local` is not sufficient for `pnpm db:push`, `pnpm db:migrate`, or
`pnpm db:setup`. `DATABASE_URL` is the pooled runtime URL; `DIRECT_URL` is used
for Prisma migrations and should not use Neon’s `-pooler` hostname.

## Riding with others

`realtime/` is a separate Cloudflare Worker with one Durable Object per course, at `live.temporide.app`.
Tempo signs a 60-second pass; the service checks it and never sees accounts. The feature exists only
when both `RIDE_TOGETHER_URL` and `RIDE_TOGETHER_SECRET` are set, so removing either turns it off.

Locally, put the same secret in `realtime/.dev.vars` (`RIDE_TOGETHER_SECRET=…`) and Tempo's environment:

```bash
cd realtime && pnpm install && pnpm exec wrangler dev --port 8790
RIDE_TOGETHER_URL=ws://127.0.0.1:8790 RIDE_TOGETHER_SECRET=… pnpm dev
node scripts/ride-together-riders.mjs --course lakeside --riders 6   # company to ride with
node scripts/ride-together-riders.mjs --course lakeside --chat       # company that talks and answers
node scripts/sim-ride-together.mjs --help                           # delay, dropped connections and load
```

To set it up again, only after the owner's OK:

1. `cd realtime && pnpm install && pnpm exec wrangler login`, then `pnpm exec wrangler secret put RIDE_TOGETHER_SECRET`
   with a new random value (`openssl rand -hex 32`), then `pnpm exec wrangler deploy`.
2. In Vercel, set `RIDE_TOGETHER_SECRET` to the same value and `RIDE_TOGETHER_URL` to
   `wss://live.temporide.app`, for Production, and deploy `main`.
3. Ride with two accounts on two devices and accept a request.

The app and the service share `lib/ride-together/protocol.ts` and `ticket.ts`. When either changes, deploy the service
right before the app. A restart of the service drops connections for a few seconds; rides go on and groups come back.
The service announces chat when a rider joins, so an app newer than the service shows no chat; still deploy the service
first. A restart or the last rider leaving a course forgets its messages.

Cloudflare's free plan allows 100,000 requests and 13,000 GB-s a day. A course with someone riding uses about
460 GB-s an hour, so the free plan covers about 28 course-hours a day. Past that the service refuses connections until
midnight UTC and rides go on alone. The paid plan is $5 a month.

## Database connections

The app connects with node-postgres through `lib/prisma-client.ts`. The pool
opens up to five connections per server instance, waits up to five seconds
for a connection, and retires idle connections after five minutes. The
runtime uses `schema` (default `public`) and ignores the old Prisma parameters
`connection_limit`, `pool_timeout`, `connect_timeout` and `pgbouncer`.

Use `sslmode=verify-full` on the pooled runtime URL to verify the server
certificate and hostname explicitly. node-postgres 8 also verifies both with
`sslmode=require` under its default semantics. The app maps URL parameters
`channel_binding=require` and `channel_binding=prefer` to node-postgres's
channel binding option, which uses SCRAM-SHA-256-PLUS when the server offers
it and can fall back to regular SCRAM.

Each connection sets its time zone to UTC to preserve `timestamptz` values
through the adapter. Keep the database default in UTC as well.

## Neon and Vercel

The site is `https://www.temporide.app`; `temporide.app` redirects there. Installed desktop apps still open
`https://glowing-couscous-delta.vercel.app`, so both addresses must work. Production therefore sets
`AUTH_TRUST_HOST` but neither `AUTH_URL` nor `STRAVA_OAUTH_REDIRECT_URI`: sign-in returns to the address it started
on. Google needs `/api/auth/callback/google` registered for both addresses. Strava allows one callback domain,
`temporide.app`, so new Strava connections don't work from the old address.

Only `main` deploys. `vercel.json` turns off Vercel deployments for every
other branch, so pushing a feature or release branch makes no preview build.

Functions run in Frankfurt (`regions` in `vercel.json`), next to the Neon database
(`aws-eu-central-1`). A page makes several database round trips, so move both together.

1. Create a Neon project and copy both connection strings from the branch
   connection dialog.
2. Add `DATABASE_URL` (pooled) and `DIRECT_URL` (direct) to the
   Vercel project for every environment where the app will run. Keep the
   direct URL out of client-side code.
3. Add the Auth.js variables from `.env.example`, then deploy. The Vercel
   build runs `prisma migrate deploy` before building the Next.js app.
4. Run `pnpm db:seed` only against a disposable development or preview branch;
   the seed script deletes existing application data before recreating demo
   accounts.

Before deploying `20261212210000_drop_retired_ride_schema`, take a database
snapshot or backup. The migration permanently deletes data in the retired
tables for plans, templates, events, workout removal undo, Strava inbox and
webhook receipts, and share links. It preserves existing session and activity
rows.

### Retire legacy training data

Before deploying `20261214120000_retire_legacy_data`, take a database snapshot
or backup. The migration removes non-cycling sessions, including library
workouts and already-hidden non-cycling Block timer results. It also removes
hidden imported and hand-logged activities and dated sessions without a
surviving recording. Cycling Ride and Block timer outcomes, linked workouts,
and undated cycling workouts are preserved. The migration backfills older
Ride recordings and resets surviving skipped and missed statuses to planned.

Run these read-only counts on the pre-migration schema. The Block timer count
is a subset of the non-cycling session count. The other counts account for the
earlier steps and their cascades. Deleting sessions also removes their blocks
and dependent activities or links.

```sql
SELECT count(*) AS non_cycling_sessions
FROM "Session" WHERE "sport" <> 'BIKING';

SELECT count(*) AS non_cycling_block_timer_results
FROM "Activity" a
JOIN "Session" s ON s."id" = a."sessionId"
WHERE s."sport" <> 'BIKING' AND a."recordedWith" = 'live';

SELECT count(*) AS retired_activities
FROM "Activity" a
JOIN "Session" s ON s."id" = a."sessionId"
WHERE s."sport" = 'BIKING'
  AND (
    a."recordedWith" NOT IN ('ride', 'live')
    OR (a."recordedWith" IS NULL AND
        (a."externalSource" IS NOT NULL OR a."rideExecutionJson" IS NULL))
  );

WITH kept_recordings AS (
  SELECT a."id", a."sessionId"
  FROM "Activity" a
  JOIN "Session" s ON s."id" = a."sessionId"
  WHERE s."sport" = 'BIKING'
    AND (a."recordedWith" IN ('ride', 'live')
      OR (a."recordedWith" IS NULL AND a."externalSource" IS NULL
        AND a."rideExecutionJson" IS NOT NULL))
)
SELECT count(*) AS dated_sessions_without_a_result
FROM "Session" s
WHERE s."sport" = 'BIKING' AND s."date" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM kept_recordings a WHERE a."sessionId" = s."id")
  AND NOT EXISTS (
    SELECT 1 FROM "ActivityWorkoutLink" l
    JOIN kept_recordings a ON a."id" = l."activityId"
    WHERE l."sessionId" = s."id"
  );
```

To roll back, restore the pre-deploy snapshot and redeploy the application
revision that matches that schema.

The PostgreSQL baseline migration creates a new Neon database from the current
schema. It does not convert the ignored legacy `prisma/dev.db` file; migrate
existing SQLite data separately before switching a production user base.

#### Remove retired columns after the rollout

The preparation migration captured legacy start-receipt hash inputs during the
rollout. After the data-retirement deployment was live,
`20261214130000_drop_retired_training_columns` removes the unused Session and
Activity columns and makes `Activity.recordedWith` required. It preserves rides
with execution data, removes legacy activities without a recorder, and keeps
the captured hash inputs on start receipts.

Do not roll back to a deployment that still uses the retired columns without
first restoring a database with the matching schema.

### Monitoring and admin

`instrumentation.ts` logs each server error as one JSON line
(`"event":"server_error"`) without request headers or query strings; read them
in Vercel → Logs. A caught failure to save a ride or write its online copy logs
`"event":"ride_save_failed"`; search and alert on it together with
`server_error` on `/api/activity-imports`. `ADMIN_EMAILS` (comma-separated)
lists accounts that see **Admin** in the app menu. `/admin` lists in-app feedback (Send feedback in the
menu) by status: New, Triaged, Resolved. Feedback is deleted with its account.
Sign-up refuses addresses in `ADMIN_EMAILS`, so an admin address must belong to
an existing account or arrive through Google sign-in. Google joins an existing
password account only from inside it (Profile → Account → Connect Google);
Google sign-in with an email that already has a password shows that hint.

Sign-in allows 100 attempts per client address and 30 per client and email in
15 minutes, and 200 per email per hour from all clients;
sign-up allows 10 per client address per hour. Counters live in `AuthRateLimit`
(hashed keys, no raw email or address) and rows older than a day are pruned
during use, so an erased account's counters expire within a day. A correct
password clears that client's counter for the email.

## Demo Accounts

The seed command creates these local accounts:

| Name | Email | Password |
|---|---|---|
| Mara Holt | `mara@demo.local` | `demo1234` |
| Jonas Berg | `jonas@demo.local` | `demo1234` |
| Sofie Lind | `sofie@demo.local` | `demo1234` |

## Environment troubleshooting

- A missing `lib/generated/prisma` module means the client has not been
  generated; run `pnpm exec prisma generate`.
- Prior checks with intact dependencies used
  `pnpm_config_verify_deps_before_run=false` to bypass pnpm's reinstall preflight.
  Install/restore dependencies if the tree is actually incomplete.
- `pnpm exec next build` checks the bundle separately from migrations.
  Using an existing Prisma Client does not verify generation or deployment.
- The root layout bundles Schibsted Grotesk from `app/fonts/`; production builds
  use that local asset without a Google Fonts request.

Use [verification](VERIFICATION.md) for acceptance and
[current status](agent-workspace/CURRENT-STATUS.md) for evidence/open gates.
