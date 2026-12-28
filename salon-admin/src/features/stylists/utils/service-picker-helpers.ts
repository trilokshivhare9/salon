import type {
  ServiceRecord,
  ServiceTargetGender,
} from '@/features/services/types';
import { formatCategoryDisplayName } from '@/features/services/utils/service-filters';

export type StylistServiceGenderFilter = 'ALL' | ServiceTargetGender;

export interface StylistServiceCategoryOption {
  key: string;
  name: string;
  icon: string;
  count: number;
}

/**
 * Extracts unique ordered categories from active services with counts for dropdown filtering.
 */
export function buildStylistCategoryOptions(
  services: ServiceRecord[],
): StylistServiceCategoryOption[] {
  const map = new Map<string, StylistServiceCategoryOption>();
  for (const svc of services) {
    const rawName = svc.category.trim() || 'General';
    const key = rawName.toLowerCase();
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(key, {
        key,
        name: formatCategoryDisplayName(rawName),
        icon: svc.categoryIcon,
        count: 1,
      });
    }
  }
  return Array.from(map.values());
}

/**
 * Filters active services by category, audience tab, and search query.
 */
export function filterStylistPickerServices(
  services: ServiceRecord[],
  categoryFilter: string,
  genderFilter: StylistServiceGenderFilter,
  searchQuery: string,
): ServiceRecord[] {
  const catKey = categoryFilter.trim().toLowerCase();
  const q = searchQuery.trim().toLowerCase();

  return services.filter((svc) => {
    if (catKey && catKey !== 'all') {
      const svcCat = (svc.category.trim() || 'General').toLowerCase();
      if (svcCat !== catKey) return false;
    }
    if (genderFilter !== 'ALL' && svc.targetGender !== genderFilter) {
      return false;
    }
    if (!q) return true;
    return (
      svc.name.toLowerCase().includes(q) ||
      svc.category.toLowerCase().includes(q)
    );
  });
}

/**
 * Adds all target IDs that are not yet selected while keeping existing selections intact.
 */
export function addServiceIdsBatch(
  currentSelectedIds: string[],
  targetIds: string[],
): string[] {
  if (targetIds.length === 0) return currentSelectedIds;
  const currentSet = new Set(currentSelectedIds);
  const next = [...currentSelectedIds];
  for (const id of targetIds) {
    if (!currentSet.has(id)) {
      currentSet.add(id);
      next.push(id);
    }
  }
  return next;
}

/**
 * Removes only the specified target IDs while preserving all selections outside that subset.
 */
export function removeServiceIdsBatch(
  currentSelectedIds: string[],
  targetIds: string[],
): string[] {
  if (targetIds.length === 0 || currentSelectedIds.length === 0) {
    return currentSelectedIds;
  }
  const removeSet = new Set(targetIds);
  return currentSelectedIds.filter((id) => !removeSet.has(id));
}
