-- CreateEnum
CREATE TYPE "WhatsAppWebSessionStatus" AS ENUM ('ACTIVE', 'CONSUMED', 'REVOKED', 'EXPIRED');

-- CreateTable
CREATE TABLE "whatsapp_web_sessions" (
    "id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "salon_id" TEXT NOT NULL,
    "salon_slug" TEXT NOT NULL,
    "customer_phone" TEXT NOT NULL,
    "phone_number_id" TEXT,
    "conversation_id" TEXT NOT NULL,
    "intent" TEXT NOT NULL DEFAULT 'BOOK',
    "metadata_json" JSONB,
    "status" "WhatsAppWebSessionStatus" NOT NULL DEFAULT 'ACTIVE',
    "appointment_id" TEXT,
    "receipt_json" JSONB,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "consumed_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "last_accessed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_web_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_web_sessions_token_hash_key" ON "whatsapp_web_sessions"("token_hash");

-- CreateIndex
CREATE INDEX "whatsapp_web_sessions_salon_id_customer_phone_status_idx" ON "whatsapp_web_sessions"("salon_id", "customer_phone", "status");

-- CreateIndex
CREATE INDEX "whatsapp_web_sessions_expires_at_idx" ON "whatsapp_web_sessions"("expires_at");

-- AddForeignKey
ALTER TABLE "whatsapp_web_sessions" ADD CONSTRAINT "whatsapp_web_sessions_salon_id_fkey" FOREIGN KEY ("salon_id") REFERENCES "salons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

