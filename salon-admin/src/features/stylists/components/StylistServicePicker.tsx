import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Scissors, Search, X } from 'lucide-react';
import type { ServiceRecord } from '@/features/services/types';
import { resolveServiceVisual } from '@/features/services/utils/service-visuals';
import {
  addServiceIdsBatch,
  buildStylistCategoryOptions,
  filterStylistPickerServices,
  removeServiceIdsBatch,
  type StylistServiceGenderFilter,
} from '@/features/stylists/utils/service-picker-helpers';

const GENDER_FILTER_TABS: Array<{
  value: StylistServiceGenderFilter;
  label: string;
}> = [
  { value: 'ALL', label: 'All' },
  { value: 'MALE', label: 'Men' },
  { value: 'FEMALE', label: 'Women' },
  { value: 'KIDS', label: 'Kids' },
  { value: 'UNISEX', label: 'Unisex' },
];

interface StylistServicePickerProps {
  /** Active salon menu services available for assignment */
  services: ServiceRecord[];
  /** Currently selected service IDs */
  selectedIds: string[];
  /** Callback invoked with the next array or state updater */
  onChange: (next: string[] | ((prev: string[]) => string[])) => void;
  /** Optional helper note shown above or when empty */
  emptyMessage?: string;
}

/**
 * Compact, filterable chip picker shared between stylist creation and the Skills tab.
 */
export function StylistServicePicker({
  services,
  selectedIds,
  onChange,
  emptyMessage = 'No active salon services match these filters.',
}: StylistServicePickerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const [genderFilter, setGenderFilter] =
    useState<StylistServiceGenderFilter>('ALL');

  const categoryDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!categoryMenuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        categoryDropdownRef.current &&
        !categoryDropdownRef.current.contains(event.target as Node)
      ) {
        setCategoryMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [categoryMenuOpen]);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const categoryOptions = useMemo(
    () => buildStylistCategoryOptions(services),
    [services],
  );

  const selectedCategoryOption = useMemo(
    () =>
      categoryFilter === 'ALL'
        ? null
        : categoryOptions.find((c) => c.key === categoryFilter.toLowerCase()) ??
          null,
    [categoryOptions, categoryFilter],
  );

  const selectedCategoryVisual = selectedCategoryOption
    ? resolveServiceVisual(
        selectedCategoryOption.name,
        '',
        selectedCategoryOption.icon,
      )
    : null;

  const filteredServices = useMemo(
    () =>
      filterStylistPickerServices(
        services,
        categoryFilter,
        genderFilter,
        searchQuery,
      ),
    [services, categoryFilter, genderFilter, searchQuery],
  );

  const filteredIds = useMemo(
    () => filteredServices.map((s) => s.id),
    [filteredServices],
  );

  const selectedInFilteredCount = useMemo(
    () => filteredIds.filter((id) => selectedIdSet.has(id)).length,
    [filteredIds, selectedIdSet],
  );

  const hasFilters =
    categoryFilter !== 'ALL' ||
    genderFilter !== 'ALL' ||
    Boolean(searchQuery.trim());

  const activeScopeLabel = (() => {
    const genderLabel =
      GENDER_FILTER_TABS.find((t) => t.value === genderFilter)?.label ?? '';
    if (genderFilter !== 'ALL' && selectedCategoryOption) {
      return `${genderLabel} ${selectedCategoryOption.name}`;
    }
    if (genderFilter !== 'ALL') {
      return genderLabel || 'filtered';
    }
    if (selectedCategoryOption) {
      return selectedCategoryOption.name;
    }
    return 'shown';
  })();

  const toggleService = (id: string) => {
    onChange((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  return (
    <div className="space-y-2.5">
      {/* Search + Category Dropdown + Gender Tabs */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5">
          <div className="relative min-w-0 flex-1">
            <Search
              size={13}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search services..."
              className="h-[34px] w-full rounded-xl border border-hairline bg-canvas pl-8 pr-7 text-xs font-medium text-ink outline-none focus:border-brand"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear service search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
              >
                <X size={13} />
              </button>
            ) : null}
          </div>

          <div ref={categoryDropdownRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setCategoryMenuOpen((v) => !v)}
              aria-haspopup="listbox"
              aria-expanded={categoryMenuOpen}
              className={`inline-flex h-[34px] max-w-[155px] items-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold transition sm:max-w-[195px] ${
                categoryFilter !== 'ALL'
                  ? 'border-mintborder bg-tint text-brand-text shadow-2xs'
                  : 'border-hairline bg-canvas text-ink hover:border-mintborder'
              }`}
            >
              <span className="shrink-0 text-sm leading-none">
                {selectedCategoryVisual?.customEmoji || '📂'}
              </span>
              <span className="truncate">
                {selectedCategoryOption
                  ? selectedCategoryOption.name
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
                aria-label="Filter services by category"
                className="no-scrollbar absolute right-0 top-full z-40 mt-1.5 max-h-80 w-64 touch-pan-y overflow-y-auto overscroll-contain rounded-2xl border border-hairline bg-surface p-1.5 shadow-xl"
              >
                <button
                  type="button"
                  role="option"
                  aria-selected={categoryFilter === 'ALL'}
                  onClick={() => {
                    setCategoryFilter('ALL');
                    setCategoryMenuOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition ${
                    categoryFilter === 'ALL'
                      ? 'bg-tint font-extrabold text-brand-text'
                      : 'font-semibold text-ink hover:bg-canvas'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-500/12 text-xs">
                      ✨
                    </span>
                    <span>All Categories</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="text-[11px] font-bold tabular-nums text-ink-muted">
                      {services.length}
                    </span>
                    {categoryFilter === 'ALL' ? (
                      <Check size={13} className="text-brand" />
                    ) : null}
                  </span>
                </button>

                {categoryOptions.map((cat) => {
                  const active = categoryFilter.toLowerCase() === cat.key;
                  const visual = resolveServiceVisual(
                    cat.name,
                    '',
                    cat.icon,
                  );
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        setCategoryFilter(cat.name);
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
                          <span className="text-xs leading-none">
                            {visual.customEmoji || '💇'}
                          </span>
                        </span>
                        <span className="truncate">{cat.name}</span>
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

        <div
          role="tablist"
          aria-label="Filter stylist services by gender"
          className="grid h-[34px] grid-cols-5 items-center gap-0.5 rounded-xl border border-hairline bg-canvas p-0.5"
        >
          {GENDER_FILTER_TABS.map((tab) => {
            const active = genderFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setGenderFilter(tab.value)}
                className={`flex h-full items-center justify-center rounded-[10px] text-[11px] font-bold transition ${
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

      {/* Scoped Selection Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-[11px]">
        <span className="font-bold tabular-nums text-ink-secondary">
          {hasFilters
            ? `${selectedInFilteredCount}/${filteredIds.length} shown · ${selectedIds.length} total`
            : `${selectedIds.length}/${services.length} enabled`}
        </span>

        <div className="flex items-center gap-2.5">
          {selectedInFilteredCount < filteredIds.length ? (
            <button
              type="button"
              onClick={() =>
                onChange((prev) => addServiceIdsBatch(prev, filteredIds))
              }
              className="font-extrabold text-brand-text hover:underline"
            >
              {hasFilters
                ? `Select ${activeScopeLabel} (${filteredIds.length - selectedInFilteredCount})`
                : `Select all (${filteredIds.length})`}
            </button>
          ) : null}

          {selectedInFilteredCount > 0 ? (
            <button
              type="button"
              onClick={() =>
                onChange((prev) => removeServiceIdsBatch(prev, filteredIds))
              }
              className="font-bold text-rose-600 hover:underline dark:text-rose-400"
            >
              {hasFilters
                ? `Unselect ${activeScopeLabel} (${selectedInFilteredCount})`
                : 'Clear all'}
            </button>
          ) : null}
        </div>
      </div>

      {/* Compact Emerald Service Chips */}
      <div className="rounded-2xl border border-hairline bg-canvas p-2.5 sm:p-3">
        {filteredServices.length === 0 ? (
          <div className="py-10 text-center text-xs font-semibold text-ink-muted">
            <Scissors size={20} className="mx-auto mb-1.5 text-ink-muted/70" />
            {emptyMessage}
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5 sm:gap-2">
            {filteredServices.map((svc) => {
              const checked = selectedIdSet.has(svc.id);
              return (
                <button
                  key={svc.id}
                  type="button"
                  onClick={() => toggleService(svc.id)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition sm:px-2.5 sm:py-1.5 sm:text-xs ${
                    checked
                      ? 'border-emerald-500/45 bg-emerald-500/12 text-emerald-800 shadow-2xs dark:text-emerald-200'
                      : 'border-hairline bg-surface text-ink-secondary hover:border-mintborder hover:text-ink'
                  }`}
                >
                  {checked ? (
                    <Check
                      size={11}
                      strokeWidth={2.8}
                      className="shrink-0 text-emerald-600 dark:text-emerald-400"
                    />
                  ) : null}
                  <span className="truncate">{svc.name}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
