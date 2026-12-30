-- Additive migration: trial/subscription plan metadata for organizations (AUTH-11/AUTH-14).
ALTER TABLE "organization"
  ADD COLUMN "plan" TEXT NOT NULL DEFAULT 'TRIAL',
  ADD COLUMN "trialEndsAt" TIMESTAMP(3);

-- Existing organizations receive a trial window starting from their creation date.
UPDATE "organization"
SET "trialEndsAt" = "createdAt" + INTERVAL '14 days'
WHERE "trialEndsAt" IS NULL;
