import { useState } from 'react';
import {
  ChevronDown,
  FolderCog,
  Layers,
  LayoutGrid,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type {
  ServiceCategoryRecord,
  ServiceRecord,
  ServicesFilterState,
  ServiceStatusFilter,
  ServiceTargetGender,
} from '@/features/services/types';
import { formatCategoryDisplayName } from '@/features/services/utils/service-filters';
import { resolveServiceVisual } from '@/features/services/utils/service-visuals';

export type ServicesViewMode = 'grid' | 'grouped';

interface ServicesFilterBarProps {
  services: ServiceRecord[];
  categories: ServiceCategoryRecord[];
  filters: ServicesFilterState;
  viewMode: ServicesViewMode;
  onChange: (next: ServicesFilterState) => void;
  onViewModeChange: (next: ServicesViewMode) => void;
  onOpenCategories: () => void;
}

const AUDIENCE_OPTIONS: Array<{
  value: 'ALL' | ServiceTargetGender;
  label: string;
}> = [
  { value: 'ALL', label: 'All Audiences' },
  { value: 'MALE', label: 'Men Only' },
  { value: 'FEMALE', label: 'Women Only' },
  { value: 'UNISEX', label: 'Unisex' },
  { value: 'KIDS', label: 'Kids' },
];

const STATUS_OPTIONS: Array<{ value: ServiceStatusFilter; label: string }> = [
  { value: 'ALL', label: 'All Status' },
  { value: 'ACTIVE', label: 'Live Active' },
  { value: 'PAUSED', label: 'Inactive Only' },
  { value: 'UNASSIGNED', label: 'No Stylist' },
];

export function ServicesFilterBar({
  services,
  categories,
  filters,
  viewMode,
  onChange,
  onViewModeChange,
  onOpenCategories,
}: ServicesFilterBarProps) {
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const categoryList = (() => {
    const map = new Map<string, { name: string; rawIcon?: string; count: number }>();
    for (const c of categories) {
      map.set(c.name.toLowerCase(), {
        name: c.name,
        rawIcon: c.icon,
        count: 0,
      });
    }
    for (const svc of services) {
      const k = svc.category.toLowerCase();
      const existing = map.get(k);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(k, {
          name: svc.category,
          rawIcon: svc.categoryIcon,
          count: 1,
        });
      }
    }
    return Array.from(map.values()).filter(
      (c) =>
        c.count > 0 ||
        categories.some((x) => x.name.toLowerCase() === c.name.toLowerCase()),
    );
  })();

  const extraFilterCount =
    (filters.gender !== 'ALL' ? 1 : 0) +
    (filters.statusFilter !== 'ALL' ? 1 : 0);

  const hasAnyFilter =
    Boolean(filters.searchQuery.trim()) ||
    filters.category !== 'ALL' ||
    extraFilterCount > 0;

  return (
    <div className="min-w-0 space-y-2 overflow-hidden rounded-2xl border border-hairline bg-surface p-2.5 shadow-sm sm:space-y-2.5 sm:p-3.5">
      {/* Row 1: Search + Mobile Pop-Open Filter + Categories Manager + Desktop Inline Selects */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        <div className="relative min-w-0 flex-1">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
          />
          <input
            type="search"
            aria-label="Search salon services"
            value={filters.searchQuery}
            onChange={(e) =>
              onChange({ ...filters, searchQuery: e.target.value })
            }
            placeholder="Search service or stylist..."
            className="h-9 w-full rounded-xl border border-hairline bg-canvas pl-8 pr-7 text-xs font-medium text-ink outline-none focus:border-brand sm:h-10"
          />
          {filters.searchQuery ? (
            <button
              type="button"
              onClick={() => onChange({ ...filters, searchQuery: '' })}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
            >
              <X size={13} />
            </button>
          ) : null}
        </div>

        {/* Mobile Filter Drawer Toggle (hides Audience & Status until tapped) */}
        <button
          type="button"
          onClick={() => setMobileFiltersOpen((v) => !v)}
          aria-expanded={mobileFiltersOpen}
          aria-label="Toggle audience and status filters"
          className={`inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border px-2.5 text-xs font-bold transition md:hidden ${
            mobileFiltersOpen || extraFilterCount > 0
              ? 'border-mintborder bg-tint text-brand-text'
              : 'border-hairline bg-canvas text-ink-secondary'
          }`}
        >
          <SlidersHorizontal size={13} />
          {extraFilterCount > 0 ? (
            <span className="rounded-full bg-brand px-1.5 text-[10px] text-white">
              {extraFilterCount}
            </span>
          ) : null}
        </button>

        {/* Desktop Inline Selects */}
        <div className="hidden md:flex md:shrink-0 md:items-center md:gap-2">
          <div className="relative">
            <select
              aria-label="Filter by audience"
              value={filters.gender}
              onChange={(e) =>
                onChange({
                  ...filters,
                  gender: e.target.value as 'ALL' | ServiceTargetGender,
                })
              }
              className="h-10 w-[138px] appearance-none rounded-xl border border-hairline bg-canvas pl-3 pr-7 text-xs font-semibold text-ink outline-none focus:border-brand"
            >
              {AUDIENCE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown
              size={14}
              className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted"
            />
          </div>

          <div className="relative">
            <select
              aria-label="Filter by service status"
              value={filters.statusFilter}
              onChange={(e) =>
                onChange({
                  ...filters,
                  statusFilter: e.target.value as ServiceStatusFilter,
                })
              }
              className="h-10 w-[132px] appearance-none rounded-xl border border-hairline bg-canvas pl-3 pr-7 text-xs font-semibold text-ink outline-none focus:border-brand"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown
              size={14}
              className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted"
            />
          </div>
        </div>

        {/* View Mode Switcher: Cards Grid (default) vs Grouped By Category */}
        <div
          role="group"
          aria-label="Service layout mode"
          className="inline-flex h-9 shrink-0 items-center rounded-xl border border-hairline bg-canvas p-0.5 sm:h-10"
        >
          <button
            type="button"
            onClick={() => onViewModeChange('grid')}
            aria-label="All cards grid"
            title="Flat cards grid"
            className={`inline-flex h-full items-center gap-1 rounded-[10px] px-2 text-[11px] font-bold transition ${
              viewMode === 'grid'
                ? 'bg-surface text-brand-text shadow-sm'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <LayoutGrid size={13} />
            <span className="hidden lg:inline">Cards</span>
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange('grouped')}
            aria-label="By category sections"
            title="Group services by category"
            className={`inline-flex h-full items-center gap-1 rounded-[10px] px-2 text-[11px] font-bold transition ${
              viewMode === 'grouped'
                ? 'bg-surface text-brand-text shadow-sm'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Layers size={13} />
            <span className="hidden lg:inline">By Category</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenCategories}
          className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-2.5 text-[11px] font-bold text-indigo-700 transition hover:bg-indigo-500/20 dark:text-indigo-300 sm:h-10 sm:px-3 sm:text-xs"
          title="Add, rename, or customize category icons"
        >
          <FolderCog size={13} />
          <span className="hidden sm:inline">Categories</span>
        </button>
      </div>

      {/* Collapsible Mobile Audience + Status Tray */}
      {mobileFiltersOpen ? (
        <div className="grid grid-cols-2 gap-2 border-t border-hairline/70 pt-2 md:hidden">
          <div className="relative min-w-0">
            <select
              aria-label="Mobile audience filter"
              value={filters.gender}
              onChange={(e) =>
                onChange({
                  ...filters,
                  gender: e.target.value as 'ALL' | ServiceTargetGender,
                })
              }
              className="h-9 w-full appearance-none rounded-xl border border-hairline bg-canvas pl-2.5 pr-7 text-xs font-semibold text-ink outline-none focus:border-brand"
            >
              {AUDIENCE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown
              size={13}
              className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted"
            />
          </div>

          <div className="relative min-w-0">
            <select
              aria-label="Mobile status filter"
              value={filters.statusFilter}
              onChange={(e) =>
                onChange({
                  ...filters,
                  statusFilter: e.target.value as ServiceStatusFilter,
                })
              }
              className="h-9 w-full appearance-none rounded-xl border border-hairline bg-canvas pl-2.5 pr-7 text-xs font-semibold text-ink outline-none focus:border-brand"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown
              size={13}
              className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted"
            />
          </div>
        </div>
      ) : null}

      {/* Row 2: Dedicated Sleek Category Tabs (Color-matched vector icons) */}
      {categoryList.length > 0 ? (
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => onChange({ ...filters, category: 'ALL' })}
              className={`shrink-0 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition ${
                filters.category === 'ALL'
                  ? 'border-mintborder bg-tint text-brand-text shadow-sm'
                  : 'border-hairline bg-canvas text-ink-muted hover:text-ink'
              }`}
            >
              All ({services.length})
            </button>

            {categoryList.map((cat) => {
              const active =
                filters.category.toLowerCase() === cat.name.toLowerCase();
              const visual = resolveServiceVisual(cat.name, '', cat.rawIcon);
              const Icon = visual.icon;

              return (
                <button
                  key={cat.name}
                  type="button"
                  onClick={() => onChange({ ...filters, category: cat.name })}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition ${
                    active
                      ? visual.activeFilterClass
                      : 'border-hairline bg-canvas text-ink-secondary hover:border-mintborder hover:text-ink'
                  }`}
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-md ${
                      active ? 'bg-surface/80' : visual.pillClass
                    }`}
                  >
                    {visual.customEmoji ? (
                      <span className="text-[10px] leading-none">
                        {visual.customEmoji}
                      </span>
                    ) : (
                      <Icon size={10} strokeWidth={2.4} />
                    )}
                  </span>
                  <span>{formatCategoryDisplayName(cat.name)}</span>
                  <span className="tabular-nums opacity-70">{cat.count}</span>
                </button>
              );
            })}
          </div>

          {hasAnyFilter ? (
            <button
              type="button"
              onClick={() =>
                onChange({
                  searchQuery: '',
                  category: 'ALL',
                  gender: 'ALL',
                  statusFilter: 'ALL',
                })
              }
              className="shrink-0 text-[11px] font-bold text-brand-text hover:underline"
            >
              Reset
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
