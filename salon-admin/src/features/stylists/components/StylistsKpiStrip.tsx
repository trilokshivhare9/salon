import {
  AlertCircle,
  CalendarCheck2,
  CalendarOff,
  CheckCircle2,
  Scissors,
  Users,
} from 'lucide-react';
import type {
  StylistFilterStatus,
  StylistsKpiSummary,
} from '@/features/stylists/types';

interface StylistsKpiStripProps {
  kpis: StylistsKpiSummary;
  isSalonClosedToday?: boolean;
  statusFilter: StylistFilterStatus;
  onFilterChange: (next: StylistFilterStatus) => void;
}

export function StylistsKpiStrip({
  kpis,
  isSalonClosedToday = false,
  statusFilter,
  onFilterChange,
}: StylistsKpiStripProps) {
  const pausedCount = Math.max(0, kpis.total - kpis.active);
  const hasNoServices = kpis.noServices > 0;
  const hasLeaveToday = kpis.onLeaveToday > 0;

  return (
    <>
      {/* Mobile Balanced 2-Column Compact Bar (h-[34px], zero filler boxes) */}
      <div className="space-y-1.5 sm:hidden">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onFilterChange('ALL')}
            className={`flex h-[34px] min-w-0 items-center justify-between gap-1.5 rounded-xl border px-2.5 text-left shadow-2xs transition ${
              statusFilter === 'ALL'
                ? 'border-emerald-500 bg-emerald-500/14 text-emerald-900 dark:text-emerald-200'
                : 'border-emerald-500/25 bg-surface text-ink hover:border-emerald-500/50'
            }`}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <Users size={11} />
              </span>
              <span className="truncate text-[11.5px] font-extrabold tabular-nums">
                {kpis.active}/{kpis.total}{' '}
                <span className="font-semibold text-ink-secondary">Active</span>
              </span>
            </span>
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
          </button>

          <button
            type="button"
            onClick={() =>
              onFilterChange(
                statusFilter === 'WORKING_TODAY' ? 'ALL' : 'WORKING_TODAY',
              )
            }
            className={`flex h-[34px] min-w-0 items-center justify-between gap-1.5 rounded-xl border px-2.5 text-left shadow-2xs transition ${
              statusFilter === 'WORKING_TODAY'
                ? 'border-sky-500 bg-sky-500/15 text-sky-900 dark:text-sky-200'
                : isSalonClosedToday
                  ? 'border-hairline bg-surface text-ink-secondary'
                  : 'border-sky-500/30 bg-sky-500/[0.06] text-ink hover:border-sky-500/60'
            }`}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${
                  isSalonClosedToday
                    ? 'bg-canvas text-ink-muted'
                    : 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                }`}
              >
                <CalendarCheck2 size={11} />
              </span>
              <span className="truncate text-[11.5px] font-extrabold tabular-nums">
                {isSalonClosedToday ? (
                  <span className="font-bold text-ink-secondary">
                    Closed Today
                  </span>
                ) : (
                  <>
                    {kpis.workingToday}{' '}
                    <span className="font-semibold text-ink-secondary">
                      On Duty
                    </span>
                  </>
                )}
              </span>
            </span>
          </button>
        </div>

        {/* Conditional Alert Strip — ONLY shown if stylists are on leave today or missing skills */}
        {hasNoServices ? (
          <button
            type="button"
            onClick={() =>
              onFilterChange(
                statusFilter === 'NO_SERVICES' ? 'ALL' : 'NO_SERVICES',
              )
            }
            className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-left text-[11.5px] font-bold transition ${
              statusFilter === 'NO_SERVICES'
                ? 'border-amber-500 bg-amber-500/20 text-amber-950 dark:text-amber-100'
                : 'border-amber-500/45 bg-amber-500/10 text-amber-900 dark:text-amber-200'
            }`}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <AlertCircle size={13} className="shrink-0 text-amber-600" />
              <span className="truncate">
                {kpis.noServices}{' '}
                {kpis.noServices === 1
                  ? 'stylist needs skills assigned'
                  : 'stylists need skills assigned'}
              </span>
            </span>
            <span className="shrink-0 text-[11px] font-extrabold underline">
              {statusFilter === 'NO_SERVICES' ? 'Show all' : 'Review'}
            </span>
          </button>
        ) : hasLeaveToday ? (
          <button
            type="button"
            onClick={() =>
              onFilterChange(statusFilter === 'ON_LEAVE' ? 'ALL' : 'ON_LEAVE')
            }
            className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-left text-[11.5px] font-bold transition ${
              statusFilter === 'ON_LEAVE'
                ? 'border-rose-500 bg-rose-500/20 text-rose-950 dark:text-rose-100'
                : 'border-rose-500/40 bg-rose-500/10 text-rose-900 dark:text-rose-200'
            }`}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <CalendarOff size={13} className="shrink-0 text-rose-600" />
              <span className="truncate">
                {kpis.onLeaveToday}{' '}
                {kpis.onLeaveToday === 1
                  ? 'stylist is on leave today'
                  : 'stylists are on leave today'}
              </span>
            </span>
            <span className="shrink-0 text-[11px] font-extrabold underline">
              {statusFilter === 'ON_LEAVE' ? 'Show all' : 'View'}
            </span>
          </button>
        ) : null}
      </div>

      {/* Tablet / Desktop Clean 4-Card Strip */}
      <div className="hidden min-w-0 gap-3.5 sm:grid sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onFilterChange('ALL')}
          className={`min-w-0 rounded-2xl border p-3.5 text-left shadow-sm transition ${
            statusFilter === 'ALL'
              ? 'border-emerald-500/60 bg-gradient-to-br from-emerald-500/18 via-surface to-surface ring-1 ring-emerald-500/20'
              : 'border-emerald-500/25 bg-gradient-to-br from-emerald-500/10 via-surface to-surface hover:border-emerald-500/50'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
              Active Stylists
            </span>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <Users size={14} />
            </span>
          </div>
          <div className="mt-1 text-2xl font-extrabold tabular-nums text-ink">
            {kpis.active}
            <span className="ml-1 text-xs font-bold text-ink-muted">
              / {kpis.total}
            </span>
          </div>
          <div className="mt-0.5 truncate text-[11px] font-medium text-ink-muted">
            {pausedCount > 0
              ? `${pausedCount} currently inactive`
              : 'Live on WhatsApp booking'}
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            onFilterChange(
              statusFilter === 'WORKING_TODAY' ? 'ALL' : 'WORKING_TODAY',
            )
          }
          className={`min-w-0 rounded-2xl border p-3.5 text-left shadow-sm transition ${
            statusFilter === 'WORKING_TODAY'
              ? 'border-sky-500/60 bg-gradient-to-br from-sky-500/18 via-surface to-surface ring-1 ring-sky-500/20'
              : 'border-sky-500/25 bg-gradient-to-br from-sky-500/10 via-surface to-surface hover:border-sky-500/50'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
              Working Today
            </span>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400">
              <CalendarCheck2 size={14} />
            </span>
          </div>
          <div className="mt-1 text-2xl font-extrabold tabular-nums text-sky-600 dark:text-sky-400">
            {isSalonClosedToday ? 'Closed' : kpis.workingToday}
          </div>
          <div className="mt-0.5 truncate text-[11px] font-medium text-ink-muted">
            {isSalonClosedToday
              ? 'Salon off day today'
              : kpis.busyOrBreak > 0
                ? `${kpis.busyOrBreak} currently in chair / break`
                : 'On schedule today'}
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            onFilterChange(statusFilter === 'ON_LEAVE' ? 'ALL' : 'ON_LEAVE')
          }
          className={`min-w-0 rounded-2xl border p-3.5 text-left shadow-sm transition ${
            statusFilter === 'ON_LEAVE'
              ? 'border-rose-500/60 bg-gradient-to-br from-rose-500/18 via-surface to-surface ring-1 ring-rose-500/20'
              : hasLeaveToday
                ? 'border-rose-500/35 bg-gradient-to-br from-rose-500/12 via-surface to-surface hover:border-rose-500/60'
                : 'border-hairline bg-surface hover:border-rose-500/35'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
              On Leave Today
            </span>
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                hasLeaveToday
                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                  : 'bg-canvas text-ink-muted'
              }`}
            >
              <CalendarOff size={14} />
            </span>
          </div>
          <div
            className={`mt-1 text-2xl font-extrabold tabular-nums ${
              hasLeaveToday ? 'text-rose-600 dark:text-rose-400' : 'text-ink'
            }`}
          >
            {kpis.onLeaveToday}
          </div>
          <div className="mt-0.5 truncate text-[11px] font-medium text-ink-muted">
            {hasLeaveToday
              ? 'Blocked on today’s calendar'
              : 'Full team available'}
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            onFilterChange(
              hasNoServices
                ? statusFilter === 'NO_SERVICES'
                  ? 'ALL'
                  : 'NO_SERVICES'
                : statusFilter === 'PAUSED'
                  ? 'ALL'
                  : 'PAUSED',
            )
          }
          className={`min-w-0 rounded-2xl border p-3.5 text-left shadow-sm transition ${
            statusFilter === 'NO_SERVICES' || statusFilter === 'PAUSED'
              ? 'border-amber-500/65 bg-gradient-to-br from-amber-500/18 via-surface to-surface ring-1 ring-amber-500/20'
              : hasNoServices
                ? 'border-amber-500/45 bg-gradient-to-br from-amber-500/12 via-surface to-surface hover:border-amber-500'
                : 'border-indigo-500/25 bg-gradient-to-br from-indigo-500/8 via-surface to-surface hover:border-indigo-500/50'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
              {hasNoServices ? 'Need Skills' : 'Skill Coverage'}
            </span>
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                hasNoServices
                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                  : 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
              }`}
            >
              {hasNoServices ? (
                <Scissors size={14} />
              ) : (
                <CheckCircle2 size={14} />
              )}
            </span>
          </div>
          <div
            className={`mt-1 text-2xl font-extrabold tabular-nums ${
              hasNoServices
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-indigo-600 dark:text-indigo-400'
            }`}
          >
            {hasNoServices ? kpis.noServices : '100%'}
          </div>
          <div className="mt-0.5 truncate text-[11px] font-medium text-ink-muted">
            {hasNoServices
              ? 'Assign services to enable booking'
              : 'All stylists have skills assigned'}
          </div>
        </button>
      </div>
    </>
  );
}
