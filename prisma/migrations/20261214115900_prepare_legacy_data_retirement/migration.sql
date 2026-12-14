BEGIN;

ALTER TABLE "Session" ALTER COLUMN "sport" SET DEFAULT 'BIKING';
ALTER TABLE "PlacementRequest" ADD COLUMN "legacySportMetricsJson" TEXT;

-- Old application instances can still start rides before the new deploy serves traffic.
-- Preserve the exact hash input on the receipt while both versions can write.
CREATE FUNCTION capture_started_workout_receipt_metrics() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."requestKey" LIKE 'start:%' THEN
    SELECT s."sportMetricsJson" INTO NEW."legacySportMetricsJson"
    FROM "Session" s
    WHERE s."id"::text = (NEW."sessionIdsJson"::jsonb ->> 0)
      AND s."athleteId" = NEW."userId" AND s."source" = 'athlete-started';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER capture_started_workout_receipt_metrics
BEFORE INSERT OR UPDATE OF "sessionIdsJson" ON "PlacementRequest"
FOR EACH ROW EXECUTE FUNCTION capture_started_workout_receipt_metrics();

COMMIT;
