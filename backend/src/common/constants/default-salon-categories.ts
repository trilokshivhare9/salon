import type { Prisma } from '@prisma/client';

/**
 * Built-in starter categories used whenever MasterCategory rows have not yet
 * been configured in the database, so every new salon launches with practical sections.
 */
export const DEFAULT_SALON_CATEGORIES: ReadonlyArray<{
  name: string;
  icon: string;
  sortOrder: number;
}> = [
  { name: 'Haircut & Styling', icon: 'scissors', sortOrder: 1 },
  { name: 'Hair Treatments', icon: 'sparkles', sortOrder: 2 },
  { name: 'Hair Coloring', icon: 'palette', sortOrder: 3 },
  { name: 'Beard & Shave', icon: 'user', sortOrder: 4 },
  { name: 'Facial & Skin', icon: 'droplets', sortOrder: 5 },
  { name: 'Bridal & Makeup', icon: 'crown', sortOrder: 6 },
];

type CategorySeedClient = Pick<
  Prisma.TransactionClient,
  'masterCategory' | 'serviceCategory'
>;

/**
 * Copies Super-Admin MasterCategory rows into a newly created salon, falling
 * back to DEFAULT_SALON_CATEGORIES if no master categories exist yet.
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
          name: mc.name,
          icon: mc.icon || 'scissors',
          sortOrder: mc.sortOrder ?? index + 1,
        }))
      : DEFAULT_SALON_CATEGORIES;

  await tx.serviceCategory.createMany({
    data: source.map((cat) => ({
      salonId,
      name: cat.name,
      icon: cat.icon,
      sortOrder: cat.sortOrder,
    })),
    skipDuplicates: true,
  });
}
