const { PrismaClient } = require('@prisma/client');

/**
 * Idempotent post-`prisma db push` repair & backfill for Central WhatsApp + Multi-Salon routing.
 * Safe to run on every deploy without failing on `db push`-managed production databases.
 */
async function main() {
  const prisma = new PrismaClient();
  const centralPhoneId = String(process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  try {
    // 0. Guard: Never allow the central shared WHATSAPP_PHONE_NUMBER_ID to remain bound as DEDICATED on any salon
    let clearedCentral = 0;
    if (centralPhoneId) {
      clearedCentral = await prisma.$executeRawUnsafe(
        `
          UPDATE "whatsapp_accounts"
          SET "mode" = 'SHARED',
              "phone_number_id" = NULL,
              "display_phone_number" = NULL,
              "waba_id" = NULL,
              "access_token_encrypted" = NULL,
              "webhook_verify_token" = NULL,
              "is_active" = true
          WHERE TRIM(COALESCE("phone_number_id", '')) = $1;
        `,
        centralPhoneId,
      );
    }

    // 1. Preserve existing salons that already had a unique non-central WhatsApp Phone Number ID as DEDICATED
    const updatedDedicated = await prisma.$executeRawUnsafe(`
      UPDATE "whatsapp_accounts" wa
      SET "mode" = 'DEDICATED',
          "display_phone_number" = COALESCE(wa."display_phone_number", NULLIF(TRIM(s."phone"), ''))
      FROM "salons" s
      WHERE wa."salon_id" = s."id"
        AND wa."phone_number_id" IS NOT NULL
        AND TRIM(wa."phone_number_id") <> ''
        AND ($1 = '' OR TRIM(wa."phone_number_id") <> $1)
        AND wa."phone_number_id" IN (
          SELECT "phone_number_id"
          FROM "whatsapp_accounts"
          WHERE "phone_number_id" IS NOT NULL AND TRIM("phone_number_id") <> ''
          GROUP BY "phone_number_id"
          HAVING COUNT(*) = 1
        );
    `, centralPhoneId);

    // 2. Ensure rows without phone_number_id stay clean SHARED
    await prisma.$executeRawUnsafe(`
      UPDATE "whatsapp_accounts"
      SET "mode" = 'SHARED',
          "phone_number_id" = NULL,
          "display_phone_number" = NULL
      WHERE "phone_number_id" IS NULL OR TRIM("phone_number_id") = '';
    `);

    // 3. Ensure every salon has at least a default SHARED whatsapp_accounts row
    const insertedShared = await prisma.$executeRawUnsafe(`
      INSERT INTO "whatsapp_accounts" ("id", "salon_id", "mode", "is_active", "created_at", "updated_at")
      SELECT gen_random_uuid()::TEXT, s."id", 'SHARED', true, NOW(), NOW()
      FROM "salons" s
      LEFT JOIN "whatsapp_accounts" wa ON wa."salon_id" = s."id"
      WHERE wa."id" IS NULL;
    `);

    // 4. Ensure unique partial index for DEDICATED phone_number_id exists
    await prisma.$executeRawUnsafe(`
      CREATE UNIQUE INDEX IF NOT EXISTS "whatsapp_accounts_dedicated_phone_number_id_key"
        ON "whatsapp_accounts"("phone_number_id")
        WHERE "mode" = 'DEDICATED' AND "phone_number_id" IS NOT NULL;
    `);

    // 5. Deterministically backfill any missing salons.salon_code values
    const missingCodeSalons = await prisma.salon.findMany({
      where: {
        OR: [{ salonCode: null }, { salonCode: '' }],
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true, name: true },
    });

    let backfilledCodes = 0;
    if (missingCodeSalons.length > 0) {
      const existingRows = await prisma.salon.findMany({
        where: { salonCode: { not: null } },
        select: { salonCode: true },
      });
      const usedCodes = new Set(
        existingRows.map((r) => String(r.salonCode || '').trim().toUpperCase()).filter(Boolean),
      );

      for (const salon of missingCodeSalons) {
        let base = String(salon.name || '')
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '')
          .slice(0, 5);
        if (base.length < 3) {
          base = (base || 'SLON').padEnd(3, 'X');
        }
        let idx = 1;
        let candidate = '';
        do {
          candidate = `${base}${String(idx).padStart(2, '0')}`;
          idx += 1;
        } while (usedCodes.has(candidate));

        usedCodes.add(candidate);
        await prisma.salon.update({
          where: { id: salon.id },
          data: { salonCode: candidate },
        });
        backfilledCodes += 1;
      }
    }

    console.log(
      `[Backfill] Central ID reset to SHARED: ${clearedCentral}, Dedicated preserved: ${updatedDedicated}, Missing WA rows created: ${insertedShared}, Salon codes backfilled: ${backfilledCodes}`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[Backfill] Failed:', err);
  process.exit(1);
});

