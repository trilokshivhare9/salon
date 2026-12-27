import type {
  ServiceAssignedStylist,
  ServiceCategoryRecord,
  ServiceRecord,
  ServicesFilterState,
  ServicesKpiSummary,
  ServiceTargetGender,
} from '@/features/services/types';
import {
  formatCategoryIcon,
  guessCategoryIcon,
  normalizeTargetGender,
} from '@/features/services/utils/category-icons';

export const SERVICE_DURATION_OPTIONS: number[] = Array.from(
  { length: 31 },
  (_, idx) => 30 + idx * 15, // 30m .. 480m in 15-min increments matching backend DTO
);

export function formatDurationLabel(minutes: number): string {
  const mins = Math.max(30, Number(minutes || 30));
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hrs > 0 && rem === 0) return `${hrs}h`;
  if (hrs > 0) return `${hrs}h ${rem}m`;
  return `${mins}m`;
}

export function formatCategoryDisplayName(raw?: string | null): string {
  const clean = String(raw || 'General').trim() || 'General';
  if (clean === clean.toUpperCase() && clean.length > 3) {
    return clean.toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
  return clean;
}

export function normalizeServiceCategory(raw: unknown): ServiceCategoryRecord {
  const rec = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const name = String(rec.name || 'General').trim() || 'General';
  const countObj = rec._count as { services?: number } | undefined;
  return {
    id: String(rec.id || ''),
    name,
    icon: formatCategoryIcon(rec.icon as string | undefined, name),
    sortOrder: Number(rec.sortOrder ?? 0),
    servicesCount: Number(countObj?.services ?? rec.servicesCount ?? 0),
  };
}

export function normalizeServiceRecord(raw: unknown): ServiceRecord {
  const rec = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const catObj = rec.serviceCategory as
    | { id?: string; name?: string; icon?: string }
    | undefined
    | null;
  const category = String(catObj?.name || rec.category || 'General').trim() || 'General';
  const rawLinks = Array.isArray(rec.stylists) ? rec.stylists : [];

  const stylists: ServiceAssignedStylist[] = [];
  for (const entry of rawLinks) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const st = (obj.stylist && typeof obj.stylist === 'object'
      ? obj.stylist
      : obj) as Record<string, unknown>;
    if (!st.id && !st.name) continue;
    stylists.push({
      id: String(st.id || obj.stylistId || ''),
      name: String(st.name || 'Stylist'),
      specialization:
        typeof st.specialization === 'string' ? st.specialization : null,
      status: typeof st.status === 'string' ? st.status : undefined,
    });
  }

  const countObj = rec._count as { stylists?: number } | undefined;
  const stylistsCount =
    stylists.length > 0 ? stylists.length : Number(countObj?.stylists ?? 0);

  const rawIcon = typeof catObj?.icon === 'string' ? catObj.icon : undefined;
  const resolvedIcon =
    rawIcon && !['scissors', 'scissor', '✂️'].includes(rawIcon.trim().toLowerCase())
      ? formatCategoryIcon(rawIcon, category)
      : guessCategoryIcon(`${category} ${String(rec.name || '')}`);

  return {
    id: String(rec.id || ''),
    name: String(rec.name || 'Salon Service'),
    description:
      typeof rec.description === 'string' && rec.description.trim()
        ? rec.description.trim()
        : null,
    price: Number(rec.price ?? 0),
    durationMinutes: Number(rec.durationMinutes ?? 30),
    category,
    categoryId:
      typeof rec.categoryId === 'string'
        ? rec.categoryId
        : catObj?.id
          ? String(catObj.id)
          : null,
    categoryIcon: resolvedIcon,
    targetGender: normalizeTargetGender(rec.targetGender as string | undefined),
    status: String(rec.status || 'ACTIVE').toUpperCase() === 'INACTIVE'
      ? 'INACTIVE'
      : 'ACTIVE',
    stylists,
    stylistsCount,
    createdAt: typeof rec.createdAt === 'string' ? rec.createdAt : null,
  };
}

export function computeServicesKpis(
  services: ServiceRecord[],
  categoriesCount: number,
): ServicesKpiSummary {
  let active = 0;
  let paused = 0;
  let unassignedCount = 0;
  const catNames = new Set<string>();

  for (const s of services) {
    if (s.status === 'ACTIVE') active += 1;
    else paused += 1;
    if (s.stylistsCount === 0) unassignedCount += 1;
    if (s.category) catNames.add(s.category.toLowerCase());
  }

  return {
    total: services.length,
    active,
    paused,
    categoriesCount: Math.max(categoriesCount, catNames.size),
    unassignedCount,
  };
}

export function filterServices(
  services: ServiceRecord[],
  filters: ServicesFilterState,
): ServiceRecord[] {
  const q = filters.searchQuery.trim().toLowerCase();
  const catKey = filters.category.trim().toLowerCase();

  return services.filter((svc) => {
    if (catKey && catKey !== 'all' && svc.category.toLowerCase() !== catKey) {
      return false;
    }

    if (filters.gender !== 'ALL' && svc.targetGender !== filters.gender) {
      return false;
    }

    if (filters.statusFilter === 'ACTIVE' && svc.status !== 'ACTIVE') {
      return false;
    }
    if (filters.statusFilter === 'PAUSED' && svc.status !== 'INACTIVE') {
      return false;
    }
    if (filters.statusFilter === 'UNASSIGNED' && svc.stylistsCount > 0) {
      return false;
    }

    if (!q) return true;
    return (
      svc.name.toLowerCase().includes(q) ||
      svc.category.toLowerCase().includes(q) ||
      (svc.description || '').toLowerCase().includes(q) ||
      svc.stylists.some((st) => st.name.toLowerCase().includes(q))
    );
  });
}

export function buildDefaultServiceDescription(
  name: string,
  category: string,
  gender: ServiceTargetGender,
): string {
  const lower = `${name} ${category}`.toLowerCase();
  if (lower.includes('haircut') || lower.includes('cut')) {
    if (gender === 'FEMALE') {
      return 'Precision haircut with wash and custom blow-dry styling finish.';
    }
    if (gender === 'MALE') {
      return 'Tailored clipper and scissor cut with crisp neck & side finish.';
    }
    if (gender === 'KIDS') {
      return 'Gentle, comfortable kids haircut with neat styling.';
    }
    return 'Custom precision haircut with consultation and styling finish.';
  }
  if (lower.includes('beard') || lower.includes('shave')) {
    return 'Hot towel prep, sharp beard shaping, and soothing skin finish.';
  }
  if (lower.includes('color') || lower.includes('highlight')) {
    return 'Rich professional hair color with glossy conditioning finish.';
  }
  if (lower.includes('facial') || lower.includes('skin')) {
    return 'Deep cleansing facial with gentle exfoliation and hydration glow.';
  }
  return `Professional ${name || 'salon'} service with expert care.`;
}

export const POPULAR_CATEGORY_PRESETS: Array<{
  name: string;
  icon: string;
  isDefaultStarter?: boolean;
}> = [
  { name: 'Haircut & Styling', icon: '✂️', isDefaultStarter: true },
  { name: 'Hair Treatments', icon: '💆', isDefaultStarter: true },
  { name: 'Hair Coloring', icon: '🎨', isDefaultStarter: true },
  { name: 'Beard & Shave', icon: '🧔', isDefaultStarter: true },
  { name: 'Facial & Skin', icon: '🧴', isDefaultStarter: true },
  { name: 'Bridal & Makeup', icon: '💄', isDefaultStarter: true },
  { name: 'Nails & Pedicure', icon: '💅' },
  { name: 'Waxing & Threading', icon: '✨' },
];

export const DEFAULT_STARTER_CATEGORIES = POPULAR_CATEGORY_PRESETS.filter(
  (p) => p.isDefaultStarter,
);

export function getMissingDefaultCategories(existingNames: string[]) {
  const existing = new Set(existingNames.map((n) => n.trim().toLowerCase()));
  return DEFAULT_STARTER_CATEGORIES.filter(
    (preset) => !existing.has(preset.name.toLowerCase()),
  );
}

export interface GroupedServiceSection {
  key: string;
  name: string;
  icon: string;
  sortOrder: number;
  services: ServiceRecord[];
  minPrice: number | null;
  maxPrice: number | null;
}

/**
 * Groups filtered services under their configured category headers in catalog sort order.
 */
export function groupServicesByCategory(
  services: ServiceRecord[],
  categories: ServiceCategoryRecord[],
): GroupedServiceSection[] {
  const categoryOrder = new Map<string, ServiceCategoryRecord>();
  const idToCategory = new Map<string, ServiceCategoryRecord>();
  for (const cat of categories) {
    categoryOrder.set(cat.name.trim().toLowerCase(), cat);
    idToCategory.set(cat.id, cat);
  }

  const groups = new Map<string, GroupedServiceSection>();

  for (const svc of services) {
    const matchedCat =
      (svc.categoryId ? idToCategory.get(svc.categoryId) : undefined) ||
      categoryOrder.get(svc.category.trim().toLowerCase());
    const name = matchedCat?.name || svc.category || 'General';
    const key = name.trim().toLowerCase();

    let bucket = groups.get(key);
    if (!bucket) {
      bucket = {
        key,
        name,
        icon: matchedCat?.icon || svc.categoryIcon || 'scissors',
        sortOrder: matchedCat?.sortOrder ?? 999,
        services: [],
        minPrice: null,
        maxPrice: null,
      };
      groups.set(key, bucket);
    }

    bucket.services.push(svc);
    const p = Number(svc.price || 0);
    bucket.minPrice = bucket.minPrice === null ? p : Math.min(bucket.minPrice, p);
    bucket.maxPrice = bucket.maxPrice === null ? p : Math.max(bucket.maxPrice, p);
  }

  return Array.from(groups.values()).sort(
    (a, b) => a.sortOrder - b.sortOrder || b.services.length - a.services.length || a.name.localeCompare(b.name),
  );
}

export interface EnrichedCategoryOverview {
  id: string;
  name: string;
  icon: string;
  sortOrder: number;
  isConfiguredRecord: boolean;
  services: ServiceRecord[];
  activeCount: number;
  pausedCount: number;
  minPrice: number | null;
  maxPrice: number | null;
  menuSharePct: number;
}

/**
 * Combines backend ServiceCategory records + Services into informative cards
 * showing assigned service lists, active/paused breakdown, and price range.
 */
export function buildCategoryOverviews(
  categories: ServiceCategoryRecord[],
  services: ServiceRecord[],
): EnrichedCategoryOverview[] {
  const map = new Map<string, EnrichedCategoryOverview>();

  for (const cat of categories) {
    const key = cat.name.trim().toLowerCase();
    map.set(key, {
      id: cat.id,
      name: cat.name,
      icon: cat.icon,
      sortOrder: cat.sortOrder,
      isConfiguredRecord: true,
      services: [],
      activeCount: 0,
      pausedCount: 0,
      minPrice: null,
      maxPrice: null,
      menuSharePct: 0,
    });
  }

  for (const svc of services) {
    const key = svc.category.trim().toLowerCase();
    let entry = map.get(key);
    if (!entry && svc.categoryId) {
      entry = Array.from(map.values()).find((c) => c.id === svc.categoryId);
    }
    if (!entry) {
      entry = {
        id: svc.categoryId || `adhoc-${key}`,
        name: svc.category,
        icon: svc.categoryIcon,
        sortOrder: 999,
        isConfiguredRecord: false,
        services: [],
        activeCount: 0,
        pausedCount: 0,
        minPrice: null,
        maxPrice: null,
        menuSharePct: 0,
      };
      map.set(key, entry);
    }

    entry.services.push(svc);
    if (svc.status === 'ACTIVE') entry.activeCount += 1;
    else entry.pausedCount += 1;

    const p = Number(svc.price || 0);
    entry.minPrice = entry.minPrice === null ? p : Math.min(entry.minPrice, p);
    entry.maxPrice = entry.maxPrice === null ? p : Math.max(entry.maxPrice, p);
  }

  const totalServices = services.length;
  return Array.from(map.values())
    .map((entry) => ({
      ...entry,
      menuSharePct:
        totalServices > 0
          ? Math.round((entry.services.length / totalServices) * 100)
          : 0,
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder || b.services.length - a.services.length);
}
