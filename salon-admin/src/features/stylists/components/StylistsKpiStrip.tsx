import { CalendarCheck2, CalendarOff, Scissors, Users } from 'lucide-react';
import type {
  StylistFilterStatus,
  StylistsKpiSummary,
} from '@/features/stylists/types';

interface StylistsKpiStripProps {
  kpis: StylistsKpiSummary;
  statusFilter: StylistFilterStatus;
  onFilterChange: (next: StylistFilterStatus) => void;
}

export function StylistsKpiStrip({
  kpis,
  statusFilter,
  onFilterChange,
}: StylistsKpiStripProps) {
  return (
    <>
      {/* Mobile Vibrant 4-Tile Glance Strip */}
      <div className="grid grid-cols-4 gap-1.5 sm:hidden">
        <button
          type="button"
          onClick={() => onFilterChange('ALL')}
          className={`min-w-0 rounded-2xl border px-2 py-2 text-left shadow-xs transition active:scale-[0.98] ${
            statusFilter === 'ALL'
              ? 'border-emerald-500 bg-gradient-to-br from-emerald-500/25 via-emerald-500/10 to-surface ring-1 ring-emerald-500/25'
              : 'border-emerald-500/35 bg-gradient-to-br from-emerald-500/15 via-emerald-500/5 to-surface'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="truncate text-[9px] font-extrabold uppercase tracking-wide text-emerald-800 dark:text-emerald-200">
              Team
            </span>
            <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-md bg-emerald-600 text-white">
              <Users size={9} />
            </span>
          </div>
          <div className="mt-1 text-base font-black tabular-nums leading-tight text-ink">
            {kpis.active}
            <span className="text-[10px] font-bold text-ink-muted">
              /{kpis.total}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onFilterChange('WORKING_TODAY')}
          className={`min-w-0 rounded-2xl border px-2 py-2 text-left shadow-xs transition active:scale-[0.98] ${
            statusFilter === 'WORKING_TODAY'
              ? 'border-sky-500 bg-gradient-to-br from-sky-500/25 via-sky-500/10 to-surface ring-1 ring-sky-500/25'
              : 'border-sky-500/35 bg-gradient-to-br from-sky-500/15 via-sky-500/5 to-surface'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="truncate text-[9px] font-extrabold uppercase tracking-wide text-sky-800 dark:text-sky-200">
              Today
            </span>
            <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-md bg-sky-600 text-white">
              <CalendarCheck2 size={9} />
            </span>
          </div>
          <div className="mt-1 text-base font-black tabular-nums leading-tight text-sky-700 dark:text-sky-300">
            {kpis.workingToday}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onFilterChange('ON_LEAVE')}
          className={`min-w-0 rounded-2xl border px-2 py-2 text-left shadow-xs transition active:scale-[0.98] ${
            statusFilter === 'ON_LEAVE'
              ? 'border-rose-500 bg-gradient-to-br from-rose-500/25 via-rose-500/10 to-surface ring-1 ring-rose-500/25'
              : 'border-rose-500/35 bg-gradient-to-br from-rose-500/15 via-rose-500/5 to-surface'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="truncate text-[9px] font-extrabold uppercase tracking-wide text-rose-800 dark:text-rose-200">
              Leave
            </span>
            <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-md bg-rose-600 text-white">
              <CalendarOff size={9} />
            </span>
          </div>
          <div className="mt-1 text-base font-black tabular-nums leading-tight text-rose-600 dark:text-rose-400">
            {kpis.onLeaveToday}
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            onFilterChange(kpis.noServices > 0 ? 'NO_SERVICES' : 'PAUSED')
          }
          className={`min-w-0 rounded-2xl border px-2 py-2 text-left shadow-xs transition active:scale-[0.98] ${
            statusFilter === 'NO_SERVICES' || statusFilter === 'PAUSED'
              ? 'border-amber-500 bg-gradient-to-br from-amber-500/25 via-amber-500/10 to-surface ring-1 ring-amber-500/25'
              : kpis.noServices > 0
                ? 'border-amber-500/45 bg-gradient-to-br from-amber-500/20 via-amber-500/5 to-surface'
                : 'border-violet-500/35 bg-gradient-to-br from-violet-500/15 via-violet-500/5 to-surface'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span
              className={`truncate text-[9px] font-extrabold uppercase tracking-wide ${
                kpis.noServices > 0
                  ? 'text-amber-800 dark:text-amber-200'
                  : 'text-violet-800 dark:text-violet-200'
              }`}
            >
              Skills
            </span>
            <span
              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-md text-white ${
                kpis.noServices > 0 ? 'bg-amber-500' : 'bg-violet-600'
              }`}
            >
              <Scissors size={9} />
            </span>
          </div>
          <div
            className={`mt-1 text-base font-black tabular-nums leading-tight ${
              kpis.noServices > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-violet-700 dark:text-violet-300'
            }`}
          >
            {kpis.noServices}
          </div>
        </button>
      </div>

      {/* Tablet / Desktop Multi-Color Gradient KPI Cards */}
      <div className="hidden min-w-0 gap-3.5 sm:grid sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onFilterChange('ALL')}
          className={`min-w-0 rounded-2xl border p-4 text-left shadow-sm transition ${
            statusFilter === 'ALL'
              ? 'border-emerald-500/60 bg-gradient-to-br from-emerald-500/20 via-emerald-500/5 to-surface ring-1 ring-emerald-500/25'
              : 'border-emerald-500/35 bg-gradient-to-br from-emerald-500/12 via-surface to-surface hover:border-emerald-500/60'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[11px] font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-200">
              Active Stylists
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
              <Users size={15} />
            </span>
          </div>
          <div className="mt-1.5 text-2xl font-black tabular-nums text-ink">
            {kpis.active}
            <span className="ml-1 text-sm font-bold text-ink-muted">
              / {kpis.total}
            </span>
          </div>
          <div className="mt-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
            Live on WhatsApp booking
          </div>
        </button>

        <button
          type="button"
          onClick={() => onFilterChange('WORKING_TODAY')}
          className={`min-w-0 rounded-2xl border p-4 text-left shadow-sm transition ${
            statusFilter === 'WORKING_TODAY'
              ? 'border-sky-500/60 bg-gradient-to-br from-sky-500/20 via-sky-500/5 to-surface ring-1 ring-sky-500/25'
              : 'border-sky-500/35 bg-gradient-to-br from-sky-500/12 via-surface to-surface hover:border-sky-500/60'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[11px] font-extrabold uppercase tracking-wider text-sky-800 dark:text-sky-200">
              Working Today
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white shadow-sm">
              <CalendarCheck2 size={15} />
            </span>
          </div>
          <div className="mt-1.5 text-2xl font-black tabular-nums text-sky-700 dark:text-sky-300">
            {kpis.workingToday}
          </div>
          <div className="mt-0.5 text-[11px] font-semibold text-sky-700/85 dark:text-sky-300/85">
            {kpis.busyOrBreak > 0
              ? `${kpis.busyOrBreak} currently in chair / break`
              : 'On schedule today'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onFilterChange('ON_LEAVE')}
          className={`min-w-0 rounded-2xl border p-4 text-left shadow-sm transition ${
            statusFilter === 'ON_LEAVE'
              ? 'border-rose-500/60 bg-gradient-to-br from-rose-500/20 via-rose-500/5 to-surface ring-1 ring-rose-500/25'
              : 'border-rose-500/35 bg-gradient-to-br from-rose-500/12 via-surface to-surface hover:border-rose-500/60'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[11px] font-extrabold uppercase tracking-wider text-rose-800 dark:text-rose-200">
              On Leave Today
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white shadow-sm">
              <CalendarOff size={15} />
            </span>
          </div>
          <div className="mt-1.5 text-2xl font-black tabular-nums text-rose-600 dark:text-rose-400">
            {kpis.onLeaveToday}
          </div>
          <div className="mt-0.5 text-[11px] font-semibold text-rose-700/85 dark:text-rose-300/85">
            Blocked on today&apos;s calendar
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            onFilterChange(kpis.noServices > 0 ? 'NO_SERVICES' : 'PAUSED')
          }
          className={`min-w-0 rounded-2xl border p-4 text-left shadow-sm transition ${
            statusFilter === 'NO_SERVICES' || statusFilter === 'PAUSED'
              ? 'border-amber-500/65 bg-gradient-to-br from-amber-500/22 via-amber-500/5 to-surface ring-1 ring-amber-500/25'
              : kpis.noServices > 0
                ? 'border-amber-500/45 bg-gradient-to-br from-amber-500/18 via-surface to-surface hover:border-amber-500/70'
                : 'border-violet-500/35 bg-gradient-to-br from-violet-500/12 via-surface to-surface hover:border-violet-500/60'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`truncate text-[11px] font-extrabold uppercase tracking-wider ${
                kpis.noServices > 0
                  ? 'text-amber-800 dark:text-amber-200'
                  : 'text-violet-800 dark:text-violet-200'
              }`}
            >
              Needs Services
            </span>
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow-sm ${
                kpis.noServices > 0 ? 'bg-amber-500' : 'bg-violet-600'
              }`}
            >
              <Scissors size={15} />
            </span>
          </div>
          <div
            className={`mt-1.5 text-2xl font-black tabular-nums ${
              kpis.noServices > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-violet-700 dark:text-violet-300'
            }`}
          >
            {kpis.noServices}
          </div>
          <div
            className={`mt-0.5 text-[11px] font-semibold ${
              kpis.noServices > 0
                ? 'text-amber-700 dark:text-amber-300'
                : 'text-violet-700/85 dark:text-violet-300/85'
            }`}
          >
            {kpis.noServices > 0
              ? 'Assign services to accept bookings'
              : 'All stylists have skills assigned'}
          </div>
        </button>
      </div>
    </>
  );
}
