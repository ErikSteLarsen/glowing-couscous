ALTER TABLE "Activity" ADD COLUMN "traceJson" TEXT;

CREATE TABLE "ActivityWorkoutLink" (
    "sessionId" INTEGER NOT NULL,
    "activityId" INTEGER NOT NULL,
    "riddenSec" INTEGER NOT NULL,
    "compliancePct" INTEGER NOT NULL,
    "previousStatus" TEXT NOT NULL,
    "previousDate" TIMESTAMP(3),
    "previousPlanId" INTEGER,

    CONSTRAINT "ActivityWorkoutLink_pkey" PRIMARY KEY ("sessionId")
);

CREATE INDEX "ActivityWorkoutLink_activityId_idx" ON "ActivityWorkoutLink"("activityId");

ALTER TABLE "ActivityWorkoutLink" ADD CONSTRAINT "ActivityWorkoutLink_activityId_fkey"
    FOREIGN KEY ("activityId") REFERENCES "Activity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ActivityWorkoutLink" ADD CONSTRAINT "ActivityWorkoutLink_sessionId_fkey"
    FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;
