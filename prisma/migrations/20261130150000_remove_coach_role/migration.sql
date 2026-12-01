-- Retire the coach role: delete coach-owned content, keep every athlete's own
-- sessions, activities and history, convert coach accounts to personal accounts,
-- then drop the coach-only tables and columns.

BEGIN;
SET LOCAL lock_timeout = '5s';

-- Prevent an activity from being inserted between the history check and the
-- cascading session delete.
LOCK TABLE "User", "TrainingPlan", "Session", "Activity", "ShareLink" IN SHARE ROW EXCLUSIVE MODE;

DROP TRIGGER protect_retained_sessions_on_user_delete ON "User";
DROP FUNCTION protect_retained_sessions_on_user_delete();
DROP TRIGGER capture_retained_session_authors ON "Session";
DROP FUNCTION capture_retained_session_authors();

-- Retire shares of coach-only sources, including sessions retained for history.
CREATE TEMP TABLE "RetiredCoachSession" ON COMMIT DROP AS
SELECT "id" FROM "Session"
WHERE "athleteId" IS NULL
  AND ("coachOwnerId" IS NOT NULL OR "trainingPlanId" IS NOT NULL
       OR "source" IN ('coach-library', 'training-plan'));

DELETE FROM "ShareLink" link USING "RetiredCoachSession" retired
WHERE link."sessionId" = retired."id";

-- Blocks cascade. Keep any session carrying recorded history.
DELETE FROM "Session" s USING "RetiredCoachSession" retired
WHERE s."id" = retired."id"
  AND NOT EXISTS (SELECT 1 FROM "Activity" a WHERE a."sessionId" = s."id");

-- 2. Athlete sessions a coach once assigned stay with the athlete. Clear the
--    coach links first so dropping the coach tables never cascades into them.
UPDATE "Session"
SET "coachOwnerId" = NULL, "assignedById" = NULL, "trainingPlanId" = NULL, "planWeekday" = NULL
WHERE "coachOwnerId" IS NOT NULL
   OR "assignedById" IS NOT NULL
   OR "trainingPlanId" IS NOT NULL
   OR "planWeekday" IS NOT NULL;

UPDATE "User" SET "coachId" = NULL WHERE "coachId" IS NOT NULL;

-- 3. Coach accounts become personal accounts; deleting an account stays its own flow.
UPDATE "User" SET "role" = 'ATHLETE' WHERE "role" = 'COACH';

-- Idempotency records for coach library saves have nothing left to replay.
DELETE FROM "WorkoutSaveRequest" WHERE "owner" = 'coach';

-- 4. Drop the coach-only schema. Tables are dropped children first, so no
--    CASCADE is needed and no foreign key action runs.
DROP TABLE "Assignment";
DROP TABLE "TrainingPlanAssignment";
DROP TABLE "CoachRequest";

DROP INDEX "Session_coachOwnerId_date_idx";
DROP INDEX "Session_trainingPlanId_planWeekday_idx";

ALTER TABLE "Session" DROP CONSTRAINT "Session_coachOwnerId_fkey";
ALTER TABLE "Session" DROP CONSTRAINT "Session_assignedById_fkey";
ALTER TABLE "Session" DROP CONSTRAINT "Session_trainingPlanId_fkey";
ALTER TABLE "Session"
  DROP COLUMN "coachOwnerId",
  DROP COLUMN "assignedById",
  DROP COLUMN "trainingPlanId",
  DROP COLUMN "planWeekday",
  DROP COLUMN "coachNotes";

DROP TABLE "TrainingPlan";

ALTER TABLE "User" DROP CONSTRAINT "User_coachId_fkey";
ALTER TABLE "User"
  DROP COLUMN "coachId",
  DROP COLUMN "selfCoached";

-- Race goals on weekly plans were only ever written by the old coach demo seed;
-- personal race goals live in AthleteEvent.
ALTER TABLE "Plan" DROP COLUMN "goalRace";

COMMIT;
