# Architecture

This document describes the current implementation. The source code, tests, and
`prisma/schema.prisma` remain authoritative.

## Product Priority

Tempo centers on indoor cycling, as defined in
PRODUCT.md. Every account is a personal account, and the `/athlete/*` routes are
its workspace. Services enforce account ownership on private data.

## Runtime Shape

Next.js 16 App Router renders pages under `app/`. Authenticated pages use the
grouped `(app)` layout, which loads the current user, redirects signed-out
visitors to `/login`, and mounts `components/AppShell.tsx` with the profile
menu's name, email and admin flag. Server pages read
through `lib/` services. Client components own drafts and call API adapters for
mutations.

`getCurrentUser` (`lib/auth-session.ts`) is wrapped in React `cache()`, so a
page, its layout and its metadata share one identity read per Server Component
render. Nothing is cached between requests, and route handlers check every call.

A session check that cannot reach the database grants nothing for that request.
`auth.ts` also keeps Auth.js from deleting the session cookie then, so the rider
is not signed out; only a session found revoked is cleared.

Next sends `app/not-found.tsx` with every route. It renders links only through
client components such as `components/NotFoundHomeLink.tsx`; a `next/link`
rendered there from a Server Component makes athlete pages download Home's
chunks.

Workouts hosts the shared creator in `components/workout-creator/` for new,
owned, built-in and Community workouts. It uses one editor at desktop and phone
widths and keeps Workouts navigation and draft recovery in `WorkoutLibraryClient`.

Most API routes guard the session with `lib/api-auth.ts`, parse transport input
with `lib/route-params.ts`, and delegate business behavior to a domain service.
The signup route is the intentional authentication exception and owns its
one-time account creation flow directly.
`readJsonObject` verifies only the transport object shape and returns unknown
properties. Domain services validate session edits before database access:
`lib/session-editor.ts` and the existing domain validators retain title, target, duration and outcome
rules, and existing service queries retain ownership and authorization checks.


## Routes

### Public and authentication

- `/` - signed-out welcome and signed-in Home redirect
- `/login`, `/signup`, `/forgot-password`, `/reset-password` - credentials authentication and one-time credential recovery

### Athlete

- `/athlete` - Ride home with Free ride, recent saved or Community workouts, setup progress and recent recorded rides
- `/athlete/setup/[step]` - focused FTP, Strava, Trainer and Done pages. Account steps come first; pairing is last and optional, and browsers without Bluetooth are told to pair on a computer. FTP uses the Profile API, Strava uses the upload OAuth flow with a fixed setup return key, and trainer pairing is remembered on the current device.
- `/athlete/welcome` - skippable setup. `lib/onboarding-service.ts` saves optional
  cycling FTP and the once-per-account completion marker in one transaction.
- `/athlete/workouts` - owner-scoped unscheduled workouts, the read-only
  Public library tab, and the Community tab of workouts other athletes share,
  with URL-synced catalog filters. `?customize=<slug>` opens
  an unsaved draft. Saving uses the owned-workout API. The saved and Community
  lists receive card summaries (`lib/workout-card.ts`), never blocks; the page
  sends blocks only for the `?edit=` workout.
- `/athlete/workouts/community/[id]` - a shared workout's profile with Save to My workouts
- `/athlete/library/[slug]` - catalog workout profile, Ride now and Customize
- `/athlete/ride` - retired Ride home; `next.config.js` permanently redirects it to `/athlete` for older desktop releases and bookmarks
- `/athlete/session/[sessionId]` - read-only workout profile, block inspector and outcome review; `lib/session-structure.ts` groups identical instructions, `lib/workout-profile.ts` unrolls them into the shared `components/WorkoutProfile.tsx`, and `components/SessionStructure.tsx` owns selection and disclosure
- `/athlete/live/[sessionId]` - local countdown-based block execution and explicit completion
- `/athlete/ride/free` - the same ride screen opened without a workout (free ride); a workout can be started from it mid-ride
- `/athlete/ride/[sessionId]` - indoor bike ride for BIKING sessions: targets-only timer or Web Bluetooth trainer/HR/cadence with ERG targets, 1 Hz recording checkpointed on the device and saved through `POST /api/activity-imports`
- `/athlete/activity` - recorded ride history, with a URL name filter, pagination, matching totals and Strava upload status
- `/profile` - rider profile
- `/customize` - personal rider and bike appearance for the 3D course
- `/settings` - Strava connection and desktop app links

### API areas

- `/api/auth/*` - Auth.js, signup, and rate-limited password recovery
- `/api/account/*` - account profile and preferences, signed-in password and email changes
- `PUT /api/account/rider-look` - replace the signed-in rider’s complete set of available appearance choices
- `/api/athlete/workouts/*` - standalone personal workouts; GET `[sessionId]` returns one with its blocks when the list's Edit opens it
- `/api/athlete/workouts/[sessionId]/visibility` - make a saved workout public or private
- `/api/athlete/community/workouts/[id]/copy` - save your own copy of a public workout
- `/api/athlete/ride/workouts` and `/api/athlete/ride/workouts/[sessionId]` - saved bike workouts to start mid-ride and one workout’s ERG targets
- `/api/athlete/library/[slug]/ride` and `/api/athlete/workouts/[sessionId]/start` - open independent workout copies for riding
- `PATCH /api/athlete/sessions/[sessionId]/completion` - save Block timer results
- `POST /api/activity-imports` and `GET /api/activity-imports/[activityId]` - save a ride recording and load its telemetry for review
- `DELETE /api/athlete/activities/[activityId]` - owner-scoped deletion of a recorded ride
- `/api/strava/{connect,callback,connection}` - per-user OAuth and disconnect; a connection started from ride review returns there after OAuth
- `/api/desktop/oauth` - starts the external-browser leg for Google sign-in or Strava linking. Normal browser OAuth uses the same existing callbacks.
- `/api/athlete/activities/[activityId]/strava` (GET post preview, POST upload) and `/tcx` (TCX download) - posting a saved activity to Strava

## Service Ownership

| Area | Owner | Responsibility |
|---|---|---|
| Authentication | `auth.ts`, `proxy.ts`, `lib/auth-session.ts`, `lib/auth-session-identity.ts`, `lib/api-auth.ts`, `lib/password-reset-service.ts` | Session shaping, redirects, current-user access, signed-in API guards, and one-time password recovery |
| Admin usage | `lib/admin-usage-service.ts`, `app/(app)/admin/UsageStats.tsx`, `app/(app)/admin/AccountList.tsx` | Counts accounts, recent sign-ins, and saved completed sessions of at least five minutes. Lists each account's name, email, latest sign-in and sign-up time. Aggregates run in the database after the existing admin access check. Day and Monday-start week boundaries use the admin's request time zone |
| Account | `lib/account-service.ts`, `lib/account-credentials-service.ts` | Profile, performance profile, and overview preference reads/writes; signed-in password and email changes checked against the current password |
| Athlete reads | `lib/athlete-service.ts` | Home, history and session detail. History and detail select the activity fields they render. The recorded review loads samples separately. |
| Workout block metrics | `lib/workout-block-metrics.ts` | Persisted block conversion and canonical repeated durations and load. |
| Library | `lib/workout-library-service.ts`, `lib/workout-card.ts`, `lib/compact-profile.ts` | Unscheduled owner-scoped workout definitions; the card fields lists send to the browser and the tuple form of intensity shapes (Workouts cards and the workout picker). A card carries a content fingerprint so draft recovery can drop an unchanged draft without blocks |
| Activity navigation | `lib/activity-navigation.ts` | Validated history filters, page size, and pagination URLs. `createActivitySearch` owns the search draft, the requested filters and the debounced search; a link or Back/forward cancels a pending one |
| Workout content | `lib/workout-creator/tree.ts`, `lib/session-editor.ts`, `lib/workout-blocks.ts` | Authoring tree, legacy grouping, executable blocks, normalization and persistence |
| Targets and metrics | `lib/workout-targets.ts`, `lib/workout-target-resolution.ts`, `lib/workout-zone-intensity.ts`, `lib/profile-training-zones.ts`, `lib/performance-profile.ts`, `lib/account-service.ts`, `lib/session-math.ts`, `lib/planned-power-load.ts`, `lib/tempo-blocks.ts` | Relative target catalogs, profile-backed zone calculations and persistence, zone presets and classification, derived metrics, and timeline segments |
| Session outcomes | `lib/athlete-completion-service.ts`, `lib/session-load.ts` | Block timer completion, recorded load and outcome source. |
| Ride persistence and review | `lib/activity-import-service.ts`, `lib/athlete-service.ts`, `lib/activity-review.ts`, `components/RecordedActivityReview.tsx` | Validate recordings, deduplicate checkpoint saves, persist telemetry and workout visits, and read owner-scoped history and review |
| Strava posting | `lib/strava-post-service.ts`, `lib/strava-post.ts`, `lib/tcx-writer.ts`, `components/StravaPostAction.tsx`, `components/StravaUploadStatus.tsx` | Preview (editable title and description), TCX from saved recorded data, `POST /uploads` plus polling, duplicate linking, one post per activity (`Activity.stravaPost*`), `activity:write` scope checks |
| Strava OAuth | `lib/strava-service.ts`, `app/api/strava/{connect,callback,connection}`, `app/(app)/settings/StravaConnectionSettings.tsx` | User-scoped upload permission, encrypted token storage, refresh and disconnect |
| Indoor rides | `lib/ride/*`, `app/(app)/athlete/ride/[sessionId]/*` | Pure BLE characteristic parsers and FTMS control encoders, ride plan (ERG midpoint watts, warm-up/cool-down ramps, free ride without power target), recorder/summary/import payload/checkpoint; client-only Web Bluetooth manager with backoff reconnect and crash-safe local storage. **One recording per ride**: `RideRecording.segments` splits one sample/lap stream (global timer offsets) into contiguous `workout` and `free` segments; a segment change closes the lap, ERG on/off is per-sample state (`tgt`), not a segment. Free ride holds `freeWatts` with ERG or the trainer's flat-road simulation without it. The saved activity covers every segment and has a single entry in My activities. The server selects the primary from workouts that meet the completion threshold. A recording without a qualifying workout saves as Free ride. `recording.sessionId` is the workout the ride was opened for (null for a free ride) and only names the checkpoint. `lib/ride/ride-workout-service.ts` loads a workout's plan for the page and for starting one mid-ride; persistence reuses `activityImportService.importForUser` |
| Ride entertainment | `components/ride/entertainment/*`, `lib/youtube/*`, `app/api/youtube/{video,status}`, `app/(app)/athlete/ride/send`, `lib/ride/virtual-course.ts` | Optional middle stage on the active ride, loaded on demand. YouTube (desktop widths only): riders browse YouTube itself and bring a video in through the Send to Tempo bookmark (`lib/youtube/send-to-ride.ts`: a popup at `/athlete/ride/send` posts on `BroadcastChannel('tempo-ride-youtube')` and waits for an ack from the ride tab), a dropped or pasted link, or a `tempo-ride://video` link to the desktop app (`window.tempoDesktop.youtube.onVideo`). `useYouTubeInbox` in the ride screen collects all four. `createYouTubeVideoService` checks each video server-side with one `videos.list` call (made for kids, embeddable, live), cached for an hour with a per-user upstream rate limit; no search calls. `YOUTUBE_API_BASE_URL` (a local stub) is ignored in production. Routes use `requireSignedInUser` and never expose the key. Production without `YOUTUBE_API_KEY` never embeds: videos open on YouTube. Riders agree to YouTube's terms and privacy notice (`youtube-consent.ts`, `YouTubeNotice.tsx`) before the first lookup or embed. The client embeds only `youtube-nocookie.com/embed`, controls it in browsers with YouTube's IFrame Player API script, loaded with the first player (`iframe-api.ts`; in the desktop app that script would run next to the recording bridge, so the player there is uncontrolled) and never draws over the player. Course uses shared physics in `virtual-course.ts` for recording and display. Checkpoints carry the course revision so older rides keep their elevation profile. The lazy course view owns Three.js and falls back to 2D canvas for reduced motion or unavailable WebGL. RideClient supplies current and upcoming workout blocks. `lib/ride/rider-motion.ts` decides where the 3D rider is each frame, including stops and remounts; `course/nordic.ts` only draws it. `course/looks.ts` gives every course id its mood and map |
| Riding with others | `lib/ride-together/*` (shared by app and service), `lib/ride-together-service.ts`, `app/api/ride-together`, `realtime/`, `components/ride/together/*`. Positions are never written to PostgreSQL. A group moves a follower's place on the road, not their ride: `roadM(recording)` (`distanceMeters` plus `course.roadShiftM`) drives gradient, elevation, trainer incline, scenery, map and live position, while samples, totals, TCX and Strava keep the rider's own `distanceMeters`. `course.climbShiftM` keeps recorded elevation continuous across shifts and shrinks only while the road descends, so it adds no climbing. Chat goes over the same connection to the course's Durable Object, which keeps the last 50 messages in memory only, never in PostgreSQL, until the last rider leaves or the service restarts. Chat updates do not re-render the ride screen |
| Workout catalog | `lib/workout-catalog/*`, `components/library/*`, `lib/started-workout-service.ts` | Read-only built-in workouts, stable slugs, filtering and conversion to editor blocks. Ride now opens an independent copy. Customize opens a draft that saves to My workouts. |
| Community workouts | `lib/community-service.ts`, `components/library/CommunityWorkoutsBrowser.tsx` | Owner-only publishing and unpublishing, public workout browsing and independent private copies. |

The ride client uses `lib/ride/trainer-command.ts` to decide when to update its
desired trainer mode and hands it to the Web Bluetooth manager
(`lib/ride/bluetooth.ts`). Each FTMS trainer connection gets one
`FtmsControlSession` (`lib/ride/ftms-control.ts`) for control-point
request/response matching, timeouts and retries; it replays the latest desired
command after a reconnect.

The ride page saves a finished ride through `lib/ride/ride-save.ts`, which owns
the attempts, the waits and the order around the confirmed save. The page and
the unsaved rides list read the server's answer with `readRideImport`
(`lib/ride/ride-upload.ts`). In `lib/ride/ride-sync.ts`, `chooseRecovery` picks
the copy a ride page offers and `listRideCopies` the copies the list shows.
These rules differ on purpose.

Ride checkpoints use `lib/ride/recording-store.ts` and
`lib/ride/checkpoint-db.ts`. The checkpoint store and backup download share
`lib/ride/checkpoint-codec.ts` for encoding, validation and recording v1 upgrades.
A snapshot holds the full recorder metadata and raw
samples, with the same per-account key for a workout ride or the free-ride entry.
The writer stores the first recorded second and requests another snapshot
every five seconds while recording, skipping periodic writes while busy.
Pause, finish and control changes request an immediate checkpoint, and
page hide requests a final write. IndexedDB is the primary browser store, with
localStorage for fallback and legacy reads. The desktop app also writes the
snapshot through its existing disk bridge. Recovery selects the newest valid
copy, checks ownership before exposing unowned legacy data, and restores paused.
A ride page and notice actions use the same exclusive Web Lock. Browsers
without Web Locks can read and export existing checkpoints. When a storage
backend is unreadable, a partial save keeps the device copies and resume waits
until all stores can be checked. Recovery seals the recorded laps and segments
at the checkpoint without consulting the current workout plan. A save receipt
identifies older copies of the saved recording until cleanup succeeds. On the
server, a recording’s save fingerprint is its start instant, so every checkpoint of
one recording resolves to the same activity even when the receipt is unreadable
(Ride activities saved before this fingerprint are matched by exact start);
a copy longer than the saved activity is refused and kept on the device. Upload
errors preserve the checkpoint and discard requires explicit confirmation.

The server keeps its own copy of a ride in progress (`RideDraft` and append-only
`RideDraftChunk`, owner `lib/ride-draft-service.ts`, browser side
`lib/ride/ride-sync.ts`, routes under `/api/athlete/ride-drafts`). Writes append
only to the exact seconds the server holds, proven by a rolling digest. Saving or
discarding closes the draft as a marker that refuses late writes. A recording
shorter than the draft can restore is not saved over it. Recovery prefers the
draft when it holds more of the ride than the device. See
[ride recovery](docs/RIDE-RECOVERY.md).

### Real street courses

Tempo owns the selected streets in `lib/ride/loops/`, the course registry,
the renderer and the deployed scenes. [Real rides](docs/REAL-RIDES.md)
describes how `scripts/ride-import.mjs` uses a local map checkout to generate
a loop or refresh its scenery. This is the only integration. Builds, tests
and runtime use committed files, with no map service or checkout.

## Data Ownership

`prisma/schema.prisma` defines users and Auth.js accounts, password reset and
rate limiting, feedback, workouts and ride sessions (`Session` and `Block`),
recorded outcomes (`Activity` and `ActivityWorkoutLink`), Strava connections,
and ride start, workout save and Community copy receipts.

The retired planning, event, sharing and Strava inbox and webhook tables were
removed by a drop-only migration. Existing sessions and activities remain,
including hidden legacy rows.

- Accounts have no role. Any signed-in account, from credentials signup or Google sign-in, uses the personal workspace directly; services enforce ownership of private data.
- `User.sessionVersion` invalidates older JWT sessions after a password reset or a signed-in change to the password or email. Server auth checks the version and loads the current database email, which also determines `ADMIN_EMAILS` access. After a signed-in change, the route passes a 60-second, `AUTH_SECRET`-signed proof (`lib/auth-session-rotation.ts`) to `unstable_update` to keep the initiating session signed in.
- `User.lastSignInAt` records the latest successful sign-in for aggregate reporting. It is updated only when issuing a fresh session and is removed with the account. Existing sign-ins are not backfilled.
- Auth.js looks up the session subject through its adapter before it invokes the JWT callback for Google sign-in. The adapter resolves that subject only when the decoded session version matches the user row. Linking to an existing account checks the version again under a user-row lock before storing the link.
- `User.riderLook` is nullable JSON. Only Customize and the initial free and
  workout ride pages request it. `readLook` fills missing or unavailable parts
  from defaults. Both rides pass the look through `RiderLookContext` to the
  same `createCyclist` used in Customize, or to the 2D `CourseScene`.
  The route rejects a changed account with 409. The account service validates
  the full look with `isRiderLook` and updates only the authenticated
  user's look, preserving the Profile and FTP revision in `User.updatedAt`.
  Deleting the account removes its look. On application rollback, leave the
  nullable column in place so saved choices survive.
- `User.performanceProfileJson` is read and written through `lib/account-service.ts`. It stores maximum heart rate and cycling FTP and threshold heart rate; normalization keeps those values from version 1 profiles and drops the running and swimming fields older profiles carried.
- `Session` stores reusable workouts and independent ride copies. A ride copy has an `athlete-started` source and gains its date when saved. Saved library workouts remain reusable.
- `Block` is the executable source for workout content and derived metrics.
  The workout service writes the creator tree in `Session.structureJson` with
  its expanded blocks in the same transaction. Use the tree when it expands to
  those blocks. Group older or mismatched rows with the existing flat grouping.
- A block can carry a cadence target, coaching note, and a resistance or free
  ride setting. An explicit ramp direction uses the stored, sorted power range
  as ordered endpoints. Older warm-up and cool-down ranges keep their original
  direction. Ride and Block timer use the same ordered blocks.
- Planned cycling TSS sums duration-weighted squared FTP fractions across blocks and rounds once. Steady power ranges use their midpoint. Explicit ramps and legacy warm-up and cool-down ranges integrate the squared power of a linear ramp. Free ride contributes elapsed time. Relative targets provide the FTP fraction directly, and absolute targets use the athlete's current FTP when available. Other active blocks use zone factors. Catalog cards and session reads share the power calculation, and ride setup uses the session estimate.
- `Block.kind = pause` represents a seconds-based rest between efforts. It contributes elapsed duration but no zone distribution or training load; the shared pattern helper inserts it only between blocks or repeats (UI term; code calls them sets).
- The workout editor's zone presets live in `lib/workout-zone-intensity.ts`. `lib/profile-training-zones.ts` mirrors Olympiatoppen's HRmax calculator for I-1â€“I-5. Targets are power (`ftp`), heart rate (`threshold-hr`, `max-hr`) or RPE; a stored pace target from before the cycling refocus reads as no target. `ftp` and `max-hr` block references remain generic in stored workouts; resolve them against the current user's profile in the workout/session UI. Fine adjustments can reclassify a block's zone. Existing targets change only when their relative profile reference is resolved or a user edits/reapplies a preset.
- `Activity` stores outcomes with `recordedWith` set to `ride` for Ride recordings or `live` for Block timer results.
- The Ride recorder snapshots the block at lap start. `Activity.rideExecutionJson` keeps workout and free-ride segments on one timer. At save, the import service checks the athlete's timed prescription and caps credited time per step at its planned length. A workout counts when the capped sum is at least 50% of its timed duration. The workout ridden most among the qualifying workouts supplies the primary `Activity.sessionId` when it is an unfinished started copy owned by the rider. Each additional started copy completed in the ride gets an `ActivityWorkoutLink` with ridden time and compliance. The activity title, stored in `importTitle`, follows the qualifying workouts in descending ridden time. Home and My activities show the primary entry, and session detail resolves links to the same recording. Time and measured power TSS count once per activity.
- The ride save stores normalized samples and laps in `Activity.telemetryJson`. A started copy takes the ride day when saved. Deleting the recording removes its primary session and reopens any additional started copies as undated. Older Calendar workouts linked to the recording are removed with it. Completed sessions show recorded load when available.
- `lib/activity-review.ts` groups measured ride samples by workout and ridden block. `Activity.traceJson` stores compact power and heart rate traces for My activities and Home, with lazy backfill for older recordings. History search includes the primary title and every workout ridden.
- Posting to Strava uses the saved activity title and describes each workout and free-ride range on the timer. It writes one TCX using samples from `Activity.telemetryJson`, with a lap per block visit and free-ride span. The service calls Strava’s `POST /uploads` and polls `GET /uploads/{id}`. A claim on `Activity.stravaPostStartedAt` (90 s) stops parallel uploads; `stravaPostUploadId` keeps an upload that was still processing so a retry polls it instead of uploading again; `stravaPostActivityId` marks the activity as posted (a "duplicate of activity N" result links to N). Upload requires recorded samples from a Tempo ride. Strava's public API cannot attach photos, so the chart is offered as a download. `STRAVA_API_BASE_URL` (localhost only, ignored in production) points the Strava client at a local stub.
- Strava connections belong to one Tempo `User.id` and one Strava athlete ID. OAuth tokens are AES-GCM encrypted with a server-only key. New connections request `activity:write`. Disconnect removes local credentials and attempts provider revocation.
- Desktop OAuth starts in the trusted site in Electron so Auth.js and Strava set their existing flow cookies there. The system browser gets a marker tied to the provider and state, then receives an encrypted, two-minute receipt bound to the callback's site and path. The desktop app accepts the receipt only for its pending flow and returns it to that callback. Google still checks Auth.js state and PKCE. Strava still checks the signed-in user and the state cookie before linking.
- `PasswordResetToken` stores one hashed, 30-minute reset token per credentials account, plus a per-account email cooldown and hourly send limit. Resend delivery requires `RESEND_API_KEY`, a verified `PASSWORD_RESET_FROM_EMAIL`, and an HTTPS `AUTH_URL` in production. Issuance and redemption lock the user row before modifying its reset token. An email change increments the session version and deletes the reset token in the same transaction, so a reset link sent to the previous address cannot authorize a reset after the change.

## Safe Extension Rules

1. Keep all week calculations Monday-based.
2. Find and extend the existing owning service before adding Prisma logic to a route or page.
3. Start a ride with a copy of a reusable workout. Keep the library workout available for another ride.
4. Use the shared creator and preserve executable block order for new workout authoring.
5. Read and write personal training metrics through `account-service`; keep profile-derived workout targets as relative profile references so copied content resolves per user.
6. Keep recorded telemetry immutable. Block timer completion belongs to `athlete-completion-service`.
7. Keep independent started copies in `started-workout-service`. Each copy carries its own blocks.
8. Read ride history from recorded telemetry and execution.
9. Keep Community publishing explicit. Never include Activity, private notes, RPE, ownership, or relationship data.
10. Creator saves validate the tree server-side and derive the flat blocks in the workout service.
11. Derive the user's "today", week and overdue boundaries from their IANA zone: read it with `getRequestTimeZone()` (`lib/request-time-zone.ts`, the `tempo-tz` cookie kept current by `components/TimeZoneSync.tsx`, UTC until reported) and compute with `lib/user-time.ts`. Never use the server clock's local day; stored session dates keep their UTC-midnight day convention.
12. The app is called Tempo; the full name, Tempo Ride, is for the privacy page, downloads, password emails, document titles and the share image. It was called Tempo Ride, Wattonaut and TempoBuilder before. Names that live outside a single deploy stay as they are unless a change migrates them on purpose: the `tempo-ride://` scheme, desktop app ID `app.tempo.ride`, the `Tempo Ride` data folder, the `persist:tempo-ride` session, `tempo-ride.desktop`, and `window.tempoDesktop` (installed apps up to 0.3.0); installer names are `Tempo-Ride-*`, and releases also carry copies named `TempoBuilder-*`, because apps from 0.4.0 to 0.6.0 only find updates under that name. The desktop app's product name is Tempo and the website calls it "the desktop app"; browser storage and cookie keys starting `tempo` (theme, menu, time zone, drafts, ride checkpoints and live progress); Strava external IDs `tempo-activity-<id>`; and the local `tempo_dev`/`tempo_acceptance` databases. "Tempo" as a training intensity (zone 3, `TempoZone`, `lib/tempo-blocks.ts`) is a different word. Wattonaut and TempoBuilder left nothing persisted: their cookies were short-lived sign-in cookies, and the YouTube bookmarks people already saved still open the same `/athlete/ride/send` path (only their popup text has the old name until re-dragged).

## Persistence and verification

`lib/draft-recovery.ts` owns bounded, versioned browser recovery. The shared hook
uses an account/surface/resource key and independent mount writer identities;
adopting a draft must not erase a newer snapshot written by the original tab.
Browsers without the Navigation API also keep Customize drafts so riders can
restore changes after Back. Workout, Profile and Customize drafts expire after
seven days. Content-bound Live checkpoints expire after 24 hours and restore paused. Sign-out clears the current browser's
account drafts. Browser recovery never claims server persistence.

`lib/workout-blocks.ts` owns executable repetition order, step IDs, and the
ordered ID and duration signature used by Live and Ride. Live progress and its
optional timer are decoded together in `lib/athlete-execution.ts`.

`account-service.updateProfile` validates the complete request before one
compare-and-swap write of name, performance profile and supplied preferences.
Ride home uses `athlete-service.loadHomeDashboard` to read cycling workouts,
recorded rides and setup state. Starting a saved or published Community workout
from Ride uses `started-workout-service` to make an independent ride copy.
Profile owns target editing and revision-aware saves. Successful trainer
connections store the trainer name, ID and pairing timestamp locally.

Tempo stores cycling workouts and outcomes. The session editor and ride
save tolerate obsolete sport fields sent by older clients. The database
migration removes remaining non-cycling rows and dedicated sport columns.
`WorkoutSaveRequest` owns user/owner/request uniqueness and normalized-payload
hashes for transactional workout creation. Keep the identity after workout
deletion to refuse accidental recreation on retry. Edits claim the expected
Session revision before replacing blocks inside the same transaction.
`session-editor.createSessionEditorBlockData` shapes canonical serialized blocks
for library authoring and workout starts. It omits source block IDs, rounds
legacy integer target fields and retains decimal targets, repetition, skip state
and order. Do not create another route or service-specific block serializer.

Account controls live separately from the Profile training form. Sign-out
everywhere increments User.sessionVersion; fresh sign-ins read its current
value. Change password and Change email need the current password and share
one per-account attempt limit (`credentialChangeUser`, five per 15 minutes).
Email changes follow sign-up rules (normalized, unused, not in ADMIN_EMAILS)
and are not verified, because there is no email delivery yet; Google-only
accounts don't get either form. Throttled sign-in throws a `CredentialsSignin`
with code `rate_limited` so the sign-in page can say so. `/forgot-password`
checks reset email configuration at request time and explains the alternatives
when it is off. Training export is deferred; no download route is exposed.

`account-deletion-service` owns account erasure. Password attempts reserve a
durable, row-locked counter before bcrypt (five per 15 minutes). Provider-only
Google accounts require signed initial OAuth callback metadata within five
minutes. Final deletion rechecks session version and password hash.
The serializable transaction deletes the account. Foreign keys cascade to its
workouts, activities, account and connection records, feedback and request
receipts. Independent copies other athletes saved from Community remain theirs.
Provider revocation runs after local erasure and an
unconfirmed revocation directs the user to Strava settings. No backup-erasure
or live-provider verification is implied by active-database deletion.

PostgreSQL is the current datasource. `prisma/migrations/` owns committed schema
changes. Pooled `DATABASE_URL` serves the app and direct `DIRECT_URL` serves the
Prisma CLI through `prisma.config.ts`. `lib/prisma-client.ts` builds clients
with the node-postgres adapter. `lib/prisma.ts` owns the shared app client,
whose URL is read when the module loads. Import Prisma types and SQL helpers
from the generated `lib/generated/prisma/client.ts`.
`PlacementRequest` maps a user’s ride start to its workout copy. The start service
uses it for duplicate-safe retries and recording recovery, and Home uses it to
resolve the source of the latest ride.

See [operations](docs/OPERATIONS.md) for setup/deployment and
[current status](docs/agent-workspace/CURRENT-STATUS.md) for unresolved gates.

## Community workouts

Publishing is owner-scoped. Community lists public saved workouts and shows
the author’s first name and last initial. The Workouts page initially loads the count.
Opening Community requests authenticated card pages from
`GET /api/athlete/community/workouts`, ordered by publication time and ID.
The browser filters and sorts the complete collection. A copy is a private workout with its
own blocks. `CommunityCopyRequest` deduplicates retries. A deleted copy
returns a single gone response before a retry can create a new one.

## Recorded ride telemetry

Home, history and review use the start day in the request time zone, falling
back to completion when the start is missing. Home and history defer missing
trace backfills until after the response.

Telemetry v1 stores ride samples. v2 can also store validated laps. Ride
review reads the owner’s telemetry after the page loads. The desktop app and
browser recovery both post the same recording format as an active ride save.

Deleting a ride restores its workouts to their prior status and placement.

## Verification limits

- Auth.js external OAuth integration is optional and not covered by local credentials tests.
- The authentication proxy (`proxy.ts`, Node.js runtime by Next.js 16 default) reads only the signed session cookie and does not query the database. Its redirects are secondary to the service/API authorization checks.
