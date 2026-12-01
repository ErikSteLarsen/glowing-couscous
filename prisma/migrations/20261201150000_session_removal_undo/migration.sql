-- AlterTable
ALTER TABLE "Activity" ADD COLUMN "importedSessionPlanId" INTEGER;

-- CreateTable
CREATE TABLE "SessionRemoval" (
    "tokenHash" TEXT NOT NULL,
    "athleteId" INTEGER NOT NULL,
    "sessionId" INTEGER NOT NULL,
    "snapshotJson" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SessionRemoval_pkey" PRIMARY KEY ("tokenHash")
);

-- CreateIndex
CREATE UNIQUE INDEX "SessionRemoval_athleteId_sessionId_key" ON "SessionRemoval"("athleteId", "sessionId");

-- CreateIndex
CREATE INDEX "SessionRemoval_expiresAt_idx" ON "SessionRemoval"("expiresAt");

-- AddForeignKey
ALTER TABLE "SessionRemoval" ADD CONSTRAINT "SessionRemoval_athleteId_fkey" FOREIGN KEY ("athleteId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
