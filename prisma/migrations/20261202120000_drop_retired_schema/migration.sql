-- Drop schema left behind by retired features: the coach role, coach
-- authorship records, block-based workout templates, AI workout generation,
-- AI activity analysis and Strava notification acknowledgements.
-- The app stopped reading these in the previous release.

BEGIN;
SET LOCAL lock_timeout = '5s';

-- Blocks and share links that belonged only to retired block templates.
DELETE FROM "Block" WHERE "templateId" IS NOT NULL AND "sessionId" IS NULL;
DELETE FROM "ShareLink" WHERE "templateId" IS NOT NULL AND "sessionId" IS NULL AND NOT "ownerDeleted";

DROP TABLE "ActivityAnalysis";
DROP TABLE "AiProviderHealth";
DROP TABLE "RetainedSessionAuthor";

ALTER TABLE "Block" DROP CONSTRAINT "Block_templateId_fkey";
DROP INDEX "Block_templateId_sortOrder_idx";
ALTER TABLE "Block" DROP COLUMN "templateId";

ALTER TABLE "ShareLink" DROP CONSTRAINT "ShareLink_templateId_fkey";
DROP INDEX "ShareLink_templateId_idx";
ALTER TABLE "ShareLink" DROP COLUMN "templateId";

DROP INDEX "StravaInboxActivity_connectionId_notifiedAt_dismissedAt_idx";
ALTER TABLE "StravaInboxActivity" DROP COLUMN "notifiedAt";
CREATE INDEX "StravaInboxActivity_connectionId_dismissedAt_idx" ON "StravaInboxActivity"("connectionId", "dismissedAt");

ALTER TABLE "Template" DROP COLUMN "sport";
ALTER TABLE "User" DROP COLUMN "role";

COMMIT;
