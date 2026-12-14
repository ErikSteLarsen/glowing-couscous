-- DropForeignKey
ALTER TABLE "Activity" DROP CONSTRAINT "Activity_eventId_fkey";

-- DropForeignKey
ALTER TABLE "AthleteEvent" DROP CONSTRAINT "AthleteEvent_athleteId_fkey";

-- DropForeignKey
ALTER TABLE "Plan" DROP CONSTRAINT "Plan_athleteId_fkey";

-- DropForeignKey
ALTER TABLE "Session" DROP CONSTRAINT "Session_planId_fkey";

-- DropForeignKey
ALTER TABLE "Session" DROP CONSTRAINT "Session_templateId_fkey";

-- DropForeignKey
ALTER TABLE "SessionRemoval" DROP CONSTRAINT "SessionRemoval_athleteId_fkey";

-- DropForeignKey
ALTER TABLE "ShareLink" DROP CONSTRAINT "ShareLink_createdById_fkey";

-- DropForeignKey
ALTER TABLE "ShareLink" DROP CONSTRAINT "ShareLink_sessionId_fkey";

-- DropForeignKey
ALTER TABLE "StravaInboxActivity" DROP CONSTRAINT "StravaInboxActivity_connectionId_fkey";

-- DropForeignKey
ALTER TABLE "Template" DROP CONSTRAINT "Template_ownerId_fkey";

-- DropIndex
DROP INDEX "Activity_eventId_idx";

-- DropIndex
DROP INDEX "Session_catalogPlanSlug_catalogPlanVersion_idx";

-- DropIndex
DROP INDEX "Session_planId_date_idx";

-- DropIndex
DROP INDEX "Session_templateId_idx";

-- AlterTable
ALTER TABLE "Activity" DROP COLUMN "eventId",
DROP COLUMN "importedSessionPlanId";

-- AlterTable
ALTER TABLE "ActivityWorkoutLink" DROP COLUMN "previousPlanId";

-- AlterTable
ALTER TABLE "Session" DROP COLUMN "catalogPlanSlug",
DROP COLUMN "catalogPlanVersion",
DROP COLUMN "planId",
DROP COLUMN "templateId";

-- DropTable
DROP TABLE "AthleteEvent";

-- DropTable
DROP TABLE "Plan";

-- DropTable
DROP TABLE "SessionRemoval";

-- DropTable
DROP TABLE "ShareLink";

-- DropTable
DROP TABLE "StravaInboxActivity";

-- DropTable
DROP TABLE "StravaWebhookEvent";

-- DropTable
DROP TABLE "Template";
