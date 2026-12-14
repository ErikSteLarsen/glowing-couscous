BEGIN;

DROP TRIGGER "capture_started_workout_receipt_metrics" ON "PlacementRequest";
DROP FUNCTION capture_started_workout_receipt_metrics();

-- Catch rows written by the old application after the data retirement ran.
LOCK TABLE "Activity" IN ACCESS EXCLUSIVE MODE;

UPDATE "Activity"
SET "recordedWith" = 'ride'
WHERE "recordedWith" IS NULL AND "externalSource" IS NULL AND "rideExecutionJson" IS NOT NULL;

DELETE FROM "Activity" WHERE "recordedWith" IS NULL;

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
