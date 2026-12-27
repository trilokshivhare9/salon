import {
  AlertCircle,
  ArrowUpRight,
  FolderKanban,
  IndianRupee,
  Scissors,
  TrendingUp,
} from 'lucide-react';
import type {
  ServiceRecord,
  ServicesKpiSummary,
  ServiceStatusFilter,
} from '@/features/services/types';

export interface ServicesMenuSummaryMeta {
  totalBookings: number;
  totalRevenue: number;
  avgPrice: number;
  topService: {
    record: ServiceRecord;
    bookings: number;
  } | null;
}

interface ServicesKpiStripProps {
  kpis: ServicesKpiSummary;
  menuSummary: ServicesMenuSummaryMeta;
  statusFilter: ServiceStatusFilter;
  onStatusFilterChange: (next: ServiceStatusFilter) => void;
  onOpenCategories: () => void;
  onOpenTopService?: (service: ServiceRecord) => void;
}

export function ServicesKpiStrip({
  kpis,
  menuSummary,
  statusFilter,
  onStatusFilterChange,
  onOpenCategories,
  onOpenTopService,
}: ServicesKpiStripProps) {
  const hasUnassigned = kpis.unassignedCount > 0;
  const hasPausedOnly = !hasUnassigned && kpis.paused > 0;
  const attentionFilter: ServiceStatusFilter = hasUnassigned
    ? 'UNASSIGNED'
    : hasPausedOnly
      ? 'PAUSED'
      : 'ALL';
  const attentionActive =
    (hasUnassigned && statusFilter === 'UNASSIGNED') ||
    (hasPausedOnly && statusFilter === 'PAUSED');

  const topService = menuSummary.topService;
  const hasRevenue = menuSummary.totalRevenue > 0;

  return (
    <>
      {/* Mobile Balanced 2-Column Compact Bar (uniform h-[34px] height matching controls above & below) */}
      <div className="space-y-1.5 sm:hidden">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() =>
              onStatusFilterChange(statusFilter === 'ACTIVE' ? 'ALL' : 'ACTIVE')
            }
            className={`flex h-[34px] min-w-0 items-center justify-between gap-1.5 rounded-xl border px-2.5 text-left shadow-2xs transition ${
              statusFilter === 'ACTIVE'
                ? 'border-emerald-500 bg-emerald-500/14 text-emerald-900 dark:text-emerald-200'
                : 'border-emerald-500/25 bg-surface text-ink hover:border-emerald-500/50'
            }`}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <Scissors size={11} />
              </span>
              <span className="truncate text-[11.5px] font-extrabold tabular-nums">
                {kpis.active}/{kpis.total}{' '}
                <span className="font-semibold text-ink-secondary">Live</span>
              </span>
            </span>
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
          </button>

          <button
            type="button"
            onClick={onOpenCategories}
            aria-label="Manage service categories"
            className="flex h-[34px] min-w-0 items-center justify-between gap-1.5 rounded-xl border border-indigo-500/30 bg-gradient-to-r from-indigo-500/[0.07] via-surface to-surface px-2.5 text-left shadow-2xs transition hover:border-indigo-500/60"
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                <FolderKanban size={11} />
              </span>
              <span className="truncate text-[11.5px] font-extrabold text-indigo-700 dark:text-indigo-300">
                <span className="tabular-nums">{kpis.categoriesCount}</span>{' '}
                Categories
              </span>
            </span>
            <ArrowUpRight
              size={12}
              className="shrink-0 text-indigo-500 dark:text-indigo-400"
            />
          </button>
        </div>

        {/* Action Alert Pill — ONLY appears when services actually need stylist assignment or are paused */}
        {hasUnassigned || hasPausedOnly ? (
          <button
            type="button"
            onClick={() =>
              onStatusFilterChange(attentionActive ? 'ALL' : attentionFilter)
            }
            className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-left text-[11.5px] font-bold transition ${
              attentionActive
                ? 'border-amber-500 bg-amber-500/20 text-amber-950 dark:text-amber-100'
                : 'border-amber-500/45 bg-amber-500/10 text-amber-900 dark:text-amber-200'
            }`}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <AlertCircle size={13} className="shrink-0 text-amber-600" />
              <span className="truncate">
                {hasUnassigned
                  ? `${kpis.unassignedCount} ${kpis.unassignedCount === 1 ? 'service needs' : 'services need'} a stylist assigned`
                  : `${kpis.paused} ${kpis.paused === 1 ? 'service is' : 'services are'} currently paused`}
              </span>
            </span>
            <span className="shrink-0 text-[11px] font-extrabold underline">
              {attentionActive ? 'Show all' : 'Review'}
            </span>
          </button>
        ) : null}
      </div>

      {/* Tablet / Desktop Clean 4-Card KPI Grid */}
      <div className="hidden min-w-0 gap-3 sm:grid sm:grid-cols-2 lg:grid-cols-4">
        {/* 1. Live Services */}
        <button
          type="button"
          onClick={() =>
            onStatusFilterChange(statusFilter === 'ACTIVE' ? 'ALL' : 'ACTIVE')
          }
          className={`min-w-0 rounded-2xl border p-3.5 text-left shadow-sm transition ${
            statusFilter === 'ACTIVE'
              ? 'border-emerald-500 bg-gradient-to-br from-emerald-500/18 via-surface to-surface ring-1 ring-emerald-500/20'
              : 'border-emerald-500/25 bg-gradient-to-br from-emerald-500/10 via-surface to-surface hover:border-emerald-500/50'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
            <span className="truncate">Live Services</span>
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <Scissors size={13} />
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-1 tabular-nums">
            <span className="text-2xl font-extrabold leading-tight text-ink">
              {kpis.active}
            </span>
            <span className="text-xs font-bold text-ink-muted">
              / {kpis.total}
            </span>
          </div>
          <div className="mt-0.5 truncate text-[11px] font-medium text-ink-muted">
            {kpis.total === 0
              ? 'Add your first service'
              : kpis.active === kpis.total
                ? 'All live on WhatsApp'
                : `${kpis.paused} paused right now`}
          </div>
        </button>

        {/* 2. Most Booked */}
        <button
          type="button"
          onClick={() => {
            if (topService && onOpenTopService) {
              onOpenTopService(topService.record);
            } else {
              onStatusFilterChange('ALL');
            }
          }}
          className="min-w-0 rounded-2xl border border-rose-500/25 bg-gradient-to-br from-rose-500/10 via-surface to-surface p-3.5 text-left shadow-sm transition hover:border-rose-500/50"
        >
          <div className="flex items-center justify-between gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
            <span className="truncate">
              {topService ? 'Most Booked' : 'Avg Service Price'}
            </span>
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-400">
              <TrendingUp size={13} />
            </span>
          </div>
          {topService ? (
            <>
              <div className="mt-1 truncate text-xl font-extrabold leading-tight text-rose-700 dark:text-rose-300">
                {topService.record.name}
              </div>
              <div className="mt-0.5 truncate text-[11px] font-semibold text-ink-muted">
                {menuSummary.totalBookings}{' '}
                {menuSummary.totalBookings === 1 ? 'booking' : 'bookings'} total →
              </div>
            </>
          ) : (
            <>
              <div className="mt-1 text-2xl font-extrabold tabular-nums leading-tight text-ink">
                ₹{menuSummary.avgPrice.toLocaleString('en-IN')}
              </div>
              <div className="mt-0.5 truncate text-[11px] font-medium text-ink-muted">
                {menuSummary.avgPrice > 0
                  ? 'Average menu price'
                  : 'No bookings yet'}
              </div>
            </>
          )}
        </button>

        {/* 3. Need Attention (when issues exist) OR Menu Revenue / Avg Price */}
        {hasUnassigned || hasPausedOnly ? (
          <button
            type="button"
            onClick={() =>
              onStatusFilterChange(attentionActive ? 'ALL' : attentionFilter)
            }
            className={`min-w-0 rounded-2xl border p-3.5 text-left shadow-sm transition ${
              attentionActive
                ? 'border-amber-500 bg-gradient-to-br from-amber-500/20 via-surface to-surface ring-1 ring-amber-500/20'
                : 'border-amber-500/45 bg-gradient-to-br from-amber-500/12 via-surface to-surface hover:border-amber-500'
            }`}
          >
            <div className="flex items-center justify-between gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
              <span className="truncate">
                {hasUnassigned ? 'Need Stylist' : 'Paused Services'}
              </span>
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400">
                <AlertCircle size={13} />
              </span>
            </div>
            <div className="mt-1 text-2xl font-extrabold tabular-nums leading-tight text-amber-600 dark:text-amber-400">
              {hasUnassigned ? kpis.unassignedCount : kpis.paused}
            </div>
            <div className="mt-0.5 truncate text-[11px] font-medium text-ink-muted">
              {hasUnassigned
                ? 'Assign stylists to enable'
                : 'Hidden from WhatsApp'}
            </div>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              if (topService && onOpenTopService) {
                onOpenTopService(topService.record);
              }
            }}
            className="min-w-0 rounded-2xl border border-sky-500/25 bg-gradient-to-br from-sky-500/10 via-surface to-surface p-3.5 text-left shadow-sm transition hover:border-sky-500/50"
          >
            <div className="flex items-center justify-between gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
              <span className="truncate">
                {hasRevenue ? 'Menu Revenue' : 'Average Price'}
              </span>
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400">
                <IndianRupee size={13} />
              </span>
            </div>
            <div className="mt-1 text-2xl font-extrabold tabular-nums leading-tight text-sky-600 dark:text-sky-400">
              ₹
              {(hasRevenue
                ? menuSummary.totalRevenue
                : menuSummary.avgPrice
              ).toLocaleString('en-IN')}
            </div>
            <div className="mt-0.5 truncate text-[11px] font-medium text-ink-muted">
              {hasRevenue
                ? 'Earned from completed visits'
                : 'Across your menu services'}
            </div>
          </button>
        )}

        {/* 4. Categories Shortcut */}
        <button
          type="button"
          onClick={onOpenCategories}
          aria-label="Manage service categories"
          className="min-w-0 rounded-2xl border border-indigo-500/30 bg-gradient-to-br from-indigo-500/10 via-surface to-surface p-3.5 text-left shadow-sm transition hover:border-indigo-500/55"
        >
          <div className="flex items-center justify-between gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
            <span className="truncate">Categories</span>
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
              <FolderKanban size={13} />
            </span>
          </div>
          <div className="mt-1 text-2xl font-extrabold tabular-nums leading-tight text-indigo-600 dark:text-indigo-400">
            {kpis.categoriesCount}
          </div>
          <div className="mt-0.5 flex items-center gap-1 truncate text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
            <span className="truncate">Manage categories</span>
            <ArrowUpRight size={11} className="shrink-0" />
          </div>
        </button>
      </div>
    </>
  );
}
