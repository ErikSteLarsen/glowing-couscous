-- Keep the live app's schema available during the compatible app deployment.
BEGIN;
SET LOCAL lock_timeout = '5s';

LOCK TABLE "User", "TrainingPlan", "Session" IN SHARE ROW EXCLUSIVE MODE;

-- Account erasure still needs to locate authored text on retained sessions.
CREATE TABLE "RetainedSessionAuthor" (
  "userId" INTEGER NOT NULL,
  "sessionId" INTEGER NOT NULL,
  CONSTRAINT "RetainedSessionAuthor_pkey" PRIMARY KEY ("userId", "sessionId"),
  CONSTRAINT "RetainedSessionAuthor_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "RetainedSessionAuthor_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

INSERT INTO "RetainedSessionAuthor" ("userId", "sessionId")
SELECT author."userId", session."id"
FROM "Session" session
LEFT JOIN "TrainingPlan" plan ON plan."id" = session."trainingPlanId"
CROSS JOIN LATERAL (VALUES (session."coachOwnerId"), (session."assignedById"), (plan."coachOwnerId")) author("userId")
WHERE author."userId" IS NOT NULL
  AND session."athleteId" IS DISTINCT FROM author."userId"
ON CONFLICT DO NOTHING;

CREATE INDEX "RetainedSessionAuthor_sessionId_idx" ON "RetainedSessionAuthor"("sessionId");

-- The old release can still assign workouts until Vercel switches traffic.
CREATE FUNCTION capture_retained_session_authors() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO "RetainedSessionAuthor" ("userId", "sessionId")
  SELECT author."userId", NEW."id"
  FROM (VALUES (NEW."coachOwnerId"), (NEW."assignedById"),
    ((SELECT "coachOwnerId" FROM "TrainingPlan" WHERE "id" = NEW."trainingPlanId")))
    AS author("userId")
  WHERE author."userId" IS NOT NULL
    AND NEW."athleteId" IS DISTINCT FROM author."userId"
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER capture_retained_session_authors
AFTER INSERT OR UPDATE OF "coachOwnerId", "assignedById", "trainingPlanId"
ON "Session" FOR EACH ROW EXECUTE FUNCTION capture_retained_session_authors();

-- The compatible app uses the author table during erasure. Keep the old
-- cascading foreign keys from erasing another athlete's training history.
CREATE FUNCTION protect_retained_sessions_on_user_delete() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  UPDATE "Session" session
  SET "coachOwnerId" = CASE WHEN session."coachOwnerId" = OLD."id" THEN NULL ELSE session."coachOwnerId" END,
      "trainingPlanId" = CASE WHEN plan."id" IS NOT NULL THEN NULL ELSE session."trainingPlanId" END
  FROM "Session" owned
  LEFT JOIN "TrainingPlan" plan
    ON plan."id" = owned."trainingPlanId" AND plan."coachOwnerId" = OLD."id"
  WHERE session."id" = owned."id"
    AND session."athleteId" IS DISTINCT FROM OLD."id"
    AND (session."coachOwnerId" = OLD."id" OR plan."id" IS NOT NULL)
    AND (session."athleteId" IS NOT NULL OR EXISTS (
      SELECT FROM "Activity" activity WHERE activity."sessionId" = session."id"
    ));
  RETURN OLD;
END;
$$;

CREATE TRIGGER protect_retained_sessions_on_user_delete
BEFORE DELETE ON "User" FOR EACH ROW EXECUTE FUNCTION protect_retained_sessions_on_user_delete();

COMMIT;
