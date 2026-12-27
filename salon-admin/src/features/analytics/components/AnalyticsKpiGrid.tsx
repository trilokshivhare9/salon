import { ArrowDownRight, ArrowUpRight, IndianRupee, Receipt, Repeat, Wallet } from 'lucide-react';
import type { SalonAnalyticsSnapshot } from '@/features/analytics/types';

export function AnalyticsKpiGrid({ snapshot }: { snapshot: SalonAnalyticsSnapshot }) {
  const growth = snapshot.momGrowthPct;
  const isPositiveGrowth = growth !== null && growth >= 0;

  const activePipelineCount = snapshot.activePipelineCount ?? 0;
  const activePipelineRevenue = snapshot.activePipelineRevenue ?? 0;

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
      {/* All-Time Earned (Emerald Mint Hero Wash) */}
      <div className="rounded-2xl border border-emerald-500/35 bg-gradient-to-br from-emerald-500/15 via-surface to-surface p-3 shadow-sm sm:p-4">
        <div className="flex items-center justify-between gap-1.5 text-[10px] font-bold uppercase tracking-wider text-brand-text sm:text-[11px]">
          <span className="truncate">All-Time Earned</span>
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 sm:h-7 sm:w-7">
            <Wallet size={13} />
          </span>
        </div>
        <div className="mt-1.5 text-xl font-extrabold tracking-tight tabular-nums text-ink sm:mt-2 sm:text-2xl lg:text-3xl">
          ₹{snapshot.allTimeRevenue.toLocaleString('en-IN')}
        </div>
        <div className="mt-0.5 truncate text-[11px] font-medium text-ink-secondary sm:mt-1 sm:text-[11.5px]">
          {activePipelineCount > 0 ? (
            <>
              {snapshot.allTimeCompletedVisits.toLocaleString('en-IN')} done •{' '}
              <span className="font-bold text-emerald-700 dark:text-emerald-300">
                ₹{activePipelineRevenue.toLocaleString('en-IN')} active ({activePipelineCount})
              </span>
            </>
          ) : (
            `${snapshot.allTimeCompletedVisits.toLocaleString('en-IN')} completed visits`
          )}
        </div>
      </div>

      {/* Selected Period (Sky Blue) */}
      <div className="rounded-2xl border border-sky-500/30 bg-gradient-to-br from-sky-500/12 via-surface to-surface p-3 shadow-sm sm:p-4">
        <div className="flex items-center justify-between gap-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted sm:text-[11px]">
          <span className="truncate">Selected Period</span>
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400 sm:h-7 sm:w-7">
            <IndianRupee size={13} />
          </span>
        </div>
        <div className="mt-1.5 text-xl font-extrabold tracking-tight tabular-nums text-ink sm:mt-2 sm:text-2xl lg:text-3xl">
          ₹{snapshot.periodRevenue.toLocaleString('en-IN')}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] text-ink-secondary sm:mt-1 sm:gap-1.5 sm:text-[11.5px]">
          <span>{snapshot.periodCompletedVisits} visits</span>
          {growth !== null ? (
            <span
              className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                isPositiveGrowth
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-red-500/15 text-red-600 dark:text-red-400'
              }`}
            >
              {isPositiveGrowth ? <ArrowUpRight size={10} /> : <ArrowDownRight size={10} />}
              {Math.abs(growth)}% MoM
            </span>
          ) : null}
        </div>
      </div>

      {/* Average Bill Value (Indigo) */}
      <div className="rounded-2xl border border-indigo-500/30 bg-gradient-to-br from-indigo-500/12 via-surface to-surface p-3 shadow-sm sm:p-4">
        <div className="flex items-center justify-between gap-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted sm:text-[11px]">
          <span className="truncate">Avg Bill</span>
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 sm:h-7 sm:w-7">
            <Receipt size={13} />
          </span>
        </div>
        <div className="mt-1.5 text-xl font-extrabold tracking-tight tabular-nums text-ink sm:mt-2 sm:text-2xl lg:text-3xl">
          ₹{snapshot.avgBillValue.toLocaleString('en-IN')}
        </div>
        <div className="mt-0.5 truncate text-[11px] text-ink-secondary sm:mt-1 sm:text-[11.5px]">
          {snapshot.periodCompletedVisits === 0 && snapshot.periodCancelledCount > 0 ? (
            <span>
              <strong className="text-indigo-600 dark:text-indigo-300">
                {snapshot.periodCancelledCount} cancelled
              </strong>{' '}
              • 0 completed
            </span>
          ) : (
            <>
              Cancel rate:{' '}
              <strong className="text-indigo-600 dark:text-indigo-300">
                {snapshot.cancellationRatePct}%
              </strong>
            </>
          )}
        </div>
      </div>

      {/* Repeat Clients (Amber / Violet) */}
      <div className="rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/12 via-surface to-surface p-3 shadow-sm sm:p-4">
        <div className="flex items-center justify-between gap-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted sm:text-[11px]">
          <span className="truncate">Repeat Clients</span>
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 sm:h-7 sm:w-7">
            <Repeat size={13} />
          </span>
        </div>
        <div className="mt-1.5 text-xl font-extrabold tracking-tight tabular-nums text-ink sm:mt-2 sm:text-2xl lg:text-3xl">
          {snapshot.repeatCustomerPct}%
        </div>
        <div className="mt-0.5 truncate text-[11px] text-ink-secondary sm:mt-1 sm:text-[11.5px]">
          {snapshot.repeatCustomerCount} of {snapshot.uniqueCustomerCount} returned
        </div>
      </div>
    </div>
  );
}
