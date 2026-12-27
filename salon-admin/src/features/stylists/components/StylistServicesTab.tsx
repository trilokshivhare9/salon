import { useEffect, useMemo, useState } from 'react';
import { Check, CheckCheck, Scissors, Search, X } from 'lucide-react';
import type { ServiceCategoryRecord, ServiceRecord } from '@/features/services/types';
import {
  formatCategoryDisplayName,
  formatDurationLabel,
  groupServicesByCategory,
} from '@/features/services/utils/service-filters';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

interface StylistServicesTabProps {
  stylistName: string;
  assignedServiceIds: string[];
  services: ServiceRecord[];
  categories: ServiceCategoryRecord[];
  saving?: boolean;
  onSave: (serviceIds: string[]) => Promise<unknown>;
}

export function StylistServicesTab({
  stylistName,
  assignedServiceIds,
  services,
  categories,
  saving = false,
  onSave,
}: StylistServicesTabProps) {
  const activeServices = useMemo(
    () => services.filter((s) => s.status === 'ACTIVE'),
    [services],
  );

  const [selectedIds, setSelectedIds] = useState<string[]>(assignedServiceIds);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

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

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeServices.filter((s) => {
      if (
        categoryFilter !== 'ALL' &&
        s.category.trim().toLowerCase() !== categoryFilter.toLowerCase()
      ) {
        return false;
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
      );
    });
  }, [activeServices, searchQuery, categoryFilter]);

  const grouped = useMemo(
    () => groupServicesByCategory(filteredServices, categories),
    [filteredServices, categories],
  );

  const categoryTabs = useMemo(() => {
    const set = new Map<string, string>();
    for (const s of activeServices) {
      const k = s.category.trim().toLowerCase();
      if (!set.has(k)) set.set(k, s.category);
    }
    return Array.from(set.values());
  }, [activeServices]);

  const toggleService = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleAllVisible = () => {
    const allVisibleSelected = filteredServices.every((s) =>
      selectedSet.has(s.id),
    );
    if (allVisibleSelected) {
      const removeSet = new Set(filteredServices.map((s) => s.id));
      setSelectedIds((prev) => prev.filter((id) => !removeSet.has(id)));
    } else {
      const merged = new Set(selectedIds);
      for (const s of filteredServices) merged.add(s.id);
      setSelectedIds(Array.from(merged));
    }
  };

  return (
    <div className="space-y-3">
      {/* Compact Top Toolbar */}
      <Card className="p-3 sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-extrabold text-ink">
              Services ({selectedIds.length}/{activeServices.length})
            </h2>
            <p className="hidden text-[11px] text-ink-muted sm:block">
              Only checked services appear under {stylistName} when customers book on WhatsApp
            </p>
          </div>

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

        <div className="mt-2.5 flex items-center gap-1.5 sm:gap-2">
          <div className="relative min-w-0 flex-1">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search services..."
              className="h-9 w-full rounded-xl border border-hairline bg-canvas pl-8 pr-7 text-xs font-medium text-ink outline-none focus:border-brand"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
              >
                <X size={13} />
              </button>
            ) : null}
          </div>

          <button
            type="button"
            onClick={toggleAllVisible}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-xl border border-hairline bg-canvas px-2.5 text-[11px] font-bold text-ink transition hover:border-mintborder hover:bg-tint sm:px-3 sm:text-xs"
          >
            <CheckCheck size={13} className="text-brand" />
            <span>
              {filteredServices.length > 0 &&
              filteredServices.every((s) => selectedSet.has(s.id))
                ? 'Clear All'
                : 'Select All'}
            </span>
          </button>
        </div>

        {categoryTabs.length > 1 ? (
          <div className="no-scrollbar mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setCategoryFilter('ALL')}
              className={`shrink-0 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition ${
                categoryFilter === 'ALL'
                  ? 'border-mintborder bg-tint text-brand-text'
                  : 'border-hairline bg-canvas text-ink-muted hover:text-ink'
              }`}
            >
              All Categories
            </button>
            {categoryTabs.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`shrink-0 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition ${
                  categoryFilter.toLowerCase() === cat.toLowerCase()
                    ? 'border-mintborder bg-tint text-brand-text'
                    : 'border-hairline bg-canvas text-ink-muted hover:text-ink'
                }`}
              >
                {formatCategoryDisplayName(cat)}
              </button>
            ))}
          </div>
        ) : null}
      </Card>

      {grouped.length === 0 ? (
        <Card className="p-8 text-center">
          <Scissors size={22} className="mx-auto text-ink-muted" />
          <p className="mt-2 text-xs font-semibold text-ink-muted">
            No active salon services match this search.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {grouped.map((sec) => (
            <Card key={sec.key} className="p-3 sm:p-4">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink">
                  {formatCategoryDisplayName(sec.name)}
                </h3>
                <span className="text-[11px] font-bold tabular-nums text-ink-muted">
                  {sec.services.filter((s) => selectedSet.has(s.id)).length}/
                  {sec.services.length} selected
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {sec.services.map((svc) => {
                  const checked = selectedSet.has(svc.id);
                  return (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => toggleService(svc.id)}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                        checked
                          ? 'border-emerald-500/45 bg-emerald-500/10 text-ink shadow-xs'
                          : 'border-hairline bg-canvas text-ink-secondary hover:border-mintborder'
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                            checked
                              ? 'border-brand bg-brand text-white'
                              : 'border-hairline bg-surface'
                          }`}
                        >
                          {checked ? <Check size={12} strokeWidth={3} /> : null}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-bold text-ink">
                            {svc.name}
                          </div>
                          <div className="text-[10.5px] font-medium tabular-nums text-ink-muted">
                            {formatDurationLabel(svc.durationMinutes)}
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 text-xs font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">
                        ₹{svc.price.toLocaleString('en-IN')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
