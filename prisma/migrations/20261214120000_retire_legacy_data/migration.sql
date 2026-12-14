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

-- Refresh existing start receipts through the deploy-window compatibility trigger.
UPDATE "PlacementRequest"
SET "sessionIdsJson" = "sessionIdsJson"
WHERE "requestKey" LIKE 'start:%' AND "legacySportMetricsJson" IS NULL;

COMMIT;
