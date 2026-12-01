CREATE TABLE "CommunityCopyRequest" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "requestKey" TEXT NOT NULL,
    "sourceKind" TEXT NOT NULL,
    "sourceId" INTEGER NOT NULL,
    "resultId" INTEGER NOT NULL,
    "copiedWorkouts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CommunityCopyRequest_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CommunityCopyRequest_userId_requestKey_key" ON "CommunityCopyRequest"("userId", "requestKey");

ALTER TABLE "CommunityCopyRequest" ADD CONSTRAINT "CommunityCopyRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
