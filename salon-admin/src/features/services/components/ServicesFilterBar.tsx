import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import type {
  ServiceCategoryRecord,
  ServiceRecord,
  ServicesFilterState,
  ServiceStatusFilter,
  ServiceTargetGender,
} from '@/features/services/types';
import { formatCategoryDisplayName } from '@/features/services/utils/service-filters';
import { resolveServiceVisual } from '@/features/services/utils/service-visuals';

interface ServicesFilterBarProps {
  services: ServiceRecord[];
  categories: ServiceCategoryRecord[];
  filters: ServicesFilterState;
  onChange: (next: ServicesFilterState) => void;
}

const AUDIENCE_TABS: Array<{
  value: 'ALL' | ServiceTargetGender;
  label: string;
}> = [
  { value: 'ALL', label: 'All' },
  { value: 'MALE', label: 'Men' },
  { value: 'FEMALE', label: 'Women' },
  { value: 'KIDS', label: 'Kids' },
  { value: 'UNISEX', label: 'Unisex' },
];

const STATUS_LABELS: Record<Exclude<ServiceStatusFilter, 'ALL'>, string> = {
  ACTIVE: 'Live Active',
  PAUSED: 'Paused',
  UNASSIGNED: 'No Stylist',
};

export function ServicesFilterBar({
  services,
  categories,
  filters,
  onChange,
}: ServicesFilterBarProps) {
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const categoryDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!categoryMenuOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        categoryDropdownRef.current &&
        !categoryDropdownRef.current.contains(event.target as Node)
      ) {
        setCategoryMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setCategoryMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [categoryMenuOpen]);

  const categoryList = useMemo(() => {
    const map = new Map<
      string,
      { name: string; rawIcon?: string; count: number }
    >();
    for (const c of categories) {
      map.set(c.name.toLowerCase(), {
        name: c.name,
        rawIcon: c.icon,
        count: 0,
      });
    }
    for (const svc of services) {
      const key = svc.category.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, {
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
  }, [categories, services]);

  const selectedCategoryItem = useMemo(
    () =>
      filters.category === 'ALL'
        ? null
        : categoryList.find(
            (c) => c.name.toLowerCase() === filters.category.toLowerCase(),
          ) ?? {
            name: filters.category,
            rawIcon: undefined,
            count: 0,
          },
    [categoryList, filters.category],
  );

  const selectedCategoryVisual = selectedCategoryItem
    ? resolveServiceVisual(
        selectedCategoryItem.name,
        '',
        selectedCategoryItem.rawIcon,
      )
    : null;

  const hasAnyFilter =
    Boolean(filters.searchQuery.trim()) ||
    filters.category !== 'ALL' ||
    filters.gender !== 'ALL' ||
    filters.statusFilter !== 'ALL';

  return (
    <div className="min-w-0 space-y-1.5 rounded-2xl border border-hairline bg-surface p-2 shadow-sm sm:space-y-2 sm:p-3">
      {/* Responsive Unified Toolbar: 2 clean rows on mobile, single unified row on desktop (lg+) */}
      <div className="flex flex-col gap-1.5 lg:flex-row lg:items-center lg:gap-2.5">
        <div className="flex items-center gap-1.5 lg:contents">
          <div className="relative min-w-0 flex-1 lg:order-1">
            <Search
              size={13}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted lg:left-3"
            />
            <input
              type="search"
              aria-label="Search salon services"
              value={filters.searchQuery}
              onChange={(e) =>
                onChange({ ...filters, searchQuery: e.target.value })
              }
              placeholder="Search services..."
              className="h-[34px] w-full rounded-xl border border-hairline bg-canvas pl-7 pr-7 text-[11.5px] font-medium text-ink outline-none focus:border-brand lg:h-10 lg:pl-8 lg:text-xs"
            />
            {filters.searchQuery ? (
              <button
                type="button"
                onClick={() => onChange({ ...filters, searchQuery: '' })}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink lg:right-2.5"
              >
                <X size={12} />
              </button>
            ) : null}
          </div>

          <div ref={categoryDropdownRef} className="relative shrink-0 lg:order-3">
            <button
              type="button"
              onClick={() => setCategoryMenuOpen((v) => !v)}
              aria-haspopup="listbox"
              aria-expanded={categoryMenuOpen}
              aria-label="Filter by category"
              className={`inline-flex h-[34px] max-w-[148px] items-center gap-1 rounded-xl border px-2.5 text-[11.5px] font-bold transition sm:max-w-[200px] sm:gap-1.5 sm:px-3 lg:h-10 lg:text-xs ${
                filters.category !== 'ALL'
                  ? 'border-mintborder bg-tint text-brand-text shadow-sm'
                  : 'border-hairline bg-canvas text-ink hover:border-mintborder'
              }`}
            >
              {selectedCategoryVisual?.customEmoji ? (
                <span className="shrink-0 text-sm leading-none">
                  {selectedCategoryVisual.customEmoji}
                </span>
              ) : (
                <span className="shrink-0 text-xs leading-none">📂</span>
              )}
              <span className="truncate">
                {selectedCategoryItem
                  ? formatCategoryDisplayName(selectedCategoryItem.name)
                  : 'All Categories'}
              </span>
              <ChevronDown
                size={13}
                className={`shrink-0 text-ink-muted transition-transform ${
                  categoryMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {categoryMenuOpen ? (
              <div
                role="listbox"
                aria-label="Service categories"
                data-no-ptr="true"
                className="no-scrollbar absolute right-0 top-full z-30 mt-1.5 max-h-72 w-64 touch-pan-y overflow-y-auto overscroll-contain rounded-2xl border border-hairline bg-surface p-1.5 shadow-xl"
              >
                <button
                  type="button"
                  role="option"
                  aria-selected={filters.category === 'ALL'}
                  onClick={() => {
                    onChange({ ...filters, category: 'ALL' });
                    setCategoryMenuOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition ${
                    filters.category === 'ALL'
                      ? 'bg-tint font-extrabold text-brand-text'
                      : 'font-semibold text-ink hover:bg-canvas'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-xs">
                      ✨
                    </span>
                    <span className="truncate">All Categories</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <span className="text-[11px] font-bold tabular-nums text-ink-muted">
                      {services.length}
                    </span>
                    {filters.category === 'ALL' ? (
                      <Check size={13} className="text-brand" />
                    ) : null}
                  </span>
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
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        onChange({ ...filters, category: cat.name });
                        setCategoryMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition ${
                        active
                          ? 'bg-tint font-extrabold text-brand-text'
                          : 'font-semibold text-ink hover:bg-canvas'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${visual.pillClass}`}
                        >
                          {visual.customEmoji ? (
                            <span className="text-xs leading-none">
                              {visual.customEmoji}
                            </span>
                          ) : (
                            <Icon size={12} strokeWidth={2.3} />
                          )}
                        </span>
                        <span className="truncate">
                          {formatCategoryDisplayName(cat.name)}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        <span className="text-[11px] font-bold tabular-nums text-ink-muted">
                          {cat.count}
                        </span>
                        {active ? (
                          <Check size={13} className="text-brand" />
                        ) : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>

        {/* Front-and-Center Gender Tab Bar (All, Men, Women, Kids, Unisex) */}
        <div
          role="tablist"
          aria-label="Filter by target audience"
          className="grid h-[34px] w-full grid-cols-5 items-center gap-0.5 rounded-xl border border-hairline bg-canvas p-0.5 lg:order-2 lg:h-10 lg:w-auto lg:shrink-0 lg:gap-1 lg:p-1"
        >
          {AUDIENCE_TABS.map((tab) => {
            const active = filters.gender === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChange({ ...filters, gender: tab.value })}
                className={`flex h-full items-center justify-center rounded-[10px] px-1.5 text-center text-[11px] font-bold transition lg:rounded-lg lg:px-3 lg:text-[11.5px] ${
                  active
                    ? 'bg-brand text-white shadow-sm'
                    : 'text-ink-secondary hover:bg-surface/70 hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {hasAnyFilter ? (
        <div className="flex items-center justify-between gap-2 border-t border-hairline/70 pt-2 text-[11px]">
          {filters.statusFilter !== 'ALL' ? (
            <button
              type="button"
              onClick={() => onChange({ ...filters, statusFilter: 'ALL' })}
              className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 font-bold text-amber-700 dark:text-amber-300"
            >
              <span>Status: {STATUS_LABELS[filters.statusFilter]}</span>
              <X size={11} />
            </button>
          ) : (
            <span className="text-ink-muted">Active filters applied</span>
          )}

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
            className="font-bold text-brand-text hover:underline"
          >
            Reset filters
          </button>
        </div>
      ) : null}
    </div>
  );
}
