import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createAthleteService } from '../lib/athlete-service.ts';
import { createStartedWorkoutService } from '../lib/started-workout-service.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';

const preparation = '20261214115900_prepare_legacy_data_retirement';
const migration = '20261214120000_retire_legacy_data';
const source = path.resolve('prisma');
const prisma = path.resolve('node_modules/prisma/build/index.js');
const sportMetricsJson = '{"ftp":250,"thresholdHr":170}';
const startHash = createHash('sha256').update(JSON.stringify({
  sport: 'BIKING', title: 'Library', summary: null, sportMetricsJson,
  blocks: [{
    kind: 'work', zone: 2, durationSec: 60, reps: null, targetType: null, targetMode: 'absolute',
    targetReference: null, targetLow: null, targetHigh: null, targetLowDecimal: null,
    targetHighDecimal: null, note: null, skipped: false, sortOrder: 0,
  }],
})).digest('hex');

test('retiring legacy data preserves indoor workouts and results with no Prisma drift', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const dir = mkdtempSync(path.join(tmpdir(), 'tempo-retire-'));
    try {
      const schema = path.join(dir, 'schema.prisma');
      const migrations = path.join(dir, 'migrations');
      const config = path.join(dir, 'prisma.config.mjs');
      writeFileSync(config, `export default {
        schema: 'schema.prisma',
        migrations: { path: 'migrations' },
        datasource: { url: process.env.DIRECT_URL },
      };`);
      const deploy = () => execFileSync(process.execPath, [prisma, 'migrate', 'deploy', '--config', config], { stdio: 'pipe' });
      cpSync(path.join(source, 'schema.prisma'), schema);
      cpSync(path.join(source, 'migrations'), migrations, {
        recursive: true,
        filter: (file) => !/^\d/.test(path.basename(file)) || path.basename(file) < preparation,
      });
      deploy();

      await db.$executeRaw`INSERT INTO "User" ("id", "email", "updatedAt") VALUES (1, 'retire@example.test', NOW()), (2, 'copy@example.test', NOW())`;
      await db.$executeRaw`
        INSERT INTO "Session" ("id", "athleteId", "title", "source", "status", "sport", "date", "updatedAt")
        VALUES
          (1, 1, 'Library', 'athlete-library', 'planned', 'BIKING', NULL, NOW()),
          (2, 1, 'Published', 'athlete-library', 'planned', 'BIKING', NULL, NOW()),
          (3, 2, 'Community copy', 'athlete-library', 'planned', 'BIKING', NULL, NOW()),
          (4, 1, 'In progress', 'athlete-started', 'planned', 'BIKING', NULL, NOW()),
          (5, 1, 'Free ride', 'activity-import', 'completed', 'BIKING', CURRENT_DATE, NOW()),
          (6, 1, 'Started Ride', 'athlete-started', 'completed', 'BIKING', CURRENT_DATE, NOW()),
          (7, 1, 'Started Block timer', 'athlete-started', 'completed', 'BIKING', CURRENT_DATE, NOW()),
          (8, 1, 'Additional workout', 'athlete-started', 'completed', 'BIKING', CURRENT_DATE, NOW()),
          (9, 1, 'Pre-column ride', 'activity-import', 'completed', 'BIKING', CURRENT_DATE, NOW()),
          (10, 1, 'Strava download', 'activity-import', 'completed', 'BIKING', CURRENT_DATE, NOW()),
          (11, 1, 'TCX upload', 'athlete-tcx-import', 'completed', 'BIKING', CURRENT_DATE, NOW()),
          (12, 1, 'Hand logged', 'athlete-manual', 'completed', 'BIKING', CURRENT_DATE, NOW()),
          (13, 1, 'Run', 'athlete', 'completed', 'RUNNING', CURRENT_DATE, NOW()),
          (14, 1, 'Run in library', 'athlete-library', 'planned', 'RUNNING', NULL, NOW()),
          (15, 1, 'Skipped on calendar', 'athlete', 'skipped', 'BIKING', CURRENT_DATE, NOW()),
          (16, 1, 'Missed on calendar', 'athlete', 'missed', 'BIKING', CURRENT_DATE, NOW()),
          (17, 1, 'Skipped in library', 'athlete-library', 'skipped', 'BIKING', NULL, NOW()),
          (18, 1, 'Missed with ride', 'athlete', 'missed', 'BIKING', CURRENT_DATE, NOW()),
          (19, 1, 'Link to removed result', 'athlete', 'completed', 'BIKING', CURRENT_DATE, NOW()),
          (20, 1, 'Unrecognized recorder', 'activity-import', 'completed', 'BIKING', CURRENT_DATE, NOW()),
          (21, 1, 'Non-cycling Block timer', 'athlete-started', 'completed', 'RUNNING', CURRENT_DATE, NOW())
      `;
      await db.$executeRaw`UPDATE "Session" SET "publishedAt" = NOW() WHERE id = 2`;
      await db.$executeRaw`UPDATE "Session" SET "sportMetricsJson" = ${sportMetricsJson} WHERE id IN (1, 4)`;
      await db.$executeRaw`UPDATE "Session" SET "catalogWorkoutSlug" = 'a-community-copy' WHERE id IN (2, 3)`;
      await db.$executeRaw`
        INSERT INTO "Activity" ("id", "sessionId", "athleteId", "completedAt", "durationSec", "zoneDistributionJson", "segmentsJson",
                                "metricsSource", "recordedWith", "externalSource", "rideExecutionJson", "stravaPostActivityId", "updatedAt")
        VALUES
          (5, 5, 1, NOW(), 60, '[]', '[]', 'file-import', 'ride', NULL, NULL, '555', NOW()),
          (6, 6, 1, NOW(), 60, '[]', '[]', 'file-import', 'ride', NULL, NULL, NULL, NOW()),
          (7, 7, 1, NOW(), 60, '[]', '[]', 'manual-actual', 'live', NULL, NULL, NULL, NOW()),
          (9, 9, 1, NOW(), 60, '[]', '[]', 'file-import', NULL, NULL, '{"segments":[]}', NULL, NOW()),
          (10, 10, 1, NOW(), 60, '[]', '[]', 'strava-import', NULL, 'STRAVA', '{"segments":[]}', NULL, NOW()),
          (11, 11, 1, NOW(), 60, '[]', '[]', 'tcx-import', NULL, NULL, NULL, NULL, NOW()),
          (12, 12, 1, NOW(), 60, '[]', '[]', 'manual-actual', NULL, NULL, NULL, NULL, NOW()),
          (13, 13, 1, NOW(), 60, '[]', '[]', 'file-import', 'ride', NULL, NULL, NULL, NOW()),
          (18, 18, 1, NOW(), 60, '[]', '[]', 'file-import', 'ride', NULL, NULL, NULL, NOW()),
          (20, 20, 1, NOW(), 60, '[]', '[]', 'file-import', 'other', NULL, NULL, NULL, NOW())
      `;
      await db.$executeRaw`UPDATE "Activity" SET "stravaPostUploadId" = '678' WHERE id = 6`;
      await db.$executeRaw`
        INSERT INTO "ActivityWorkoutLink" ("sessionId", "activityId", "riddenSec", "compliancePct", "previousStatus")
        VALUES (8, 6, 60, 100, 'planned'), (19, 10, 60, 100, 'planned')
      `;
      await db.$executeRaw`
        INSERT INTO "Block" ("sessionId", "kind", "zone", "durationSec", "sortOrder")
        VALUES (1, 'work', 2, 60, 0), (4, 'work', 2, 60, 0), (13, 'work', 2, 60, 0), (15, 'work', 2, 60, 0)
      `;
      await db.$executeRaw`
        INSERT INTO "PlacementRequest" ("userId", "requestKey", "payloadHash", "sessionIdsJson")
        VALUES (1, 'start:workout:1', ${startHash}, '[4]')
      `;

      await db.$executeRaw`
        INSERT INTO "WorkoutSaveRequest" ("userId", "owner", "requestKey", "payloadHash", "sessionId")
        VALUES (1, 'athlete', 'original-workout-save', 'saved-payload', 1)
      `;
      await db.$executeRaw`
        INSERT INTO "CommunityCopyRequest" ("userId", "requestKey", "sourceKind", "sourceId", "resultId", "copiedWorkouts")
        VALUES (2, 'community-copy', 'workout', 2, 3, 1)
      `;

      for (const entry of [preparation, migration]) {
        cpSync(path.join(source, 'migrations', entry), path.join(migrations, entry), { recursive: true });
      }
      deploy();

      const sessions = await db.session.findMany({
        orderBy: { id: 'asc' },
        select: { id: true, status: true, date: true, publishedAt: true, catalogWorkoutSlug: true },
      });
      assert.deepEqual(sessions.map(({ id, status, date }) => [id, status, date === null]), [
        [1, 'planned', true], [2, 'planned', true], [3, 'planned', true], [4, 'planned', true],
        [5, 'completed', false], [6, 'completed', false], [7, 'completed', false], [8, 'completed', false],
        [9, 'completed', false], [17, 'planned', true], [18, 'planned', false],
      ]);
      assert.ok(sessions[1].publishedAt);
      assert.equal(sessions[2].catalogWorkoutSlug, 'a-community-copy');
      const activities = await db.activity.findMany({
        orderBy: { id: 'asc' },
        select: { id: true, sessionId: true, recordedWith: true, stravaPostActivityId: true, stravaPostUploadId: true, rideExecutionJson: true },
      });
      assert.deepEqual(activities.map(({ id, sessionId, recordedWith }) => [id, sessionId, recordedWith]), [
        [5, 5, 'ride'], [6, 6, 'ride'], [7, 7, 'live'], [9, 9, 'ride'], [18, 18, 'ride'],
      ]);
      assert.equal(activities[0].stravaPostActivityId, '555');
      assert.equal(activities[1].stravaPostUploadId, '678');
      assert.equal(activities[1].stravaPostActivityId, null);
      assert.equal(activities[3].rideExecutionJson, '{"segments":[]}');
      assert.deepEqual(await db.activityWorkoutLink.findMany({ select: { sessionId: true, activityId: true } }), [{ sessionId: 8, activityId: 6 }]);
      assert.deepEqual(await db.block.findMany({ orderBy: { sessionId: 'asc' }, select: { sessionId: true } }), [{ sessionId: 1 }, { sessionId: 4 }]);
      assert.deepEqual(await db.placementRequest.findMany({
        select: { sessionIdsJson: true, payloadHash: true, legacySportMetricsJson: true },
      }), [{ sessionIdsJson: '[4]', payloadHash: startHash, legacySportMetricsJson: sportMetricsJson }]);
      assert.deepEqual(await db.workoutSaveRequest.findMany({
        select: { requestKey: true, payloadHash: true, sessionId: true },
      }), [{ requestKey: 'original-workout-save', payloadHash: 'saved-payload', sessionId: 1 }]);

      const started = createStartedWorkoutService({ db });
      const sourceWorkout = { kind: 'workout', id: 1 } as const;
      assert.deepEqual(await started.start(1, sourceWorkout), { ok: true, sessionId: 4 });
      assert.equal(await db.session.count({ where: { source: 'athlete-started', date: null } }), 1);

      // Simulate an old instance writing the receipt again while the rollout is in progress.
      await db.$executeRaw`UPDATE "PlacementRequest" SET "legacySportMetricsJson" = NULL`;
      await db.$executeRaw`UPDATE "PlacementRequest" SET "sessionIdsJson" = '[4]', "payloadHash" = ${startHash}`;
      assert.deepEqual(await started.start(1, sourceWorkout), { ok: true, sessionId: 4 });
      assert.equal(await db.session.count({ where: { source: 'athlete-started', date: null } }), 1);
      assert.deepEqual(await db.communityCopyRequest.findMany({ select: { sourceId: true, resultId: true } }), [{ sourceId: 2, resultId: 3 }]);
      const newSession = await db.session.create({
        data: { id: 30, athleteId: 1, title: 'New ride', source: 'athlete-started', date: new Date(), status: 'completed' },
      });
      assert.equal(newSession.id, 30);
      assert.deepEqual(await db.$queryRaw`SELECT "sport" FROM "Session" WHERE "id" = 30`, [{ sport: 'BIKING' }]);

      // The old application can still insert a manual completion after the data migration.
      await db.$executeRaw`
        INSERT INTO "Activity" ("id", "sessionId", "athleteId", "completedAt", "durationSec",
                                "zoneDistributionJson", "segmentsJson", "metricsSource", "updatedAt")
        VALUES (30, 30, 1, NOW(), 60, '[]', '[]', 'manual-actual', NOW())
      `;
      assert.deepEqual(await db.$queryRaw`SELECT "recordedWith" FROM "Activity" WHERE id = 30`, [{ recordedWith: null }]);
      const athlete = createAthleteService({ db });
      assert.equal((await athlete.loadActivityFeed(1))?.activities.some(({ sessionId }) => sessionId === 30), false);

      // A ride recorded by the old app in the same window still has its execution data.
      await db.session.create({
        data: { id: 31, athleteId: 1, title: 'Late ride', source: 'activity-import', date: new Date(), status: 'completed' },
      });
      await db.$executeRaw`
        INSERT INTO "Activity" ("id", "sessionId", "athleteId", "completedAt", "durationSec",
                                "zoneDistributionJson", "segmentsJson", "rideExecutionJson", "updatedAt")
        VALUES (31, 31, 1, NOW(), 60, '[]', '[]', '{"segments":[]}', NOW())
      `;

      // Compare against the current model after applying any later migrations.
      const migrationSource = path.join(source, 'migrations');
      const laterMigrations = readdirSync(migrationSource).filter((entry) => /^\d/.test(entry) && entry > migration);
      if (laterMigrations.length) {
        for (const entry of laterMigrations) {
          cpSync(path.join(migrationSource, entry), path.join(migrations, entry), { recursive: true });
        }
        deploy();
      }
      execFileSync(process.execPath, [
        prisma, 'migrate', 'diff', '--config', config, '--from-config-datasource', '--to-schema', schema, '--exit-code',
      ], { stdio: 'inherit' });

      assert.equal(await db.activity.findUnique({ where: { id: 30 } }), null);
      assert.equal(await db.activity.count({ where: { id: { in: [5, 6] } } }), 2);
      assert.equal((await db.activity.findUniqueOrThrow({ where: { id: 31 } })).recordedWith, 'ride');
      assert.deepEqual(await started.start(1, sourceWorkout), { ok: true, sessionId: 4 });
      const afterContract = await db.session.create({
        data: { id: 32, athleteId: 1, title: 'After column removal', source: 'athlete-started' },
      });
      assert.equal(afterContract.id, 32);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, { empty: true });
});
