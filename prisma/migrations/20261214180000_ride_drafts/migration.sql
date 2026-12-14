-- CreateTable
CREATE TABLE "RideDraft" (
    "id" SERIAL NOT NULL,
    "athleteId" INTEGER NOT NULL,
    "startedAtMs" BIGINT NOT NULL,
    "originSessionId" INTEGER,
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "sampleCount" INTEGER NOT NULL,
    "digest" TEXT NOT NULL,
    "stateSec" INTEGER NOT NULL,
    "stateDigest" TEXT NOT NULL,
    "writerId" TEXT NOT NULL,
    "rev" BIGINT NOT NULL,
    "savedAtMs" BIGINT NOT NULL,
    "stateJson" TEXT NOT NULL,
    "structureJson" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "RideDraft_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RideDraftChunk" (
    "draftId" INTEGER NOT NULL,
    "startSec" INTEGER NOT NULL,
    "count" INTEGER NOT NULL,
    "data" TEXT NOT NULL,

    CONSTRAINT "RideDraftChunk_pkey" PRIMARY KEY ("draftId","startSec")
);

-- CreateIndex
CREATE INDEX "RideDraft_athleteId_updatedAt_idx" ON "RideDraft"("athleteId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "RideDraft_athleteId_startedAtMs_key" ON "RideDraft"("athleteId", "startedAtMs");

-- AddForeignKey
ALTER TABLE "RideDraft" ADD CONSTRAINT "RideDraft_athleteId_fkey" FOREIGN KEY ("athleteId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RideDraftChunk" ADD CONSTRAINT "RideDraftChunk_draftId_fkey" FOREIGN KEY ("draftId") REFERENCES "RideDraft"("id") ON DELETE CASCADE ON UPDATE CASCADE;

