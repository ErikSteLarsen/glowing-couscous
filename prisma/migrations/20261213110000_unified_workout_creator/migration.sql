ALTER TABLE "Session" ADD COLUMN "structureJson" TEXT;
ALTER TABLE "Block"
  ADD COLUMN "cadenceRpm" INTEGER,
  ADD COLUMN "controlMode" TEXT,
  ADD COLUMN "rampDirection" TEXT;
