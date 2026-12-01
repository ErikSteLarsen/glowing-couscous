ALTER TABLE "Session" ADD COLUMN "publishedAt" TIMESTAMPTZ(3);
ALTER TABLE "Template" ADD COLUMN "publishedAt" TIMESTAMPTZ(3);
CREATE INDEX "Session_publishedAt_idx" ON "Session"("publishedAt");
CREATE INDEX "Template_publishedAt_idx" ON "Template"("publishedAt");
