-- One Plan row per athlete and week. Concurrent saves could create duplicates, so first
-- fold each duplicate group into its oldest row: re-point every Session to it, then delete
-- only the duplicates that no longer own a Session. Nothing else references Plan.
-- The lock keeps the still-running previous deployment from attaching a session to a
-- duplicate between the merge and the unique index.
BEGIN;
LOCK TABLE "Plan", "Session" IN SHARE ROW EXCLUSIVE MODE;

UPDATE "Session" AS s
SET "planId" = k."keepId"
FROM (
  SELECT "id", MIN("id") OVER (PARTITION BY "athleteId", "startDate", "endDate") AS "keepId"
  FROM "Plan"
) AS k
WHERE s."planId" = k."id"
  AND k."id" <> k."keepId";

DELETE FROM "Plan" AS p
USING (
  SELECT "id", MIN("id") OVER (PARTITION BY "athleteId", "startDate", "endDate") AS "keepId"
  FROM "Plan"
) AS k
WHERE p."id" = k."id"
  AND k."id" <> k."keepId"
  AND NOT EXISTS (SELECT 1 FROM "Session" AS s WHERE s."planId" = p."id");

-- CreateIndex
CREATE UNIQUE INDEX "Plan_athleteId_startDate_endDate_key" ON "Plan"("athleteId", "startDate", "endDate");

COMMIT;
