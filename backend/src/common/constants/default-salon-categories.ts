import type { Prisma } from '@prisma/client';

export const CURRENT_DEFAULT_CATEGORIES_VERSION = 3;

/**
 * Built-in 14 universal + women's beauty & nail studio starter categories.
 * Seeded into master_categories on startup and inherited by every salon.
 */
export const DEFAULT_SALON_CATEGORIES: ReadonlyArray<{
  name: string;
  icon: string;
  sortOrder: number;
}> = [
  { name: 'Haircut & Styling', icon: '💇', sortOrder: 1 },
  { name: 'Beard & Shave', icon: '🧔', sortOrder: 2 },
  { name: 'Hair Spa & Massage', icon: '💆', sortOrder: 3 },
  { name: 'Hair Color', icon: '🎨', sortOrder: 4 },
  { name: 'Keratin & Smoothening', icon: '🪄', sortOrder: 5 },
  { name: 'Facial & Cleanup', icon: '🧴', sortOrder: 6 },
  { name: 'Bleach & De-Tan', icon: '🫧', sortOrder: 7 },
  { name: 'Threading & Lashes', icon: '👁️', sortOrder: 8 },
  { name: 'Waxing & Hair Removal', icon: '✨', sortOrder: 9 },
  { name: 'Manicure & Pedicure', icon: '💅', sortOrder: 10 },
  { name: 'Nail Art & Extensions', icon: '💎', sortOrder: 11 },
  { name: 'Bridal & Party Makeup', icon: '💄', sortOrder: 12 },
  { name: 'Body Spa & Polishing', icon: '🧖', sortOrder: 13 },
  { name: 'Packages & Combos', icon: '👑', sortOrder: 14 },
];

const LEGACY_ICON_TO_EMOJI: Record<string, string> = {
  scissors: '💇',
  scissor: '💇',
  '✂️': '💇',
  sparkles: '✨',
  palette: '🎨',
  brush: '🎨',
  user: '🧔',
  droplets: '🧴',
  droplet: '🧴',
  crown: '👑',
  wand2: '🪄',
  eye: '👁️',
  gem: '💎',
};

const LEGACY_NAME_ALIASES: Record<string, string> = {
  'haircut & styling': 'Haircut & Styling',
  'beard & shave': 'Beard & Shave',
  'hair treatments': 'Hair Spa & Massage',
  'hair spa & massage': 'Hair Spa & Massage',
  'hair coloring': 'Hair Color',
  'hair color': 'Hair Color',
  'facial & skin': 'Facial & Cleanup',
  'facial & cleanup': 'Facial & Cleanup',
  'bridal & makeup': 'Bridal & Party Makeup',
  'bridal & party makeup': 'Bridal & Party Makeup',
  'waxing & threading': 'Waxing & Hair Removal',
  'waxing & hair removal': 'Waxing & Hair Removal',
  'nails & pedicure': 'Manicure & Pedicure',
  'manicure & pedicure': 'Manicure & Pedicure',
};

/**
 * Resolves raw ASCII icon tokens (e.g. "palette", "user", "droplets") or empty strings
 * into clean Unicode emojis matching the category theme.
 */
export function normalizeMasterCategoryIcon(
  rawIcon?: string | null,
  categoryName?: string | null,
): string {
  const trimmed = String(rawIcon || '').trim();
  const lower = trimmed.toLowerCase();
  if (lower && LEGACY_ICON_TO_EMOJI[lower]) {
    return LEGACY_ICON_TO_EMOJI[lower];
  }
  if (trimmed && !/^[a-z0-9_-\s]+$/i.test(trimmed) && !trimmed.startsWith('<')) {
    return trimmed;
  }

  const n = String(categoryName || '').toLowerCase();
  if (/package|combo|vip/i.test(n)) return '👑';
  if (/beard|shave|mustache/i.test(n)) return '🧔';
  if (/nail\s*art|extension|acrylic|gel\s*nail/i.test(n)) return '💎';
  if (/manicure|pedicure|nail/i.test(n)) return '💅';
  if (/keratin|botox|smooth|rebond|cysteine/i.test(n)) return '🪄';
  if (/color|colour|highlight|tint|balayage/i.test(n)) return '🎨';
  if (/bleach|detan|de-tan/i.test(n)) return '🫧';
  if (/thread|lash|brow|eye/i.test(n)) return '👁️';
  if (/wax|hair\s*removal/i.test(n)) return '✨';
  if (/body\s*spa|polish|ubtan/i.test(n)) return '🧖';
  if (/facial|cleanup|clean\s*up|skin/i.test(n)) return '🧴';
  if (/spa|massage|champi/i.test(n)) return '💆';
  if (/bridal|makeup|draping/i.test(n)) return '💄';
  return '💇';
}

const LEGACY_MASTER_UPGRADES: Record<string, string> = {
  'hair treatments': 'Hair Spa & Massage',
  'hair coloring': 'Hair Color',
  'facial & skin': 'Facial & Cleanup',
  'bridal & makeup': 'Bridal & Party Makeup',
};

/**
 * Ensures master_categories has all 14 default universal categories with clean emojis
 * and upgrades/deduplicates any legacy starter rows (e.g. "Hair Coloring" -> "Hair Color").
 */
export async function syncDefaultMasterCategories(prisma: any): Promise<any[]> {
  if (!prisma?.masterCategory?.findMany || !prisma?.masterCategory?.createMany) {
    return [];
  }

  let existing: Array<{
    id: string;
    name: string;
    icon: string | null;
    sortOrder: number;
  }> = await prisma.masterCategory.findMany({
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });

  const existingByLowerName = new Map(
    existing.map((m) => [m.name.trim().toLowerCase(), m]),
  );

  // 1. Upgrade or deduplicate old legacy starter master rows cleanly
  for (const row of existing) {
    const lowerName = row.name.trim().toLowerCase();
    const targetName = LEGACY_MASTER_UPGRADES[lowerName];
    if (targetName) {
      const targetDef = DEFAULT_SALON_CATEGORIES.find(
        (d) => d.name.toLowerCase() === targetName.toLowerCase(),
      );
      const targetRow = existingByLowerName.get(targetName.toLowerCase());
      if (!targetRow && targetDef && typeof prisma.masterCategory?.update === 'function') {
        await prisma.masterCategory
          .update({
            where: { id: row.id },
            data: {
              name: targetDef.name,
              icon: targetDef.icon,
              sortOrder: targetDef.sortOrder,
            },
          })
          .catch(() => {});
        existingByLowerName.delete(lowerName);
        row.name = targetDef.name;
        row.icon = targetDef.icon;
        row.sortOrder = targetDef.sortOrder;
        existingByLowerName.set(targetName.toLowerCase(), row);
      } else if (
        targetRow &&
        targetRow.id !== row.id &&
        typeof prisma.masterCategory?.delete === 'function'
      ) {
        if (typeof prisma.serviceCategory?.deleteMany === 'function') {
          await prisma.serviceCategory
            .deleteMany({
              where: { masterCategoryId: row.id, services: { none: {} } },
            })
            .catch(() => {});
        }
        await prisma.masterCategory.delete({ where: { id: row.id } }).catch(() => {});
        existingByLowerName.delete(lowerName);
      }
      continue;
    }

    const cleanIcon = normalizeMasterCategoryIcon(row.icon, row.name);
    if (cleanIcon !== row.icon && typeof prisma.masterCategory?.update === 'function') {
      await prisma.masterCategory
        .update({
          where: { id: row.id },
          data: { icon: cleanIcon },
        })
        .catch(() => {});
      row.icon = cleanIcon;
    }
  }

  const missingMasters = DEFAULT_SALON_CATEGORIES.filter(
    (def) => !existingByLowerName.has(def.name.toLowerCase()),
  );

  if (missingMasters.length > 0) {
    await prisma.masterCategory.createMany({
      data: missingMasters.map((def) => ({
        name: def.name,
        icon: def.icon,
        sortOrder: def.sortOrder,
      })),
      skipDuplicates: true,
    });
  }

  existing = await prisma.masterCategory.findMany({
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });
  return existing;
}

type CategorySeedClient = Pick<
  Prisma.TransactionClient,
  'masterCategory' | 'serviceCategory'
> & {
  salon?: Partial<Pick<Prisma.TransactionClient['salon'], 'update' | 'findMany'>>;
};

/**
 * Copies Super-Admin MasterCategory rows into a newly created salon's ServiceCategory table,
 * recording masterCategoryId lineage. Falls back to DEFAULT_SALON_CATEGORIES if table is empty.
 */
export async function seedDefaultSalonCategories(
  tx: CategorySeedClient,
  salonId: string,
): Promise<void> {
  if (!tx.serviceCategory) return;

  const masterCategories = tx.masterCategory
    ? await tx.masterCategory.findMany({
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      })
    : [];

  const source =
    masterCategories.length > 0
      ? masterCategories.map((mc, index) => ({
          masterCategoryId: mc.id as string | null,
          name: mc.name,
          icon: normalizeMasterCategoryIcon(mc.icon, mc.name),
          sortOrder: mc.sortOrder ?? index + 1,
        }))
      : DEFAULT_SALON_CATEGORIES.map((def) => ({
          masterCategoryId: null as string | null,
          name: def.name,
          icon: def.icon,
          sortOrder: def.sortOrder,
        }));

  await tx.serviceCategory.createMany({
    data: source.map((cat) => ({
      salonId,
      masterCategoryId: cat.masterCategoryId,
      name: cat.name,
      icon: cat.icon,
      sortOrder: cat.sortOrder,
      isCustomized: false,
    })),
    skipDuplicates: true,
  });

  if (typeof tx.salon?.update === 'function') {
    await tx.salon
      .update({
        where: { id: salonId },
        data: { defaultCategoriesVersion: CURRENT_DEFAULT_CATEGORIES_VERSION },
      })
      .catch(() => {});
  }
}

/**
 * Ensures MasterCategory defaults exist in master_categories and runs a one-time
 * duplicate-safe sync onto every already-registered salon (defaultCategoriesVersion < 2).
 */
export async function syncDefaultCategoriesAcrossAllSalons(
  prisma: any,
): Promise<void> {
  if (!prisma?.salon?.findMany || !prisma?.serviceCategory?.findMany) return;

  const masterCategories = await syncDefaultMasterCategories(prisma);
  if (masterCategories.length === 0) return;

  const masterByLowerName = new Map<string, any>(
    masterCategories.map((m: any) => [m.name.trim().toLowerCase(), m]),
  );

  const outdatedSalons: Array<{ id: string; hiddenMasterCategoryIds?: string[] }> =
    await prisma.salon.findMany({
      where: { defaultCategoriesVersion: { lt: CURRENT_DEFAULT_CATEGORIES_VERSION } },
      select: { id: true, hiddenMasterCategoryIds: true },
    });

  for (const salon of outdatedSalons) {
    const hiddenSet = new Set(salon.hiddenMasterCategoryIds || []);
    const existingCats: Array<{
      id: string;
      name: string;
      icon: string | null;
      masterCategoryId: string | null;
      _count?: { services?: number };
    }> = await prisma.serviceCategory.findMany({
      where: { salonId: salon.id },
      select: {
        id: true,
        name: true,
        icon: true,
        masterCategoryId: true,
        _count: { select: { services: true } },
      },
    });

    const linkedMasterIds = new Set<string>(
      existingCats.map((c) => c.masterCategoryId).filter(Boolean) as string[],
    );
    const takenNamesLower = new Set<string>(
      existingCats.map((c) => c.name.trim().toLowerCase()),
    );

    for (const cat of existingCats) {
      const lowerName = cat.name.trim().toLowerCase();
      const aliasTargetName = LEGACY_NAME_ALIASES[lowerName];
      const matchedMaster =
        (cat.masterCategoryId
          ? masterCategories.find((m: any) => m.id === cat.masterCategoryId)
          : undefined) ||
        masterByLowerName.get(lowerName) ||
        (aliasTargetName ? masterByLowerName.get(aliasTargetName.toLowerCase()) : undefined);

      const serviceCount = cat._count?.services ?? 0;
      const cleanIcon = normalizeMasterCategoryIcon(cat.icon, cat.name);

      if (matchedMaster) {
        const masterTakenByOther =
          linkedMasterIds.has(matchedMaster.id) &&
          cat.masterCategoryId !== matchedMaster.id;

        if (serviceCount === 0 && !masterTakenByOther) {
          const targetNameLower = matchedMaster.name.trim().toLowerCase();
          const nameFree =
            targetNameLower === lowerName || !takenNamesLower.has(targetNameLower);

          if (nameFree) {
            await prisma.serviceCategory
              .update({
                where: { id: cat.id },
                data: {
                  masterCategoryId: matchedMaster.id,
                  name: matchedMaster.name,
                  icon: normalizeMasterCategoryIcon(matchedMaster.icon, matchedMaster.name),
                  sortOrder: matchedMaster.sortOrder,
                  isCustomized: false,
                },
              })
              .catch(() => {});
            linkedMasterIds.add(matchedMaster.id);
            takenNamesLower.delete(lowerName);
            takenNamesLower.add(targetNameLower);
            continue;
          }
        }

        // Populated or already-renamed category: preserve owner's name & services, link cleanly
        const updateData: Record<string, any> = {};
        if (!masterTakenByOther && !cat.masterCategoryId) {
          updateData.masterCategoryId = matchedMaster.id;
          linkedMasterIds.add(matchedMaster.id);
        }
        if (cleanIcon !== cat.icon) {
          updateData.icon = cleanIcon;
        }
        if (lowerName !== matchedMaster.name.trim().toLowerCase()) {
          updateData.isCustomized = true;
        }
        if (Object.keys(updateData).length > 0) {
          await prisma.serviceCategory
            .update({ where: { id: cat.id }, data: updateData })
            .catch(() => {});
        }
      } else if (cleanIcon !== cat.icon) {
        await prisma.serviceCategory
          .update({ where: { id: cat.id }, data: { icon: cleanIcon } })
          .catch(() => {});
      }
    }

    const toCreate = masterCategories.filter(
      (mc: any) =>
        !hiddenSet.has(mc.id) &&
        !linkedMasterIds.has(mc.id) &&
        !takenNamesLower.has(mc.name.trim().toLowerCase()),
    );

    if (toCreate.length > 0) {
      await prisma.serviceCategory.createMany({
        data: toCreate.map((mc: any) => ({
          salonId: salon.id,
          masterCategoryId: mc.id,
          name: mc.name,
          icon: normalizeMasterCategoryIcon(mc.icon, mc.name),
          sortOrder: mc.sortOrder,
          isCustomized: false,
        })),
        skipDuplicates: true,
      });
    }

    await prisma.salon
      .update({
        where: { id: salon.id },
        data: { defaultCategoriesVersion: CURRENT_DEFAULT_CATEGORIES_VERSION },
      })
      .catch(() => {});
  }
}
