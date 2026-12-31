-- AlterEnum
ALTER TYPE "ConversationState" ADD VALUE IF NOT EXISTS 'COLLECT_FEEDBACK_NOTE';

-- CreateEnum
DO $$ BEGIN
    CREATE TYPE "FeedbackSentiment" AS ENUM ('POSITIVE', 'NEUTRAL', 'NEGATIVE');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "FeedbackReason" AS ENUM ('WAIT_TIME', 'SERVICE_QUALITY', 'STAFF_BEHAVIOR', 'CLEANLINESS', 'PRICING', 'OTHER');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "FeedbackStatus" AS ENUM ('SUBMITTED', 'NEEDS_ATTENTION', 'RESOLVED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- AlterTable
ALTER TABLE "salons" ADD COLUMN IF NOT EXISTS "google_review_url" TEXT;

-- CreateTable
CREATE TABLE IF NOT EXISTS "appointment_feedbacks" (
    "id" TEXT NOT NULL,
    "salon_id" TEXT NOT NULL,
    "appointment_id" TEXT NOT NULL,
    "salon_user_id" TEXT NOT NULL,
    "stylist_id" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "sentiment" "FeedbackSentiment" NOT NULL,
    "reason_tag" "FeedbackReason",
    "comment" TEXT,
    "service_name_snapshot" TEXT NOT NULL,
    "stylist_name_snapshot" TEXT NOT NULL,
    "google_review_sent" BOOLEAN NOT NULL DEFAULT false,
    "status" "FeedbackStatus" NOT NULL DEFAULT 'SUBMITTED',
    "owner_note" TEXT,
    "resolved_at" TIMESTAMPTZ,
    "resolved_by_admin_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "appointment_feedbacks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "appointment_feedbacks_appointment_id_key" ON "appointment_feedbacks"("appointment_id");
CREATE UNIQUE INDEX IF NOT EXISTS "appointment_feedbacks_salon_id_appointment_id_key" ON "appointment_feedbacks"("salon_id", "appointment_id");
CREATE INDEX IF NOT EXISTS "appointment_feedbacks_salon_id_created_at_idx" ON "appointment_feedbacks"("salon_id", "created_at");
CREATE INDEX IF NOT EXISTS "appointment_feedbacks_salon_id_stylist_id_idx" ON "appointment_feedbacks"("salon_id", "stylist_id");
CREATE INDEX IF NOT EXISTS "appointment_feedbacks_salon_id_salon_user_id_idx" ON "appointment_feedbacks"("salon_id", "salon_user_id");
CREATE INDEX IF NOT EXISTS "appointment_feedbacks_salon_id_sentiment_status_idx" ON "appointment_feedbacks"("salon_id", "sentiment", "status");
CREATE INDEX IF NOT EXISTS "appointment_feedbacks_sentiment_status_created_at_idx" ON "appointment_feedbacks"("sentiment", "status", "created_at");

-- AddForeignKey
ALTER TABLE "appointment_feedbacks" ADD CONSTRAINT "appointment_feedbacks_salon_id_fkey" FOREIGN KEY ("salon_id") REFERENCES "salons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "appointment_feedbacks" ADD CONSTRAINT "appointment_feedbacks_salon_id_appointment_id_fkey" FOREIGN KEY ("salon_id", "appointment_id") REFERENCES "appointments"("salon_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "appointment_feedbacks" ADD CONSTRAINT "appointment_feedbacks_salon_id_salon_user_id_fkey" FOREIGN KEY ("salon_id", "salon_user_id") REFERENCES "salon_users"("salon_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "appointment_feedbacks" ADD CONSTRAINT "appointment_feedbacks_salon_id_stylist_id_fkey" FOREIGN KEY ("salon_id", "stylist_id") REFERENCES "stylists"("salon_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
