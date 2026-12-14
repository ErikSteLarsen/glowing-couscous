-- First-week onboarding shows once for new accounts. Every existing account
-- counts as onboarded so it is never shown to people already using the app.
ALTER TABLE "User" ADD COLUMN "onboardedAt" TIMESTAMPTZ(3);

UPDATE "User" SET "onboardedAt" = "createdAt";
