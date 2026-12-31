-- AlterTable
ALTER TABLE "salons" ADD COLUMN IF NOT EXISTS "auto_cancel_on_15m_no_reply" BOOLEAN NOT NULL DEFAULT false;
