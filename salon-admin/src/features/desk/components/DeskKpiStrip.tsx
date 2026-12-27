import { Calendar, IndianRupee, Users, Zap } from 'lucide-react';
import type { DashboardSummary, QueueItem, QueueSummary } from '@/features/desk/types';
import type { FloorMetricsSummary } from '@/features/desk/utils/floor-metrics';
import {
  isTerminalAppointmentStatus,
  normalizeAppointmentStatus,
} from '@/config/booking-enums';

interface DeskKpiStripProps {
  summary?: DashboardSummary;
  queueSummary?: QueueSummary;
  queueItems: QueueItem[];
  pendingCount: number;
  floor: FloorMetricsSummary;
  onQuickRequestsClick: () => void;
  onStatusFilterClick: (status: string) => void;
  onFloorClick?: () => void;
}

export function DeskKpiStrip({
  summary,
  queueSummary,
  queueItems,
  pendingCount,
  floor,
  onQuickRequestsClick,
  onStatusFilterClick,
  onFloorClick,
}: DeskKpiStripProps) {
  const revenue = Number(summary?.pulse?.todayRevenue ?? summary?.todayRevenue ?? 0);
  const completed = queueSummary?.completed ?? summary?.pulse?.completed ?? 0;

  const activeItems = queueItems.filter(
    (item) => !isTerminalAppointmentStatus(item.status),
  );
  const expectedPipeline = activeItems.reduce(
    (sum, item) => sum + (Number(item.totalPrice) || 0),
    0,
  );

  const inChair =
    queueSummary?.inChair ??
    activeItems.filter(
      (i) => normalizeAppointmentStatus(i.status) === 'SEATED_IN_CHAIR',
    ).length;
  const arrived =
    queueSummary?.checkedIn ??
    activeItems.filter(
      (i) => normalizeAppointmentStatus(i.status) === 'CHECKED_IN',
    ).length;
  const upcoming =
    queueSummary?.upcoming ??
    Math.max(0, activeItems.length - inChair - arrived);

  const activeTotal = inChair + arrived + upcoming;
  const capacityPct =
    floor.total > 0 ? Math.round(((floor.free + floor.inChair) / floor.total) * 100) : 0;

  return (
    <>
      {/* Mobile Vibrant 3-Card Compact Strip */}
      <div className="space-y-2 md:hidden">
        <div className="grid grid-cols-3 gap-2">
          {/* Earned */}
          <div className="relative overflow-hidden rounded-2xl border border-emerald-500/40 bg-gradient-to-br from-emerald-500/20 via-emerald-500/5 to-surface p-2.5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[9.5px] font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-200">
                Earned
              </span>
              <span className="flex h-5 w-5 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-2xs">
                <IndianRupee size={11} />
              </span>
            </div>
            <div className="mt-1 truncate text-base font-black tabular-nums text-ink">
              ₹{revenue.toLocaleString('en-IN')}
            </div>
            <div className="truncate text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
              {expectedPipeline > 0
                ? `+₹${expectedPipeline.toLocaleString('en-IN')} next`
                : `${completed} visits`}
            </div>
          </div>

          {/* Today Visits */}
          <button
            type="button"
            onClick={() => onStatusFilterClick('ALL')}
            className="relative overflow-hidden rounded-2xl border border-sky-500/40 bg-gradient-to-br from-sky-500/20 via-sky-500/5 to-surface p-2.5 text-left shadow-sm transition active:scale-[0.98]"
          >
            <div className="flex items-center justify-between">
              <span className="text-[9.5px] font-extrabold uppercase tracking-wider text-sky-800 dark:text-sky-200">
                Visits
              </span>
              <span className="flex h-5 w-5 items-center justify-center rounded-lg bg-sky-600 text-white shadow-2xs">
                <Calendar size={11} />
              </span>
            </div>
            <div className="mt-1 text-base font-black tabular-nums text-ink">
              {activeTotal}
            </div>
            <div className="truncate text-[10px] font-semibold text-sky-700 dark:text-sky-300">
              {inChair} chair • {arrived + upcoming} next
            </div>
          </button>

          {/* Stylists */}
          <button
            type="button"
            onClick={onFloorClick}
            className="relative overflow-hidden rounded-2xl border border-violet-500/40 bg-gradient-to-br from-violet-500/20 via-violet-500/5 to-surface p-2.5 text-left shadow-sm transition active:scale-[0.98]"
          >
            <div className="flex items-center justify-between">
              <span className="text-[9.5px] font-extrabold uppercase tracking-wider text-violet-800 dark:text-violet-200">
                Stylists
              </span>
              <span className="flex h-5 w-5 items-center justify-center rounded-lg bg-violet-600 text-white shadow-2xs">
                <Users size={11} />
              </span>
            </div>
            <div className="mt-1 text-base font-black tabular-nums text-ink">
              {floor.free}
              <span className="text-xs font-bold text-ink-muted">/{floor.total}</span>
            </div>
            <div className="truncate text-[10px] font-semibold text-violet-700 dark:text-violet-300">
              {floor.free > 0
                ? `${floor.free} open now`
                : floor.inChair > 0
                  ? `${floor.inChair} busy`
                  : 'All off now'}
            </div>
          </button>
        </div>
      </div>

      {/* Tablet & Desktop Rich 4-Card KPI Grid */}
      <div className="hidden min-w-0 gap-3.5 md:grid md:grid-cols-2 lg:grid-cols-4">
        {/* 1. Earned Today */}
        <div className="relative min-w-0 overflow-hidden rounded-2xl border border-emerald-500/40 bg-gradient-to-br from-emerald-500/20 via-emerald-500/5 to-surface p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-200">
              Earned Today
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
              <IndianRupee size={15} />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black tracking-tight tabular-nums text-ink">
              ₹{revenue.toLocaleString('en-IN')}
            </span>
            {expectedPipeline > 0 ? (
              <span className="truncate rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300">
                +₹{expectedPipeline.toLocaleString('en-IN')} booked
              </span>
            ) : null}
          </div>
          <div className="mt-1 truncate text-xs font-semibold text-emerald-800/80 dark:text-emerald-200/80">
            {completed} completed visit{completed === 1 ? '' : 's'}
          </div>
        </div>

        {/* 2. Today Visits */}
        <button
          type="button"
          onClick={() => onStatusFilterClick('ALL')}
          className="min-w-0 rounded-2xl border border-sky-500/40 bg-gradient-to-br from-sky-500/20 via-sky-500/5 to-surface p-4 text-left shadow-sm transition hover:border-sky-500/70 hover:shadow-md"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-sky-800 dark:text-sky-200">
              Active Visits
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white shadow-sm">
              <Calendar size={15} />
            </span>
          </div>
          <div className="mt-2 text-2xl font-black tracking-tight tabular-nums text-ink">
            {activeTotal}
          </div>
          <div className="mt-1 truncate text-xs font-semibold text-sky-800/80 dark:text-sky-200/80">
            {inChair} seated • {arrived} arrived • {upcoming} next
          </div>
        </button>

        {/* 3. Quick Book Requests */}
        <button
          type="button"
          onClick={onQuickRequestsClick}
          className={`min-w-0 rounded-2xl border p-4 text-left shadow-sm transition hover:shadow-md ${
            pendingCount > 0
              ? 'border-amber-500/60 bg-gradient-to-br from-amber-500/25 via-amber-500/10 to-surface hover:border-amber-500'
              : 'border-amber-500/35 bg-gradient-to-br from-amber-500/15 via-amber-500/5 to-surface hover:border-amber-500/60'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-200">
              Quick Requests
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-sm">
              <Zap size={15} />
            </span>
          </div>
          <div
            className={`mt-2 text-2xl font-black tracking-tight tabular-nums ${
              pendingCount > 0 ? 'text-amber-600 dark:text-amber-300' : 'text-ink'
            }`}
          >
            {pendingCount}
          </div>
          <div className="mt-1 truncate text-xs font-semibold text-amber-800/80 dark:text-amber-200/80">
            {pendingCount > 0 ? 'Tap to accept now →' : 'All caught up'}
          </div>
        </button>

        {/* 4. Open Stylists */}
        <button
          type="button"
          onClick={onFloorClick}
          className="min-w-0 rounded-2xl border border-violet-500/40 bg-gradient-to-br from-violet-500/20 via-violet-500/5 to-surface p-4 text-left shadow-sm transition hover:border-violet-500/70 hover:shadow-md"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-violet-800 dark:text-violet-200">
              Open Stylists
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white shadow-sm">
              <Users size={15} />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black tracking-tight tabular-nums text-ink">
              {floor.free}
              <span className="text-base font-bold text-ink-muted">
                /{floor.total}
              </span>
            </span>
            <span className="truncate text-[11px] font-semibold text-violet-700 dark:text-violet-300">
              {floor.inChair} busy • {floor.offDuty} off
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-violet-500/20">
            <div
              className="h-full rounded-full bg-violet-600 transition-all"
              style={{ width: `${capacityPct}%` }}
            />
          </div>
        </button>
      </div>
    </>
  );
}
