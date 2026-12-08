-- Central Shared WhatsApp Number & Multi-Salon Routing Migration
-- Safe for existing production data when applied before/alongside code deploy.

-- 1. Create WhatsAppMode enum
CREATE TYPE "WhatsAppMode" AS ENUM ('SHARED', 'DEDICATED');

-- 2. Add salon_code to salons and backfill any existing rows deterministically
ALTER TABLE "salons" ADD COLUMN IF NOT EXISTS "salon_code" TEXT;

DO $$
DECLARE
  rec RECORD;
  base_prefix TEXT;
  candidate TEXT;
  idx INTEGER;
BEGIN
  FOR rec IN SELECT id, name FROM "salons" WHERE "salon_code" IS NULL ORDER BY "created_at" ASC LOOP
    base_prefix := UPPER(REGEXP_REPLACE(COALESCE(rec.name, ''), '[^A-Za-z0-9]', '', 'g'));
    base_prefix := LEFT(base_prefix, 5);
    IF LENGTH(base_prefix) < 3 THEN
      base_prefix := RPAD(COALESCE(NULLIF(base_prefix, ''), 'SLON'), 3, 'X');
    END IF;

    idx := 1;
    LOOP
      candidate := base_prefix || LPAD(idx::TEXT, 2, '0');
      EXIT WHEN NOT EXISTS (
        SELECT 1 FROM "salons" WHERE UPPER("salon_code") = candidate
      );
      idx := idx + 1;
    END LOOP;

    UPDATE "salons" SET "salon_code" = candidate WHERE id = rec.id;
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "salons_salon_code_key" ON "salons"("salon_code");

-- 3. Add last_active_salon_id to users and backfill from most recent active salon booking
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "last_active_salon_id" TEXT;
CREATE INDEX IF NOT EXISTS "users_last_active_salon_id_idx" ON "users"("last_active_salon_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_last_active_salon_id_fkey'
  ) THEN
    ALTER TABLE "users"
      ADD CONSTRAINT "users_last_active_salon_id_fkey"
      FOREIGN KEY ("last_active_salon_id") REFERENCES "salons"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

UPDATE "users" u
SET "last_active_salon_id" = sub."salon_id"
FROM (
  SELECT DISTINCT ON (su."user_id") su."user_id", a."salon_id"
  FROM "appointments" a
  JOIN "salon_users" su ON su."id" = a."salon_user_id"
  JOIN "salons" s ON s."id" = a."salon_id"
  WHERE s."status" = 'ACTIVE'
  ORDER BY su."user_id", a."created_at" DESC
) sub
WHERE u."id" = sub."user_id"
  AND u."last_active_salon_id" IS NULL;

-- 4. Update whatsapp_accounts for SHARED (.env central) & DEDICATED modes
DROP INDEX IF EXISTS "whatsapp_accounts_phone_number_id_key";

ALTER TABLE "whatsapp_accounts"
  ADD COLUMN IF NOT EXISTS "mode" "WhatsAppMode" NOT NULL DEFAULT 'SHARED',
  ADD COLUMN IF NOT EXISTS "display_phone_number" TEXT,
  ALTER COLUMN "phone_number_id" DROP NOT NULL,
  ALTER COLUMN "access_token_encrypted" DROP NOT NULL,
  ALTER COLUMN "webhook_verify_token" DROP NOT NULL;

-- Preserve existing salons that already have a connected WhatsApp Phone Number ID as DEDICATED
UPDATE "whatsapp_accounts" wa
SET "mode" = 'DEDICATED',
    "display_phone_number" = COALESCE(wa."display_phone_number", NULLIF(TRIM(s."phone"), ''))
FROM "salons" s
WHERE wa."salon_id" = s."id"
  AND wa."phone_number_id" IS NOT NULL
  AND TRIM(wa."phone_number_id") <> '';

-- Normalize any rows without a phone_number_id to SHARED (.env central number as single source of truth)
UPDATE "whatsapp_accounts"
SET "mode" = 'SHARED',
    "phone_number_id" = NULL,
    "display_phone_number" = NULL
WHERE "phone_number_id" IS NULL OR TRIM("phone_number_id") = '';

-- Ensure every existing salon has a default SHARED whatsapp_accounts row
INSERT INTO "whatsapp_accounts" ("id", "salon_id", "mode", "is_active", "created_at", "updated_at")
SELECT gen_random_uuid()::TEXT, s."id", 'SHARED', true, NOW(), NOW()
FROM "salons" s
LEFT JOIN "whatsapp_accounts" wa ON wa."salon_id" = s."id"
WHERE wa."id" IS NULL;

CREATE INDEX IF NOT EXISTS "whatsapp_accounts_phone_number_id_mode_idx"
  ON "whatsapp_accounts"("phone_number_id", "mode");

CREATE UNIQUE INDEX IF NOT EXISTS "whatsapp_accounts_dedicated_phone_number_id_key"
  ON "whatsapp_accounts"("phone_number_id")
  WHERE "mode" = 'DEDICATED' AND "phone_number_id" IS NOT NULL;

-- 5. Add phone_number_id audit column to whatsapp_logs
ALTER TABLE "whatsapp_logs" ADD COLUMN IF NOT EXISTS "phone_number_id" TEXT;
CREATE INDEX IF NOT EXISTS "whatsapp_logs_phone_number_id_created_at_idx"
  ON "whatsapp_logs"("phone_number_id", "created_at");

