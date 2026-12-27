import { AlertCircle, CheckCircle2, FolderKanban, Scissors } from 'lucide-react';
import type {
  ServicesKpiSummary,
  ServiceStatusFilter,
} from '@/features/services/types';

interface ServicesKpiStripProps {
  kpis: ServicesKpiSummary;
  statusFilter: ServiceStatusFilter;
  onStatusFilterChange: (next: ServiceStatusFilter) => void;
  onOpenCategories: () => void;
}

export function ServicesKpiStrip({
  kpis,
  statusFilter,
  onStatusFilterChange,
  onOpenCategories,
}: ServicesKpiStripProps) {
  return (
    <>
      {/* Mobile Compact 4-Tile Glance Strip (fits 1 single row, saves ~170px!) */}
      <div className="grid grid-cols-4 gap-1.5 sm:hidden">
        <button
          type="button"
          onClick={() => onStatusFilterChange('ALL')}
          className={`min-w-0 rounded-xl border px-2 py-2 text-left transition ${
            statusFilter === 'ALL'
              ? 'border-emerald-500 bg-emerald-500/15'
              : 'border-emerald-500/25 bg-surface'
          }`}
        >
          <div className="truncate text-[9.5px] font-bold uppercase text-ink-muted">
            Menu
          </div>
          <div className="mt-0.5 text-base font-extrabold tabular-nums leading-tight text-ink">
            {kpis.total}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onStatusFilterChange('ACTIVE')}
          className={`min-w-0 rounded-xl border px-2 py-2 text-left transition ${
            statusFilter === 'ACTIVE'
              ? 'border-sky-500 bg-sky-500/15'
              : 'border-sky-500/25 bg-surface'
          }`}
        >
          <div className="truncate text-[9.5px] font-bold uppercase text-ink-muted">
            Active
          </div>
          <div className="mt-0.5 text-base font-extrabold tabular-nums leading-tight text-sky-600 dark:text-sky-400">
            {kpis.active}
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenCategories}
          className="min-w-0 rounded-xl border border-indigo-500/25 bg-surface px-2 py-2 text-left transition hover:border-indigo-500"
        >
          <div className="truncate text-[9.5px] font-bold uppercase text-ink-muted">
            Cats
          </div>
          <div className="mt-0.5 text-base font-extrabold tabular-nums leading-tight text-indigo-600 dark:text-indigo-400">
            {kpis.categoriesCount}
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            onStatusFilterChange(
              kpis.unassignedCount > 0 ? 'UNASSIGNED' : 'PAUSED',
            )
          }
          className={`min-w-0 rounded-xl border px-2 py-2 text-left transition ${
            statusFilter === 'UNASSIGNED' || statusFilter === 'PAUSED'
              ? 'border-amber-500 bg-amber-500/15'
              : kpis.unassignedCount > 0
                ? 'border-amber-500/45 bg-amber-500/10'
                : 'border-hairline bg-surface'
          }`}
        >
          <div className="truncate text-[9.5px] font-bold uppercase text-ink-muted">
            No Staff
          </div>
          <div
            className={`mt-0.5 text-base font-extrabold tabular-nums leading-tight ${
              kpis.unassignedCount > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-ink'
            }`}
          >
            {kpis.unassignedCount}
          </div>
        </button>
      </div>

      {/* Tablet / Desktop Rich Multi-Color KPI Cards */}
      <div className="hidden min-w-0 gap-3 sm:grid sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onStatusFilterChange('ALL')}
          className={`min-w-0 rounded-2xl border p-3.5 text-left shadow-sm transition ${
            statusFilter === 'ALL'
              ? 'border-emerald-500 bg-gradient-to-br from-emerald-500/18 via-surface to-surface ring-1 ring-emerald-500/20'
              : 'border-emerald-500/25 bg-gradient-to-br from-emerald-500/10 via-surface to-surface hover:border-emerald-500/50'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
            <span className="truncate">Total Menu</span>
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <Scissors size={13} />
            </span>
          </div>
          <div className="mt-1 text-2xl font-extrabold tabular-nums text-ink">
            {kpis.total}
          </div>
          <div className="mt-0.5 truncate text-[11px] font-medium text-ink-muted">
            All salon services
          </div>
        </button>

        <button
          type="button"
          onClick={() => onStatusFilterChange('ACTIVE')}
          className={`min-w-0 rounded-2xl border p-3.5 text-left shadow-sm transition ${
            statusFilter === 'ACTIVE'
              ? 'border-sky-500 bg-gradient-to-br from-sky-500/18 via-surface to-surface ring-1 ring-sky-500/20'
              : 'border-sky-500/25 bg-gradient-to-br from-sky-500/10 via-surface to-surface hover:border-sky-500/50'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
            <span className="truncate">Live Active</span>
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400">
              <CheckCircle2 size={13} />
            </span>
          </div>
          <div className="mt-1 text-2xl font-extrabold tabular-nums text-sky-600 dark:text-sky-400">
            {kpis.active}
          </div>
          <div className="mt-0.5 truncate text-[11px] font-medium text-ink-muted">
            {kpis.paused > 0 ? `${kpis.paused} paused` : 'Visible on WhatsApp'}
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenCategories}
          className="min-w-0 rounded-2xl border border-indigo-500/25 bg-gradient-to-br from-indigo-500/10 via-surface to-surface p-3.5 text-left shadow-sm transition hover:border-indigo-500/55"
        >
          <div className="flex items-center justify-between gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
            <span className="truncate">Categories</span>
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
              <FolderKanban size={13} />
            </span>
          </div>
          <div className="mt-1 text-2xl font-extrabold tabular-nums text-indigo-600 dark:text-indigo-400">
            {kpis.categoriesCount}
          </div>
          <div className="mt-0.5 truncate text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
            Manage categories →
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            onStatusFilterChange(
              kpis.unassignedCount > 0 ? 'UNASSIGNED' : 'PAUSED',
            )
          }
          className={`min-w-0 rounded-2xl border p-3.5 text-left shadow-sm transition ${
            statusFilter === 'UNASSIGNED' || statusFilter === 'PAUSED'
              ? 'border-amber-500 bg-gradient-to-br from-amber-500/20 via-surface to-surface ring-1 ring-amber-500/20'
              : kpis.unassignedCount > 0
                ? 'border-amber-500/45 bg-gradient-to-br from-amber-500/12 via-surface to-surface hover:border-amber-500'
                : 'border-hairline bg-surface hover:border-amber-500/40'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
            <span className="truncate">Needs Stylist</span>
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <AlertCircle size={13} />
            </span>
          </div>
          <div
            className={`mt-1 text-2xl font-extrabold tabular-nums ${
              kpis.unassignedCount > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-ink'
            }`}
          >
            {kpis.unassignedCount}
          </div>
          <div className="mt-0.5 truncate text-[11px] font-medium text-ink-muted">
            {kpis.unassignedCount > 0
              ? 'Assign stylists to enable'
              : 'All services covered'}
          </div>
        </button>
      </div>
    </>
  );
}
