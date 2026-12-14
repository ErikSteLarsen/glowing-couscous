BEGIN;

-- Backfill the original Ride recorder rows that were already shown as recorded.
UPDATE "Activity"
SET "recordedWith" = 'ride'
WHERE "recordedWith" IS NULL AND "externalSource" IS NULL AND "rideExecutionJson" IS NOT NULL;

-- The session foreign keys also remove dependent blocks, activities and links.
DELETE FROM "Session" WHERE "sport" <> 'BIKING';

DELETE FROM "Activity"
WHERE "recordedWith" IS NULL OR "recordedWith" NOT IN ('ride', 'live');

-- Only dated sessions with a surviving result belong in activity history.
DELETE FROM "Session" s
WHERE s."date" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "Activity" a WHERE a."sessionId" = s."id")
  AND NOT EXISTS (SELECT 1 FROM "ActivityWorkoutLink" l WHERE l."sessionId" = s."id");

UPDATE "Session" SET "status" = 'planned' WHERE "status" IN ('skipped', 'missed');

DROP INDEX "Activity_manualEntryKey_key";
DROP INDEX "Activity_athleteId_externalSource_externalActivityId_key";

ALTER TABLE "Session"
  DROP COLUMN "sport",
  DROP COLUMN "sportMetricsJson",
  DROP COLUMN "coachBaselineJson";

ALTER TABLE "Activity"
  DROP COLUMN "importedSessionStatus",
  DROP COLUMN "importedSessionDate",
  DROP COLUMN "externalSource",
  DROP COLUMN "externalActivityId",
  DROP COLUMN "sourceMetadataJson",
  DROP COLUMN "manualEntryKey",
  DROP COLUMN "actualSnapshotJson",
  ALTER COLUMN "recordedWith" SET NOT NULL;

COMMIT;
