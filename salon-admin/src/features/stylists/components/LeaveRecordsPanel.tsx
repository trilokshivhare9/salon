import { useMemo, useState } from 'react';
import { CalendarOff, CalendarPlus, Clock, Lock, Plus, XCircle } from 'lucide-react';
import type {
  LeaveTemporalState,
  StylistLeaveRecord,
  StylistProfileRecord,
} from '@/features/stylists/types';
import {
  canCancelOrExtendLeave,
  computeLeaveDayCount,
  formatShortDateLabel,
  LEAVE_TYPE_META,
} from '@/features/stylists/utils/break-and-leave-helpers';
import { formatTimeCompact12h } from '@/features/stylists/utils/schedule-summary';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

type LeaveHistoryFilter = 'ACTIVE_UPCOMING' | 'PAST' | 'CANCELLED' | 'ALL';

interface LeaveRecordsPanelProps {
  stylist: StylistProfileRecord;
  leaves: StylistLeaveRecord[];
  todayIso: string;
  busy?: boolean;
  onMarkLeave: () => void;
  onExtendLeave: (leave: StylistLeaveRecord) => void;
  onRequestCancelLeave: (leave: StylistLeaveRecord) => void;
}

const TEMPORAL_BADGES: Record<
  LeaveTemporalState,
  { label: string; className: string }
> = {
  ACTIVE_TODAY: {
    label: 'On Leave Today',
    className: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  },
  UPCOMING: {
    label: 'Upcoming',
    className: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
  },
  COMPLETED: {
    label: 'Completed',
    className: 'bg-slate-500/15 text-ink-muted',
  },
  CANCELLED: {
    label: 'Cancelled',
    className: 'bg-slate-500/15 text-ink-muted line-through',
  },
};

export function LeaveRecordsPanel({
  stylist,
  leaves,
  todayIso,
  busy = false,
  onMarkLeave,
  onExtendLeave,
  onRequestCancelLeave,
}: LeaveRecordsPanelProps) {
  const [filter, setFilter] = useState<LeaveHistoryFilter>('ACTIVE_UPCOMING');

  const annotated = useMemo(() => {
    const items = leaves.map((lv) => ({
      leave: lv,
      ...canCancelOrExtendLeave(lv, todayIso),
    }));

    return items.sort((a, b) => {
      // Actionable upcoming/active sorted earliest first; past sorted newest first
      const aActive =
        a.temporalState === 'ACTIVE_TODAY' || a.temporalState === 'UPCOMING';
      const bActive =
        b.temporalState === 'ACTIVE_TODAY' || b.temporalState === 'UPCOMING';
      if (aActive && !bActive) return -1;
      if (!aActive && bActive) return 1;
      if (aActive && bActive) {
        return a.leave.startDate.localeCompare(b.leave.startDate);
      }
      return b.leave.startDate.localeCompare(a.leave.startDate);
    });
  }, [leaves, todayIso]);

  const counts = useMemo(() => {
    let activeUpcoming = 0;
    let past = 0;
    let cancelled = 0;
    for (const item of annotated) {
      if (
        item.temporalState === 'ACTIVE_TODAY' ||
        item.temporalState === 'UPCOMING'
      ) {
        activeUpcoming += 1;
      } else if (item.temporalState === 'COMPLETED') {
        past += 1;
      } else {
        cancelled += 1;
      }
    }
    return {
      activeUpcoming,
      past,
      cancelled,
      all: annotated.length,
    };
  }, [annotated]);

  const visibleItems = useMemo(() => {
    if (filter === 'ALL') return annotated;
    if (filter === 'ACTIVE_UPCOMING') {
      return annotated.filter(
        (i) =>
          i.temporalState === 'ACTIVE_TODAY' || i.temporalState === 'UPCOMING',
      );
    }
    if (filter === 'PAST') {
      return annotated.filter((i) => i.temporalState === 'COMPLETED');
    }
    return annotated.filter((i) => i.temporalState === 'CANCELLED');
  }, [annotated, filter]);

  const tabs: Array<{ key: LeaveHistoryFilter; label: string; count: number }> = [
    { key: 'ACTIVE_UPCOMING', label: 'Upcoming', count: counts.activeUpcoming },
    { key: 'PAST', label: 'Past', count: counts.past },
    { key: 'CANCELLED', label: 'Cancelled', count: counts.cancelled },
    { key: 'ALL', label: 'All', count: counts.all },
  ];

  return (
    <Card className="flex flex-col p-3.5 sm:p-5 lg:col-span-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-extrabold text-ink">
            Leave Records ({leaves.length})
          </h2>
          <p className="text-[11px] text-ink-muted">
            Upcoming &amp; historical absences
          </p>
        </div>

        <Button
          size="sm"
          disabled={stylist.status !== 'ACTIVE'}
          onClick={onMarkLeave}
        >
          <Plus size={14} /> Mark Leave
        </Button>
      </div>

      {/* Filter Tabs */}
      <div className="no-scrollbar mt-2.5 flex items-center gap-1 overflow-x-auto pb-0.5">
        {tabs.map((t) => {
          const active = filter === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setFilter(t.key)}
              className={`shrink-0 rounded-xl border px-2.5 py-1 text-[10.5px] font-bold transition ${
                active
                  ? 'border-mintborder bg-tint text-brand-text'
                  : 'border-hairline bg-canvas text-ink-muted hover:text-ink'
              }`}
            >
              {t.label} ({t.count})
            </button>
          );
        })}
      </div>

      {stylist.status !== 'ACTIVE' ? (
        <p className="mt-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
          Activate {stylist.name} first before recording new leave dates.
        </p>
      ) : null}

      {visibleItems.length === 0 ? (
        <div className="mt-3 rounded-2xl border border-dashed border-hairline bg-canvas px-4 py-10 text-center">
          <CalendarOff size={22} className="mx-auto text-ink-muted" />
          <p className="mt-2 text-xs font-bold text-ink">
            {filter === 'ACTIVE_UPCOMING'
              ? 'No Upcoming Leaves'
              : filter === 'PAST'
                ? 'No Past Leave History'
                : filter === 'CANCELLED'
                  ? 'No Cancelled Leaves'
                  : 'No Leave Records Yet'}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            {filter === 'ACTIVE_UPCOMING'
              ? `${stylist.name} has no upcoming scheduled time off.`
              : 'Records matching this filter will appear here.'}
          </p>
        </div>
      ) : (
        <div className="mt-3 max-h-[430px] space-y-2.5 overflow-y-auto pr-0.5">
          {visibleItems.map(({ leave: lv, temporalState, canCancel, canExtend }) => {
            const meta = LEAVE_TYPE_META[lv.leaveType] || LEAVE_TYPE_META.OTHER;
            const statusStyle = TEMPORAL_BADGES[temporalState];
            const daysCount = computeLeaveDayCount(lv.startDate, lv.endDate);
            const isMuted =
              temporalState === 'CANCELLED' || temporalState === 'COMPLETED';

            return (
              <div
                key={lv.id}
                className={`rounded-2xl border p-3 transition ${
                  temporalState === 'ACTIVE_TODAY'
                    ? 'border-rose-500/35 bg-rose-500/[0.06]'
                    : isMuted
                      ? 'border-hairline/60 bg-canvas/50 opacity-75'
                      : 'border-hairline bg-canvas/85'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${statusStyle.className}`}
                    >
                      {statusStyle.label}
                    </span>
                  </div>

                  <span className="text-[10.5px] font-bold text-ink-muted">
                    {lv.isPartialDay && lv.startTime && lv.endTime ? (
                      <span className="inline-flex items-center gap-1">
                        <Clock size={10} />
                        {formatTimeCompact12h(lv.startTime)}–
                        {formatTimeCompact12h(lv.endTime)}
                      </span>
                    ) : (
                      `${daysCount} ${daysCount === 1 ? 'Day' : 'Days'}`
                    )}
                  </span>
                </div>

                <div className="mt-1.5 text-xs font-extrabold text-ink">
                  {lv.startDate === lv.endDate
                    ? formatShortDateLabel(lv.startDate)
                    : `${formatShortDateLabel(lv.startDate)} → ${formatShortDateLabel(
                        lv.endDate,
                      )}`}
                </div>

                {lv.reason ? (
                  <p className="mt-0.5 text-[11px] font-medium text-ink-secondary">
                    {lv.reason}
                  </p>
                ) : null}

                {lv.notes ? (
                  <p className="mt-1 rounded-lg bg-surface/75 px-2 py-1 text-[10.5px] text-ink-muted">
                    Note: {lv.notes}
                  </p>
                ) : null}

                {canCancel ? (
                  <div className="mt-2.5 flex items-center gap-1.5 border-t border-hairline/60 pt-2">
                    {canExtend ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onExtendLeave(lv)}
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-hairline bg-surface px-2 text-[11px] font-bold text-ink transition hover:border-mintborder hover:text-brand-text disabled:opacity-50"
                      >
                        <CalendarPlus size={11} /> Extend
                      </button>
                    ) : null}

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onRequestCancelLeave(lv)}
                      className="inline-flex h-7 items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2 text-[11px] font-bold text-rose-700 transition hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-300"
                    >
                      <XCircle size={11} /> Cancel Leave
                    </button>
                  </div>
                ) : temporalState === 'COMPLETED' ? (
                  <div className="mt-2 flex items-center gap-1 border-t border-hairline/50 pt-1.5 text-[10.5px] font-semibold text-ink-muted">
                    <Lock size={10} /> Past record · Locked
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
