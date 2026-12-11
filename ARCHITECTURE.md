# Architecture

This document describes the current implementation. The source code, tests, and
`prisma/schema.prisma` remain authoritative.

## Product Priority

TempoBuilder centers on independent personal training, as defined in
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

Next sends `app/not-found.tsx` with every route. It renders links only through
client components such as `components/NotFoundHomeLink.tsx`; a `next/link`
rendered there from a Server Component makes athlete pages download Home's
chunks.

Share, Workouts and session detail open the workout builder through
`components/LazyWorkoutBuilder.tsx`, which owns its download, loading state and
retry. Do not import `WorkoutBuilder` directly in a host (a type import is
fine), and keep Back and Save outside it. It assumes one editor is mounted at a
time.

Most API routes guard the session with `lib/api-auth.ts`, parse transport input
with `lib/route-params.ts`, and delegate business behavior to a domain service.
The signup route is the intentional authentication exception and owns its
one-time account creation flow directly.
`readJsonObject` verifies only the transport object shape and returns unknown
properties. `lib/session-write-input.ts` uses Zod to validate canonical session edits
at the service boundary before database access. It preserves provided values, optional fields
and nullable fields without coercion or defaults; unknown keys are stripped.
Existing domain validators retain title, target, schedule, duration and outcome
rules, and existing service queries retain ownership and authorization checks.


## Routes

### Public and authentication

- `/` - signed-out welcome and signed-in Home redirect
- `/login`, `/signup`, `/forgot-password`, `/reset-password` - credentials authentication and one-time credential recovery
- `/share/[token]` - public sanitized workout snapshot

### Athlete

- `/athlete` - Home week overview and latest five saved activities
- `/athlete/welcome` - one-time, skippable setup for a new athlete.
  `lib/onboarding-service.ts` completes setup once per account. The FTP
  update and Calendar placement share the same transaction as the completion
  marker.
- `/athlete/calendar` - unified week/month calendar; `place=workout|template` (with optional `source`) opens placement through the shared planner desk; view settings live in the URL and the `tempo-calendar-totals` cookie
- `/athlete/workouts` - owner-scoped unscheduled workouts, the read-only
  Public library tab, and the Community tab of workouts other athletes share,
  with URL-synced catalog filters. `?customize=<slug>` opens
  an unsaved draft. Saving uses the owned-workout API. The saved and Community
  lists receive card summaries (`lib/workout-card.ts`), never blocks; the page
  sends blocks only for the `?edit=` workout.
- `/athlete/workouts/community/[id]` - a shared workout's profile with Save to My workouts
- `/athlete/library/[slug]` and `/athlete/library/[slug]/schedule` - catalog
  workout profile, start actions, and Calendar placement
- `/athlete/ride` - retired Ride home; `next.config.js` permanently redirects it to `/athlete` for older desktop releases and bookmarks
- `/athlete/templates` - Built-in, My plans and Community tabs (`?tab=`): built-in one-week training plans, your weekly plans composed from saved and public workouts, and plans other athletes share
- `/athlete/session/[sessionId]` - read-only workout profile, block inspector and outcome review; `lib/session-structure.ts` groups identical instructions, `lib/workout-profile.ts` unrolls them into the shared `components/WorkoutProfile.tsx`, and `components/SessionStructure.tsx` owns selection and disclosure
- `/athlete/live/[sessionId]` - local countdown-based block execution and explicit completion
- `/athlete/ride/free` - the same ride screen opened without a workout (free ride); a workout can be started from it mid-ride
- `/athlete/ride/[sessionId]` - indoor bike ride for BIKING sessions: targets-only timer or Web Bluetooth trainer/HR/cadence with ERG targets, 1 Hz recording checkpointed on the device and saved through `POST /api/activity-imports`
- `/athlete/activity` - History for completed sessions, manual logs and imported activities, paginated with URL name/sport filters and matching totals
- `/athlete/import` - activity-file and Strava review/import
- `/athlete/events` - athlete-owned event milestones, targets, and results
- `/athlete/profile`, `/profile` - profile surfaces and compatibility alias
- `/settings` - Home overview card preferences

### API areas

- `/api/auth/*` - Auth.js, signup, and rate-limited password recovery
- `/api/account/*` - account profile and preferences, signed-in password and email changes
- `/api/athlete/workouts/*` - standalone personal workouts; GET `[sessionId]` returns one with its blocks when the list's Edit opens it
- `/api/athlete/templates/*` - training plans built from saved and public workouts; `[templateId]/visibility` makes one public or private
- `/api/athlete/workouts/[sessionId]/visibility` - make a saved workout public or private
- `/api/athlete/community/{workouts,plans}/[id]/copy` - save your own copy of a shared workout or plan
- `/api/athlete/ride/workouts` (GET, `?day=`) and `/api/athlete/ride/workouts/[sessionId]` (GET) - bike workouts to start mid-ride (planned for the rider's day, then saved ones) and one workout's ERG plan, through `lib/ride/ride-workout-service.ts`
- `/api/athlete/library/[slug]/{ride,schedule}` - copy a catalog workout to today or chosen dates
- `/api/athlete/planner/*`, `/api/athlete/sessions/*` - athlete planning and outcomes
- `/api/athlete/workouts/guided` - private guided workout draft from bounded choices and recent completed training
- `/api/athlete/activities` - manual activity logging, eligible session candidates, and explicit standalone-or-paired completion
- `/api/athlete/activities/[activityId]` - owner-scoped correction of standalone and paired manual outcomes (PATCH) and deletion of imported, Ride-recorded and hand-logged activities (DELETE)
- `/api/athlete/activities/import/*` - bounded TCX/FIT/GPX preview and explicit import choice
- `/api/athlete/events/*` - athlete-owned event milestone mutations and explicit completed-activity links
- `/api/share-links/*` - authenticated share creation and intake
- `/api/strava/*` - per-user OAuth, activity review/import, webhook receipt, disconnect/deauthorization cleanup, and webhook worker recovery; `connect?returnTo=/athlete/...` returns to that page after OAuth
- `/api/desktop/oauth` - starts the external-browser leg for Google sign-in or Strava linking. Normal browser OAuth uses the same existing callbacks.
- `/api/athlete/activities/[activityId]/strava` (GET post preview, POST upload) and `/tcx` (TCX download) - posting a saved activity to Strava

## Service Ownership

| Area | Owner | Responsibility |
|---|---|---|
| Authentication | `auth.ts`, `proxy.ts`, `lib/auth-session.ts`, `lib/auth-session-identity.ts`, `lib/api-auth.ts`, `lib/password-reset-service.ts` | Session shaping, redirects, current-user access, signed-in API guards, and one-time password recovery |
| Admin usage | `lib/admin-usage-service.ts`, `app/(app)/admin/UsageStats.tsx` | Counts accounts, recent sign-ins, and saved completed sessions of at least five minutes. Aggregates run in the database after the existing admin access check. Day and Monday-start week boundaries use the admin's request time zone |
| Account | `lib/account-service.ts`, `lib/account-credentials-service.ts` | Profile, performance profile, and overview preference reads/writes; signed-in password and email changes checked against the current password |
| Athlete reads | `lib/athlete-service.ts`, `lib/home-summary.ts` | Home, Calendar, Activity, profile, and session reads; Home reads current-week outcomes separately from the latest four activities and uses pure outcome/load summaries. Calendar and session-detail reads select the Activity columns they use, so recorded samples stay in the database |
| Athlete planning | `app/(app)/athlete/calendar/AthleteCalendar.tsx`, `lib/athlete-service.ts`, `lib/athlete-planner-service.ts`, `lib/template-service.ts`, `lib/workout-library-service.ts` | Week/month calendar review and rescheduling, in-page placement mode (`CalendarPlacement`), private dated copies and existing planner API mutations |
| Shared planning metrics | `lib/planner-source-metrics.ts` | Persisted planner block conversion and canonical repeated source durations |
| Library | `lib/workout-library-service.ts`, `lib/workout-card.ts`, `lib/compact-profile.ts` | Unscheduled owner-scoped workout definitions; the card fields lists send to the browser and the tuple form of intensity shapes (Workouts cards and the workout picker). A card carries a content fingerprint so draft recovery can drop an unchanged draft without blocks |
| Guided workout creation | `lib/guided-workout.ts`, `lib/guided-workout-service.ts`, `components/GuidedWorkoutForm.tsx` | Owner-scoped recent-training summary, standard patterns chosen with cautious-history limits, and unsaved draft handoff to the shared builder |
| Athlete training plans | `lib/plan-catalog/*`, `lib/template-service.ts`, `lib/template-routine.ts`, `components/BuiltInTrainingPlans.tsx`, `components/TrainingTemplatesClient.tsx` | Built-in week definitions and choices, owner-scoped personal authoring, workout snapshots and Calendar application |
| Activity navigation | `lib/activity-navigation.ts` | Validated history filters, page size, and pagination URLs. `createActivitySearch` owns the search draft, the requested filters and the debounced search; a link or Back/forward cancels a pending one |
| Athlete events | `lib/athlete-event-service.ts`, `lib/athlete-service.ts` | Athlete-owned event validation, results, explicit completed-activity search/link/unlink, and Home and Calendar read models |
| Manual activity | `lib/athlete-manual-activity-service.ts`, `lib/athlete-import-pairing.ts` | Athlete-owned manual summaries, eligible self-planned candidates, explicit pairing or standalone logging, atomic completion, and version-checked manual corrections |
| Activity import | `lib/athlete-activity-upload-service.ts`, `lib/athlete-tcx-import-service.ts`, `lib/athlete-fit-import-service.ts`, `lib/athlete-gpx-import-service.ts`, `lib/athlete-import-pairing.ts`, `lib/tcx-activity.ts`, `lib/fit-activity.ts`, `lib/gpx-activity.ts`, `lib/tcx-upload.ts` | Shared bounded upload and format dispatch for preview and confirmation; summary-only TCX/FIT/GPX parsing, athlete-scoped fingerprints, eligible self-planned candidates, and atomic Activity attachment |
| Workout content | `lib/session-editor.ts`, `lib/workout-blocks.ts`, `lib/workout-builder.ts` | Canonical drafts, editor modes, block normalization, builder rows (repeated sets folded over flat stored blocks), set edits, step presets and persistence shaping |
| Targets and metrics | `lib/workout-targets.ts`, `lib/workout-target-resolution.ts`, `lib/workout-zone-intensity.ts`, `lib/profile-training-zones.ts`, `lib/performance-profile.ts`, `lib/account-service.ts`, `lib/session-math.ts`, `lib/planned-power-load.ts`, `lib/tempo-blocks.ts` | Relative target catalogs, profile-backed zone calculations and persistence, zone presets and classification, derived metrics, and timeline segments |
| Session outcomes | `lib/athlete-completion-service.ts`, `lib/session-snapshot-service.ts`, `lib/athlete-session-adjustment-service.ts`, `lib/session-comparison-service.ts`, `lib/planned-metrics.ts`, `lib/session-load.ts`, `lib/activity-source.ts` | Completion, baseline/actual snapshots, planned edits, and comparison reads. `planned-metrics.ts` owns planned duration and TSS (kept apart from `session-load.ts` so client load formatting does not bundle the planner); `session-load.ts` owns recorded load; `activity-source.ts` names which metrics sources allow comparison, planned-block fallback and duration-only Calendar compliance |
| Activity file imports | `lib/activity-file-parser.ts`, `lib/activity-import-service.ts`, `lib/activity-series.ts` | Local FIT/TCX/GPX parsing, validated user-selected imports, planned-session matching, deduplication, telemetry persistence, and metric-specific bar buckets |
| Strava posting | `lib/strava-post-service.ts`, `lib/strava-post.ts`, `lib/tcx-writer.ts`, `components/StravaPostAction.tsx` | Preview (editable title and description), TCX from saved recorded data, `POST /uploads` plus polling, duplicate linking, one post per activity (`Activity.stravaPost*`), `activity:write` scope checks |
| Strava sync | `lib/strava-service.ts`, `lib/strava-inbox-service.ts`, `app/api/strava/*`, `components/StravaImportPanel.tsx`, `prisma/schema.prisma` | User-scoped OAuth, durable inbox review state, leased webhook queue and retry recovery, explicit newest-first Import inbox review, server-side stream normalization, explicit import via the shared importer, and existing disconnect/revocation cleanup |
| Indoor rides | `lib/ride/*`, `app/(app)/athlete/ride/[sessionId]/*` | Pure BLE characteristic parsers and FTMS control encoders, ride plan (ERG midpoint watts, warm-up/cool-down ramps, free ride without power target), recorder/summary/import payload/checkpoint; client-only Web Bluetooth manager with backoff reconnect and crash-safe local storage. **One recording per ride**: `RideRecording.segments` splits one sample/lap stream (global timer offsets) into contiguous `workout` and `free` segments; a segment change closes the lap, ERG on/off is per-sample state (`tgt`), not a segment. Free ride holds `freeWatts` with ERG or the trainer's flat-road simulation without it. The saved activity covers every segment and has a single Calendar entry. The server selects the primary from workouts that meet the completion threshold. A recording without a qualifying workout saves as Free ride. `recording.sessionId` is the workout the ride was opened for (null for a free ride) and only names the checkpoint. `lib/ride/ride-workout-service.ts` loads a workout's plan for the page and for starting one mid-ride; persistence reuses `activityImportService.importForUser` |
| Ride entertainment | `components/ride/entertainment/*`, `lib/youtube/*`, `app/api/youtube/{video,status}`, `app/(app)/athlete/ride/send`, `lib/ride/virtual-course.ts` | Optional middle stage on the active ride, loaded on demand. YouTube (desktop widths only): riders browse YouTube itself and bring a video in through the Send to TempoBuilder bookmark (`lib/youtube/send-to-ride.ts`: a popup at `/athlete/ride/send` posts on `BroadcastChannel('tempobuilder-ride-youtube')` and waits for an ack from the ride tab), a dropped or pasted link, or a `tempo-ride://video` link to the desktop app (`window.tempoDesktop.youtube.onVideo`). `useYouTubeInbox` in the ride screen collects all four. `createYouTubeVideoService` checks each video server-side with one `videos.list` call (made for kids, embeddable, live), cached for an hour with a per-user upstream rate limit; no search calls. `YOUTUBE_API_BASE_URL` (a local stub) is ignored in production. Routes use `requireSignedInUser` and never expose the key. Production without `YOUTUBE_API_KEY` never embeds: videos open on YouTube. Riders agree to YouTube's terms and privacy notice (`youtube-consent.ts`, `YouTubeNotice.tsx`) before the first lookup or embed. The client embeds only `youtube-nocookie.com/embed`, controls it in browsers with YouTube's IFrame Player API script, loaded with the first player (`iframe-api.ts`; in the desktop app that script would run next to the recording bridge, so the player there is uncontrolled) and never draws over the player. Course: pure physics (power, rolling and air resistance, gradient) in `virtual-course.ts`, canvas drawing in the client only |
| Workout catalog | `lib/workout-catalog/*`, `lib/workout-catalog-service.ts`, `components/library/*` | Read-only catalog data in code (not the database); pure expansion, %FTP metrics (NP estimate, IF, TSS, time in zone), duration buckets, filter/search/sort and URL state, schema validation, and conversion to canonical relative-FTP editor blocks (sets unrolled, cue and cadence in the block note, warm-up/cool-down ranges ridden as ramps). Starting a workout is `lib/started-workout-service.ts` (undated `athlete-started` session, dated when its result is saved; a copy planned for today is reused). Ride now and Schedule copy through `athletePlannerService.saveSession`. Customize builds an unsaved editor draft. Saving goes through `workoutLibraryService.saveForOwner`, which records the validated public workout slug. Ride now accepts bike and run workouts. Swim workouts can be scheduled. Slugs are stable URLs |
| Sharing | `lib/share-link.ts`, `lib/share-link-service.ts` | Sanitized snapshots, opaque tokens, public lookup, and explicit recipient copies |
| Community sharing | `lib/community-service.ts`, `components/library/CommunityWorkoutsBrowser.tsx`, `components/CommunityTrainingPlans.tsx`, `components/PlanVisibilityDialogContent.tsx` | Owner-only publish/unpublish, listing other athletes' public plans and workouts, and independent private copies |

The ride client uses `lib/ride/trainer-command.ts` to decide when to update its
desired trainer mode and hands it to the Web Bluetooth manager
(`lib/ride/bluetooth.ts`). Each FTMS trainer connection gets one
`FtmsControlSession` (`lib/ride/ftms-control.ts`) for control-point
request/response matching, timeouts and retries; it replays the latest desired
command after a reconnect.

Ride checkpoints use `lib/ride/recording-store.ts` and
`lib/ride/checkpoint-db.ts`. The checkpoint store and backup download share
`lib/ride/checkpoint-codec.ts` for encoding, validation and recording v1 upgrades.
A snapshot holds the full recorder metadata and raw
samples, with the same per-account key for a workout ride or the free-ride entry.
The writer stores the first recorded second and commits again about once a
minute. Pause, finish and control changes request an immediate checkpoint, and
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
server, a Ride import's fingerprint is its start instant, so every checkpoint of
one recording resolves to the same activity even when the receipt is unreadable
(Ride activities saved before this fingerprint are matched by exact start);
a copy longer than the saved activity is refused and kept on the device. Upload
errors preserve the checkpoint and discard requires explicit confirmation.

## Data Ownership

`prisma/schema.prisma` defines `User`, Auth.js `Account`, `Plan`,
`Session`, `SessionRemoval`, `Block`, `Template`, `Activity`, `ActivityWorkoutLink`,
`ShareLink`, `StravaConnection`,
`StravaInboxActivity`, `StravaWebhookEvent`, `PasswordResetToken`,
`PlacementRequest`, `WorkoutSaveRequest`, `CommunityCopyRequest`, and `AthleteEvent`.

- Accounts have no role. Any signed-in account, from credentials signup or Google sign-in, uses the personal workspace directly; services enforce ownership of private data.
- `User.sessionVersion` invalidates older JWT sessions after a password reset or a signed-in change to the password or email. Server auth checks the version and loads the current database email, which also determines `ADMIN_EMAILS` access. After a signed-in change, the route passes a 60-second, `AUTH_SECRET`-signed proof (`lib/auth-session-rotation.ts`) to `unstable_update` to keep the initiating session signed in.
- `User.lastSignInAt` records the latest successful sign-in for aggregate reporting. It is updated only when issuing a fresh session and is removed with the account. Existing sign-ins are not backfilled.
- Auth.js looks up the session subject through its adapter before it invokes the JWT callback for Google sign-in. The adapter resolves that subject only when the decoded session version matches the user row. Linking to an existing account checks the version again under a user-row lock before storing the link.
- `User.performanceProfileJson` is read and written through `lib/account-service.ts`. It stores maximum heart rate, sport thresholds, a running race result, and optional per-zone pace overrides; normalization retains existing version 1 values.
- `Session` stores saved workouts, calendar entries, and completed workouts. A saved library workout has no date or `Plan`. Dated copies keep their own blocks.
- `Block` is the structured source for workout content and derived metrics.
- Planned cycling TSS sums duration-weighted squared FTP fractions across blocks and rounds once. Steady power ranges use their midpoint. Warm-up and cool-down ranges integrate the squared power of a linear ramp. Relative targets provide the FTP fraction directly, and absolute targets use the athlete's current FTP when available. Other active blocks use zone factors. Catalog cards and session reads share the power calculation, and ride setup uses the session estimate.
- `Block.kind = pause` represents a seconds-based rest between efforts. It contributes elapsed duration but no zone distribution or training load; the shared pattern helper inserts it only between blocks or repeats (UI term; code calls them sets).
- The workout editor's zone presets live in `lib/workout-zone-intensity.ts`. `lib/profile-training-zones.ts` mirrors Olympiatoppen's HRmax calculator for I-1â€“I-5 and seeds five editable pace bands from average race speed. `max-hr` and `profile-pace-zone-N` block references remain generic in stored workouts and sanitized shares; resolve them against the current user's profile in the workout/session UI. Fine adjustments can reclassify a block's zone. Existing targets change only when their relative profile reference is resolved or a user edits/reapplies a preset.
- `Activity` stores completion outcomes and the latest actual snapshot. The first planned baseline is stored in `Session.plannedBaselineJson`. Snapshot readers drop unknown fields, so older stored snapshots still load.
- The Ride recorder snapshots the block at lap start. `Activity.rideExecutionJson` keeps workout and free-ride segments on one timer. At save, the import service checks the athlete's timed prescription and caps credited time per step at its planned length. A workout counts when the capped sum is at least 50% of its timed duration. The workout ridden most among the qualifying workouts supplies the primary `Activity.sessionId` when eligible for a claim. Each other claimed session gets an `ActivityWorkoutLink` with ridden time, completion and its previous scheduling state. A completed or foreign session cannot be re-claimed. The activity title, stored in `importTitle`, follows the qualifying workouts in descending ridden time. Calendar and Home show the primary entry, and session detail resolves links to the same recording. Deleting the activity restores linked workouts alongside the primary. Time and measured power TSS count once across Home and training load.
- File imports store normalized recorded samples and import provenance on the owner's `Activity`. The uploaded original file is parsed in the browser and is never persisted. `Activity.importFingerprint` prevents importing the same normalized file twice for one account. An import or ride matched to a planned session from another day moves that session to the day it was done (the recorder's local day, else the start in the request time zone) and records the planned date in `Activity.importedSessionDate`. Users can delete an import, a Ride recording or a hand-logged activity through `activityImportService.deleteActivityForUser`: matched sessions restore their prior status (`Activity.importedSessionStatus`, also recorded for hand-logged pairings) and date, and keep their planned blocks; sessions that only hold the activity are removed. A completed session shows only its recorded load (`lib/session-load.ts`), never the plan's estimate.
- `lib/activity-review.ts` reads the saved execution to place workout target shapes and restart rows against recorded measurements. The recording's last workout can extend the chart for untouched blocks. The athlete service reads workout claims and current planned sessions for the shared review, preview and Home outcome. Device-file imports keep their recording timeline. `Activity.traceJson` stores small power and HR projections for Activity cards, with lazy backfill for older recordings. My activities search reads primary and linked session titles and each workout title in the execution.
- Posting to Strava uses the saved activity title and describes each workout and free-ride range on the timer. It writes one TCX using samples from `Activity.telemetryJson`, with a lap per block visit and free-ride span. The service calls Strava’s `POST /uploads` and polls `GET /uploads/{id}`. A claim on `Activity.stravaPostStartedAt` (90 s) stops parallel uploads; `stravaPostUploadId` keeps an upload that was still processing so a retry polls it instead of uploading again; `stravaPostActivityId` marks the activity as posted (a "duplicate of activity N" result links to N). Activities imported from Strava, or without recorded samples, are never posted. Strava's public API cannot attach photos, so the chart is offered as a download. `STRAVA_API_BASE_URL` (localhost only, ignored in production) points the Strava client at a local stub.
- Strava connections belong to one TempoBuilder `User.id` and one Strava athlete ID. OAuth tokens are AES-GCM encrypted with a server-only key. The recent-activity inbox and webhook receipt queue are separate from TempoBuilder sessions; a user must explicitly review and import an activity. Imported Strava sessions carry source identity so activity updates, privacy changes, disconnect, and deauthorization can be reflected in TempoBuilder and matched planned sessions restored.
- Desktop OAuth starts in the trusted site in Electron so Auth.js and Strava set their existing flow cookies there. The system browser gets a marker tied to the provider and state, then receives an encrypted, two-minute receipt bound to the callback's site and path. The desktop app accepts the receipt only for its pending flow and returns it to that callback. Google still checks Auth.js state and PKCE. Strava still checks the signed-in user and the state cookie before linking.
- `StravaInboxActivity.dismissedAt` records recoverable discard. It does not delete data, and provider upserts preserve it. All unimported inbox items remain reachable on Import, including older discarded items. `StravaWebhookEvent.processingUntil` leases concurrent work and `nextAttemptAt` controls bounded backoff. The shell does not poll or open automatic arrival dialogs. Import reads the local inbox on visit and explicit Refresh inbox; Needs review excludes imported and dismissed items, while All activities retains access to both. Visiting Import schedules only that owner's due recovery work after the response. Sync now explicitly fetches recent provider activities. The authenticated worker handles retries while users are away. No storage-retention deletion was added.
- `PasswordResetToken` stores one hashed, 30-minute reset token per credentials account, plus a per-account email cooldown and hourly send limit. Resend delivery requires `RESEND_API_KEY`, a verified `PASSWORD_RESET_FROM_EMAIL`, and an HTTPS `AUTH_URL` in production. Issuance and redemption lock the user row before modifying its reset token. An email change increments the session version and deletes the reset token in the same transaction, so a reset link sent to the previous address cannot authorize a reset after the change.
- `AthleteEvent` stores a personal event date, optional target finish time, and optional post-event result, scoped to its athlete and independent of planned sessions. `Activity.eventId` is an optional athlete-owned association: an event can link multiple activities, but each activity can link to at most one event. Deleting an event clears the link; deleting an activity does not delete the event.
- `ShareLink` stores a token hash and one sanitized snapshot tied to a `Session`; the raw token is never persisted.

## Safe Extension Rules

1. Keep all week calculations Monday-based.
2. Find and extend the existing owning service before adding Prisma logic to a route or page.
3. Keep Workouts unscheduled. Date and week placement belong to Calendar through `athlete-planner-service`.
4. Use the canonical session editor and shared block components for new workout authoring.
5. Read and write personal training metrics through `account-service`; keep profile-derived workout targets as relative profile references so copied content resolves per user.
6. Keep completed sessions immutable through planner paths. Completion/reopen behavior belongs to `athlete-completion-service`.
7. Keep dated workout copies in `athlete-planner-service`. Each copy keeps its own blocks.
8. Keep baseline and actual payloads behind `session-snapshot-service`; do not derive history from mutable current blocks.
9. Keep public sharing sanitized and explicit. Never include Activity, actual/baseline JSON, private notes, RPE, ownership, or relationship data.
10. The guided creator builds drafts only from its standard patterns, validated for duration, structure and zones, and limits hard work after sparse or recently hard training. It reads aggregate completed-training context (excluding Strava-sourced activities) and never persists the draft.
11. Imported activity pairing belongs to the import services and `lib/athlete-import-pairing.ts`; preserve the scheduled plan and report duration-only comparison unless an actual structured snapshot exists.
12. Personal event/activity associations belong to `lib/athlete-event-service.ts`; require explicit athlete action and keep the event result independent of linked activity metrics.
13. Manual activity/session pairing belongs to `lib/athlete-manual-activity-service.ts`; require explicit athlete choice, preserve planned content and baseline, and report duration only without inventing actual blocks or TSS.
14. Derive the user's "today", week and overdue boundaries from their IANA zone: read it with `getRequestTimeZone()` (`lib/request-time-zone.ts`, the `tempo-tz` cookie kept current by `components/TimeZoneSync.tsx`, UTC until reported) and compute with `lib/user-time.ts`. Never use the server clock's local day; stored session dates keep their UTC-midnight day convention.
15. The app was called Tempo, then Wattonaut. Code says TempoBuilder, but names that live outside a single deploy keep the old spelling, and new code must keep them unless it migrates them on purpose: the `tempo-ride://` scheme, desktop app ID `app.tempo.ride`, the `Tempo Ride` data folder, the `persist:tempo-ride` session, `tempo-ride.desktop`, and `window.tempoDesktop` (installed apps up to 0.3.0); installer names are `TempoBuilder-*` from 0.4.0 (releases up to 0.3.0 used `Tempo-Ride-*`). The desktop app's product name is TempoBuilder and the website calls it "the desktop app"; browser storage and cookie keys starting `tempo` (theme, menu, time zone, drafts, ride checkpoints and live progress); Strava external IDs `tempo-activity-<id>`; and the local `tempo_dev`/`tempo_acceptance` databases. "Tempo" as a training intensity (zone 3, `TempoZone`, `lib/tempo-blocks.ts`) is a different word. Wattonaut left nothing persisted: its cookies were the 10-minute Strava OAuth cookies, now `tempobuilder_strava_*`, and the YouTube bookmarks people already saved still open the same `/athlete/ride/send` path (only their popup text says Wattonaut until re-dragged).

## Persistence and verification

`lib/draft-recovery.ts` owns bounded, versioned browser recovery. The shared hook
uses an account/surface/resource key and independent mount writer identities;
adopting a draft must not erase a newer snapshot written by the original tab.
Workout/Profile drafts expire after seven days; content-bound Live checkpoints
expire after 24 hours and restore paused. Sign-out clears the current browser's
account drafts. Browser recovery never claims server persistence.

`lib/workout-blocks.ts` owns executable repetition order, step IDs, and the
ordered ID and duration signature used by Live and Ride. Live progress and its
optional timer are decoded together in `lib/athlete-execution.ts`.

`account-service.updateProfile` validates the complete request before one
compare-and-swap write of name, performance profile and supplied preferences.
Home's `HomeTrainingSetup` reads through `account-service.getAccount` and
links to the missing target in Profile. The `training-setup` helpers use
shared running-zone calculations, HRmax, FTP and CSS, and honor any saved
endurance-sport selection in `prefsJson.trainingSports`. Profile owns target
editing and revision-aware saves.
`WorkoutSaveRequest` owns user/owner/request uniqueness and normalized-payload
hashes for transactional workout creation. Keep the identity after workout
deletion to refuse accidental recreation on retry. Edits claim the expected
Session revision before replacing blocks inside the same transaction.
`session-editor.createSessionEditorBlockData` shapes canonical serialized blocks
for personal planning, libraries, training plans, planned adjustments and actual corrections. It omits source block IDs, rounds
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

`account-deletion-service` owns preview, owner-scoped unsharing and account
erasure. Password attempts reserve a durable, row-locked counter before bcrypt
(five per 15 minutes). Provider-only Google accounts require signed initial
OAuth callback metadata within five minutes; JWT refresh/update does not renew
that timestamp. Final deletion rechecks sessionVersion and password hash.
Serializable transactions with bounded serialization/deadlock retries protect
anonymization and cascade deletion as one unit. The service reserves password
attempts before final erasure. Share retention runs in the transaction before
User deletion.

`account-deletion-privacy` regenerates retained ShareLink snapshots through the
existing projection allowlist and clears titles, summaries and block notes.
Invalid snapshots lose their raw blob and stay unavailable. Explicit
ownerDeleted snapshots can outlive source and creator references; ordinary
source deletion still cascades its links. `ShareLink.createdBy` can be null.
Independent saved copies remain recipient-owned.

Account deletion explicitly removes StravaWebhookEvent by connected athlete ID;
these rows have no User foreign key. Enqueue locks the connection and ignores
unconnected owners, preventing post-deletion callbacks from recreating records.
Local credentials/imports are removed in the transaction; remote Strava
revocation runs only after commit, without a durable token retry store. Failure
returns an instruction to revoke TempoBuilder from Strava manually. No backup-erasure
or live-provider verification is implied by active-database deletion.

PostgreSQL is the current datasource. `prisma/migrations/` owns committed schema
changes; pooled `DATABASE_URL` serves runtime, direct `DIRECT_URL` serves Prisma.
`PlacementRequest` records user-scoped request identity, normalized payload and
placement results for atomic retry-safe batches. Do not replace database uniqueness or
transactions with UI-only guards.

See [operations](docs/OPERATIONS.md) for setup/deployment and
[current status](docs/agent-workspace/CURRENT-STATUS.md) for unresolved gates.

## Training plans

`lib/plan-catalog` defines versioned built-in weeks and their reusable workout
variants by stable slug. Placement takes a plan slug, version, choices, and
whole Monday-starting weeks. A choice maps a slot to one option id for every
week, or to an array with one option id per week (`lib/template-routine.ts`
`WeeklyChoices`). The Add training plan dialog rotates a slot's workouts week by
week by default; a slot that offers rest keeps its suggested option. The planner resolves choices
against the catalog and creates independent session snapshots in the same
transaction as the retry record. Each session stores the plan slug, plan version, and public workout slug in
indexed lineage fields that survive edits and rescheduling. A change
to a published plan's workouts or choices needs a version bump. Swim sets keep
distance and repeat rest in the written instructions because workout blocks
use elapsed time.

### Personal training plans

`Template.routineJson` holds a versioned weekly pattern of weekday entries and
server-captured snapshots of saved or public workouts. Personal authoring uses this required
field. `Template.cadence` sets the default placement length (four weeks for a
monthly plan, one otherwise).
Session.templateId retains
training plan lineage with on-delete SET NULL, preserving independent calendar copies.
Personal training plan POST/PATCH uses `template-service.saveForOwner`. Each
entry accepts a weekday and either a saved workout ID or a public workout slug.
The service checks ownership and standalone-library scope for saved workouts and
resolves public slugs against the catalog. It captures the blocks from those
sources, and retains the public workout slug when a saved workout has one.
Existing v1 entries with only a saved workout ID still load. An entry may carry
a `choiceGroup`: entries on the same weekday with the same group are one slot of
alternatives (`routineSlots`), placed where the first was saved. The athlete
picks one per week when applying the plan, with the same `WeeklyChoices` shape
as built-in plans; slot ids are `entry-<index of the first alternative>`.

Customize opens an unsaved draft that keeps the built-in plan's alternatives as
choice groups and leaves out optional-recovery slots that suggest rest.
Creation resolves its optional plan slug against the catalog and records the
current version. Duplication retains the snapshots and catalog lineage. Plan
edits retain the original plan lineage. A saved plan keeps its snapshots when
source workouts change or are deleted. Saving the plan again requires available
workouts and captures their current versions.

`template-routine` owns parsing and deterministic date/weekday expansion.
`athlete-planner-service.placeSource` validates a complete Monday-starting week
or calendar month, then creates each dated workout copy and placement identity
in one transaction. Empty weekdays leave existing calendar content unchanged.
Within-day entry order is preserved in creation order, which Calendar reads by
session ID after date. Copies carry public workout lineage from each entry and
public plan lineage from the saved plan. Relative references and decimal targets
survive copying.
Workouts never loads a template as one workout; standalone saves refuse template
lineage.
### Community sharing

`Session.publishedAt` (saved, undated workouts only) and `Template.publishedAt`
mark items every signed-in athlete can see in Community. Everything starts
private. Only the owner changes visibility, through `community-service`.
Making a plan public also publishes the owner's saved workouts its routine
was built from, after a dialog listing them; editing a public plan publishes
workouts it gains. Making a plan private leaves its workouts public. A workout
an owner's public plan uses can't be made private until that plan is.
Public items are live: saved edits are visible, and deleting removes them.
Community reads show content plus the author as first name and last initial,
never notes, email or history. Copies are private and independent:
`copyPlan` copies the plan's workout snapshots into the viewer's library and
remaps the routine to them, so the copy can be edited and placed. Each copy request carries a client key recorded in
`CommunityCopyRequest` inside the copy's transaction; repeating a key returns
the first copy instead of creating another. Duplicates
and Calendar copies never inherit `publishedAt`.

Public links publish individual workout definitions. An Athlete can explicitly
save a shared workout into their library and a one-entry Monday training plan through
`share-link-service.saveTemplateCopy`. The library save runs first, so its copy
remains if saving the training plan fails.
Historical migrations remain immutable: the routine cleanup removed old fields,
and the later personal-training-loop migration restored compatibility fields.
Current schema and service behavior override that intermediate migration state.

## Imported activity telemetry

Telemetry v1 remains readable; v2 optionally stores validated
TCX/FIT laps. FIT elapsed chronology and timer duration are distinct.
- Public sharing, recipient intake, and session outcome mutations have local Chromium verification. Production deployment remains unverified.
- Auth.js external OAuth integration is optional and not covered by local credentials tests.
- The authentication proxy (`proxy.ts`, Node.js runtime by Next.js 16 default) reads only the signed session cookie and does not query the database. Its redirects are secondary to the service/API authorization checks.

## Calendar scheduling

`lib/calendar-navigation.ts` owns validated local calendar-day URL navigation.
`AthleteCalendar` renders week/month views and submits drag or explicit-date
moves to `/api/athlete/planner/sessions/[sessionId]/schedule`.
Drag and the Move workout dialog (`components/SessionRescheduleAction.tsx`) send
that PATCH and decode its error through `lib/session-move-request.ts`.
`athletePlannerService.rescheduleSession` atomically checks athlete ownership,
and completion. It preserves local time and workout content and updates the
Monday-based plan. Calendar content and summaries refresh from server data.
Multi-date saves and source placements share one weekly plan lookup per
athlete and Monday week within their transaction.

Calendar and Home's This week open `components/WorkoutPreview.tsx` in place. The preview loads one dated
workout on demand through `/api/athlete/sessions/[sessionId]/preview`.
`athleteService.loadCalendarWorkoutPreview` scopes the read to the athlete
and shares block target and profile calculations with the full workout page.

`athletePlannerService.deleteSession` locks the dated workout before it reads
the snapshot and saves a `SessionRemoval` in the same transaction as the
deletion. Undo consumes the account's token and restores the workout in one
transaction. Tokens expire after 15 minutes, and removals purge expired
records. Removing a workout revokes its public share links permanently.

File and Strava imports check that the match is current before attaching an
activity. If a match moves the workout, the activity records its original
date and plan. Deleting a paired import restores the saved status and
placement. When the original plan is unavailable, the workout returns to the
athlete's plan for its original week. Deleting a standalone import also
removes its Calendar entry.
