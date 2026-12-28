import { useEffect, useMemo, useState } from 'react';
import { Scissors } from 'lucide-react';
import type {
  ServiceCategoryRecord,
  ServiceRecord,
} from '@/features/services/types';
import { Button } from '@/components/ui/Button';
import { StylistServicePicker } from '@/features/stylists/components/StylistServicePicker';

interface StylistServicesTabProps {
  stylistName: string;
  assignedServiceIds: string[];
  services: ServiceRecord[];
  categories: ServiceCategoryRecord[];
  saving?: boolean;
  onSave: (serviceIds: string[]) => Promise<unknown>;
}

/**
 * Assignable skills tab matching the compact searchable/filterable picker used during stylist creation.
 */
export function StylistServicesTab({
  stylistName,
  assignedServiceIds,
  services,
  categories,
  saving = false,
  onSave,
}: StylistServicesTabProps) {
  const categoryIconMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      if (c.icon) map.set(c.name.trim().toLowerCase(), c.icon);
    }
    return map;
  }, [categories]);

  const activeServices = useMemo(
    () =>
      services
        .filter((s) => s.status === 'ACTIVE')
        .map((s) => {
          if (s.categoryIcon) return s;
          const fallbackIcon = categoryIconMap.get(
            s.category.trim().toLowerCase(),
          );
          return fallbackIcon ? { ...s, categoryIcon: fallbackIcon } : s;
        }),
    [services, categoryIconMap],
  );

  const [selectedIds, setSelectedIds] = useState<string[]>(assignedServiceIds);

  useEffect(() => {
    setSelectedIds(assignedServiceIds);
  }, [assignedServiceIds]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const originalSet = useMemo(
    () => new Set(assignedServiceIds),
    [assignedServiceIds],
  );

  const dirty =
    selectedSet.size !== originalSet.size ||
    selectedIds.some((id) => !originalSet.has(id));

  return (
    <div className="overflow-hidden rounded-2xl border border-emerald-500/25 bg-surface shadow-[0_6px_22px_-8px_rgba(16,185,129,0.16)]">
      {/* Compact Header with Live Count & Save Action */}
      <div className="flex items-center justify-between gap-2 border-b border-hairline/70 bg-gradient-to-r from-emerald-500/[0.08] via-teal-500/[0.04] to-transparent px-3.5 py-2.5 sm:px-5 sm:py-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
            <Scissors size={14} />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-xs font-extrabold text-ink sm:text-sm">
              Assigned Skills ({selectedIds.length}/{activeServices.length})
            </h2>
            <p className="hidden text-[11px] font-medium text-ink-muted sm:block">
              Enabled services appear under {stylistName} on WhatsApp booking
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {dirty ? (
            <button
              type="button"
              onClick={() => setSelectedIds(assignedServiceIds)}
              className="text-[11px] font-bold text-ink-muted hover:text-ink"
            >
              Reset
            </button>
          ) : null}
          <Button
            size="sm"
            loading={saving}
            disabled={!dirty}
            onClick={() => void onSave(selectedIds)}
            className="h-8 shrink-0"
          >
            Save Changes
          </Button>
        </div>
      </div>

      {/* Shared Search + Category Dropdown + Gender Tabs + Compact Chips */}
      <div className="p-3 sm:p-4">
        <StylistServicePicker
          services={activeServices}
          selectedIds={selectedIds}
          onChange={setSelectedIds}
        />
      </div>
    </div>
  );
}
