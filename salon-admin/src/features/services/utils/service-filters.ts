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

interface ClientDescriptionRule {
  keywords: string[];
  describe: (gender: ServiceTargetGender, lowerName: string) => string;
}

const CLIENT_MARKET_RULES: ClientDescriptionRule[] = [
  {
    keywords: ['haircut & beard', 'haircut and beard', 'cut & shave', 'cut and shave', 'grooming combo', 'hair + beard'],
    describe: () => 'Precision haircut, hair wash, crisp beard shaping, and clean styling set.',
  },
  {
    keywords: ['haircut', 'hair cut', 'layers', 'step cut', 'bob cut', 'fade', 'undercut', 'trim'],
    describe: (gender, lowerName) => {
      if (lowerName.includes('beard') || lowerName.includes('mustache')) {
        return 'Neat beard trimming and razor line-up finished with soothing skin lotion.';
      }
      if (gender === 'FEMALE') {
        return 'Hair wash, precision haircut tailored to your style, and blow-dry set finish.';
      }
      if (gender === 'MALE') {
        return 'Precision haircut, refreshing hair wash, and clean hair setting.';
      }
      if (gender === 'KIDS') {
        return 'Gentle, comfortable kids haircut with neat comb and hair setting.';
      }
      return 'Consultation, hair wash, precision haircut, and clean blow-dry set finish.';
    },
  },
  {
    keywords: ['hair wash', 'wash & blow', 'blow dry', 'blowdry', 'ironing', 'straightening', 'curls', 'tongs', 'hair styling', 'hair set'],
    describe: (_, lowerName) => {
      if (lowerName.includes('wash') && !lowerName.includes('blow') && !lowerName.includes('dry')) {
        return 'Deep cleansing shampoo wash, nourishing conditioner rinse, and gentle towel dry.';
      }
      if (lowerName.includes('iron') || lowerName.includes('curl') || lowerName.includes('tong')) {
        return 'Heat-protectant prep with sleek straightening or curls and lasting hair set.';
      }
      return 'Cleansing hair wash, conditioning rinse, and smooth blow-dry hair set.';
    },
  },
  {
    keywords: ['beard spa', 'beard', 'shave', 'mustache'],
    describe: (_, lowerName) => {
      if (lowerName.includes('shave')) {
        return 'Hot towel soften, smooth clean shave, and calming aftershave balm.';
      }
      if (lowerName.includes('spa') || lowerName.includes('color')) {
        return 'Beard cleanse, nourishing conditioning treatment, sharp trim, and balm finish.';
      }
      return 'Warm towel prep, sharp beard shaping, razor line-up, and soothing beard balm.';
    },
  },
  {
    keywords: ['root touch', 'touch up', 'touch-up', 'grey coverage'],
    describe: () => 'Seamless grey coverage along roots and parting with conditioning wash and set.',
  },
  {
    keywords: ['balayage', 'ombre', 'highlights', 'streaks', 'global color', 'hair color', 'hair colour', 'fashion color', 'color'],
    describe: (_, lowerName) => {
      if (lowerName.includes('highlight') || lowerName.includes('balayage') || lowerName.includes('streak') || lowerName.includes('ombre')) {
        return 'Custom dimensional hair coloring with protective care, conditioning wash, and blow-dry.';
      }
      return 'Rich ammonia-safe hair coloring, nourishing wash rinse, and smooth blow-dry finish.';
    },
  },
  {
    keywords: ['keratin', 'botox', 'smoothening', 'rebonding', 'cysteine', 'nanoplastia'],
    describe: () => 'Frizz-control smoothing treatment, heat lock sealing, wash, and silky straight finish.',
  },
  {
    keywords: ['hair spa', 'protein spa', 'dandruff', 'hair fall', 'hairfall', 'scalp treatment'],
    describe: (_, lowerName) => {
      if (lowerName.includes('dandruff') || lowerName.includes('scalp')) {
        return 'Clarifying scalp cleanse, soothing massage, steam therapy, and gentle wash finish.';
      }
      return 'Nourishing cream massage, gentle steam therapy, hair wash, and smooth blow-dry.';
    },
  },
  {
    keywords: ['head massage', 'oil massage', 'champi'],
    describe: () => 'Relaxing warm oil scalp, neck, and shoulder massage for stress relief.',
  },
  {
    keywords: ['clean up', 'cleanup', 'de-tan', 'detan', 'tan removal'],
    describe: (_, lowerName) => {
      if (lowerName.includes('tan')) {
        return 'Gentle skin cleanse, de-tan brightening pack, light massage, and soothing moisturizer.';
      }
      return 'Pore cleansing, gentle exfoliation, blackhead removal, and calming face mask.';
    },
  },
  {
    keywords: ['facial', 'hydra', 'o3+', 'gold', 'diamond', 'fruit', 'brightening', 'skin'],
    describe: () => 'Deep cleansing, gentle scrub, relaxing facial massage, glow pack, and moisturizer.',
  },
  {
    keywords: ['bleach'],
    describe: () => 'Skin-safe cream bleach application with calming pre-care and cooling soothing gel.',
  },
  {
    keywords: ['threading', 'eyebrow', 'upper lip', 'forehead', 'chin'],
    describe: () => 'Clean precision facial threading and shaping finished with soothing cooling gel.',
  },
  {
    keywords: ['rica', 'wax', 'waxing', 'underarm', 'full arms', 'full legs', 'bikini'],
    describe: (_, lowerName) => {
      if (lowerName.includes('rica') || lowerName.includes('peel')) {
        return 'Gentle low-heat Italian wax hair removal with soothing post-wax skin oil.';
      }
      return 'Hygienic wax hair removal finished with cooling aloe soothing lotion.';
    },
  },
  {
    keywords: ['pedicure'],
    describe: (_, lowerName) => {
      if (lowerName.includes('spa') || lowerName.includes('crystal')) {
        return 'Warm soak, heel scrub, cuticle care, mud mask, relaxing foot massage, and polish.';
      }
      return 'Warm foot soak, nail shaping, heel scrub, relaxing massage, and polish finish.';
    },
  },
  {
    keywords: ['manicure'],
    describe: (_, lowerName) => {
      if (lowerName.includes('spa') || lowerName.includes('crystal')) {
        return 'Hand soak, cuticle care, exfoliating scrub, mask, relaxing hand massage, and polish.';
      }
      return 'Nail trim and shaping, cuticle care, hand massage, and clean nail polish.';
    },
  },
  {
    keywords: ['nail extension', 'gel polish', 'nail art', 'acrylic'],
    describe: () => 'Nail prep and shaping with long-lasting chip-free gel finish and cuticle oil.',
  },
  {
    keywords: ['bridal', 'bride', 'party makeup', 'engagement', 'reception', 'hd makeup', 'airbrush', 'makeup', 'groom'],
    describe: (_, lowerName) => {
      if (lowerName.includes('bridal') || lowerName.includes('bride') || lowerName.includes('engagement')) {
        return 'Skin prep, long-wear HD bridal makeup, custom hairstyling, and outfit draping.';
      }
      if (lowerName.includes('groom')) {
        return 'Skin cleanup, sharp beard grooming, natural matte base finish, and hair setting.';
      }
      return 'Skin prep, long-lasting event makeup look, hairstyling, and clean draping finish.';
    },
  },
  {
    keywords: ['saree draping', 'draping'],
    describe: () => 'Neat pleating, pin-setting, and comfortable outfit draping for a crisp hold.',
  },
  {
    keywords: ['massage'],
    describe: () => 'Relaxing tension-relief massage using soothing oils for comfort and recovery.',
  },
];

export function buildDefaultServiceDescription(
  name: string,
  category: string,
  gender: ServiceTargetGender,
): string {
  const cleanName = String(name || '').trim();
  const cleanCat = String(category || '').trim();
  const lowerName = cleanName.toLowerCase();
  const lowerCat = cleanCat.toLowerCase();

  if (lowerName) {
    for (const rule of CLIENT_MARKET_RULES) {
      if (rule.keywords.some((kw) => lowerName.includes(kw))) {
        return rule.describe(gender, lowerName);
      }
    }
  }

  if (lowerCat) {
    for (const rule of CLIENT_MARKET_RULES) {
      if (rule.keywords.some((kw) => lowerCat.includes(kw))) {
        return rule.describe(gender, lowerName || lowerCat);
      }
    }
  }

  const label = cleanName || cleanCat || 'salon';
  return `Professional ${label} session with consultation, clean prep, and neat finishing care.`;
}

export const POPULAR_CATEGORY_PRESETS: Array<{
  name: string;
  icon: string;
  isDefaultStarter?: boolean;
}> = [
  { name: 'Haircut & Styling', icon: '💇', isDefaultStarter: true },
  { name: 'Beard & Shave', icon: '🧔', isDefaultStarter: true },
  { name: 'Hair Spa & Massage', icon: '💆', isDefaultStarter: true },
  { name: 'Hair Color', icon: '🎨', isDefaultStarter: true },
  { name: 'Keratin & Smoothening', icon: '🪄', isDefaultStarter: true },
  { name: 'Facial & Cleanup', icon: '🧴', isDefaultStarter: true },
  { name: 'Bleach & De-Tan', icon: '🫧', isDefaultStarter: true },
  { name: 'Threading & Lashes', icon: '👁️', isDefaultStarter: true },
  { name: 'Waxing & Hair Removal', icon: '✨', isDefaultStarter: true },
  { name: 'Manicure & Pedicure', icon: '💅', isDefaultStarter: true },
  { name: 'Nail Art & Extensions', icon: '💎', isDefaultStarter: true },
  { name: 'Bridal & Party Makeup', icon: '💄', isDefaultStarter: true },
  { name: 'Body Spa & Polishing', icon: '🧖', isDefaultStarter: true },
  { name: 'Packages & Combos', icon: '👑', isDefaultStarter: true },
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

const SERVICE_TO_CATEGORY_MATCHERS: Array<{
  serviceRegex: RegExp;
  categoryRegex: RegExp;
}> = [
  { serviceRegex: /\b(combo|package|pre-?bridal|groom\s*package)\b/i, categoryRegex: /package|combo/i },
  { serviceRegex: /\b(nail\s*art|nail\s*extension|acrylic|gel\s*nail|french\s*tip|refill)\b/i, categoryRegex: /nail\s*art|extension/i },
  { serviceRegex: /\b(manicure|pedicure|heel|nail\s*polish)\b/i, categoryRegex: /manicure|pedicure/i },
  { serviceRegex: /\b(thread|threading|eyebrow|upper\s*lip|forehead|lash)\b/i, categoryRegex: /thread|lash/i },
  { serviceRegex: /\b(wax|waxing|rica|bikini|underarm)\b/i, categoryRegex: /wax|hair\s*removal/i },
  { serviceRegex: /\b(bleach|de-?tan|detan|tan\s*removal)\b/i, categoryRegex: /bleach|de-?tan|detan/i },
  { serviceRegex: /\b(body\s*spa|body\s*polish|ubtan|body\s*scrub)\b/i, categoryRegex: /body\s*spa|polish/i },
  { serviceRegex: /\b(keratin|botox|smoothen|rebond|cysteine|nanoplastia|perm)\b/i, categoryRegex: /keratin|smooth|treatment/i },
  { serviceRegex: /\b(hair\s*spa|dandruff|scalp|oil\s*massage|champi|head\s*massage)\b/i, categoryRegex: /hair\s*spa|massage|treatment/i },
  { serviceRegex: /\b(beard|shave|mustache|goatee)\b/i, categoryRegex: /beard|shave|groom/i },
  { serviceRegex: /\b(root|color|colour|highlight|balayage|ombre|streaks|tint)\b/i, categoryRegex: /color|colour|tint/i },
  { serviceRegex: /\b(facial|clean\s*up|cleanup|hydra|o3\+|skin|peel)\b/i, categoryRegex: /facial|cleanup|skin|face/i },
  { serviceRegex: /\b(bridal|bride|makeup|draping|saree)\b/i, categoryRegex: /bridal|makeup/i },
  { serviceRegex: /\b(haircut|hair\s*cut|blow\s*dry|blowdry|hair\s*wash|ironing|curls|fade|trim|layers)\b/i, categoryRegex: /haircut|styling|hair/i },
];

/**
 * Matches a typed service name to the closest existing salon category so users
 * don't have to hunt through a dropdown when creating common services.
 */
export function suggestCategoryForServiceName(
  serviceName: string,
  categories: ServiceCategoryRecord[],
): ServiceCategoryRecord | null {
  const clean = serviceName.trim();
  if (clean.length < 3 || categories.length === 0) return null;

  for (const matcher of SERVICE_TO_CATEGORY_MATCHERS) {
    if (matcher.serviceRegex.test(clean)) {
      const hit = categories.find((c) => matcher.categoryRegex.test(c.name));
      if (hit) return hit;
    }
  }
  return null;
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
