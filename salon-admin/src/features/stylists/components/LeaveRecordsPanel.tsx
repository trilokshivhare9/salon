import { useMemo, useState } from 'react';
import { CalendarOff, CalendarPlus, Clock, Lock, XCircle } from 'lucide-react';
import type {
  LeaveTemporalState,
  StylistLeaveRecord,
  StylistLeaveType,
  StylistProfileRecord,
} from '@/features/stylists/types';
import {
  canCancelOrExtendLeave,
  computeLeaveDayCount,
  formatShortDateLabel,
  LEAVE_TYPE_META,
} from '@/features/stylists/utils/break-and-leave-helpers';
import { formatTimeCompact12h } from '@/features/stylists/utils/schedule-summary';

type LeaveHistoryFilter = 'ACTIVE_UPCOMING' | 'PAST' | 'CANCELLED' | 'ALL';

interface LeaveRecordsPanelProps {
  stylist: StylistProfileRecord;
  leaves: StylistLeaveRecord[];
  todayIso: string;
  busy?: boolean;
  onExtendLeave: (leave: StylistLeaveRecord) => void;
  onRequestCancelLeave: (leave: StylistLeaveRecord) => void;
}

const LEAVE_CARD_DEPTH: Record<StylistLeaveType, string> = {
  CASUAL_LEAVE:
    'border-teal-500/35 bg-gradient-to-br from-teal-500/[0.09] via-surface to-surface shadow-[0_4px_14px_-6px_rgba(20,184,166,0.2)]',
  SICK_LEAVE:
    'border-rose-500/35 bg-gradient-to-br from-rose-500/[0.09] via-surface to-surface shadow-[0_4px_14px_-6px_rgba(244,63,94,0.2)]',
  EMERGENCY_LEAVE:
    'border-orange-500/35 bg-gradient-to-br from-orange-500/[0.09] via-surface to-surface shadow-[0_4px_14px_-6px_rgba(249,115,22,0.2)]',
  UNPAID_LEAVE:
    'border-amber-500/35 bg-gradient-to-br from-amber-500/[0.09] via-surface to-surface shadow-[0_4px_14px_-6px_rgba(245,158,11,0.2)]',
  OTHER:
    'border-sky-500/35 bg-gradient-to-br from-sky-500/[0.09] via-surface to-surface shadow-[0_4px_14px_-6px_rgba(14,165,233,0.18)]',
};

const TEMPORAL_BADGES: Record<
  LeaveTemporalState,
  { label: string; className: string }
> = {
  ACTIVE_TODAY: {
    label: 'Today',
    className: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  },
  UPCOMING: {
    label: 'Upcoming',
    className: 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300',
  },
  COMPLETED: {
    label: 'Past',
    className: 'bg-slate-500/12 text-ink-muted',
  },
  CANCELLED: {
    label: 'Cancelled',
    className: 'bg-slate-500/12 text-ink-muted line-through',
  },
};

export function LeaveRecordsPanel({
  stylist,
  leaves,
  todayIso,
  busy = false,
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
    <div className="flex flex-col overflow-hidden rounded-2xl border border-rose-500/20 bg-surface shadow-[0_6px_22px_-8px_rgba(244,63,94,0.12)] lg:col-span-5">
      {/* Sleek Header */}
      <div className="flex items-center justify-between gap-2 border-b border-hairline/70 bg-gradient-to-r from-rose-500/[0.07] via-indigo-500/[0.04] to-transparent px-3.5 py-2.5 sm:px-5 sm:py-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-500/12 text-rose-700 dark:text-rose-300">
            <CalendarOff size={14} />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-xs font-extrabold text-ink sm:text-sm">
              Leave History ({leaves.length})
            </h2>
            <p className="hidden text-[11px] font-medium text-ink-muted sm:block">
              Scheduled &amp; past absences
            </p>
          </div>
        </div>

        <span className="shrink-0 rounded-full border border-hairline bg-canvas px-2 py-0.5 text-[10.5px] font-bold tabular-nums text-ink-secondary">
          {counts.activeUpcoming} upcoming
        </span>
      </div>

      <div className="space-y-2.5 p-3 sm:p-4">
        {/* Clean White-Pill Segmented Filter Bar */}
        <div
          role="tablist"
          aria-label="Filter leave records"
          className="grid h-[34px] grid-cols-4 items-center gap-0.5 rounded-xl border border-hairline bg-canvas p-0.5"
        >
          {tabs.map((t) => {
            const active = filter === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(t.key)}
                className={`flex h-full items-center justify-center gap-1 rounded-[9px] px-1 text-[10.5px] font-bold transition sm:text-[11px] ${
                  active
                    ? 'bg-surface text-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <span className="truncate">{t.label}</span>
                <span className="tabular-nums opacity-75">{t.count}</span>
              </button>
            );
          })}
        </div>

        {stylist.status !== 'ACTIVE' ? (
          <p className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
            Activate {stylist.name} first before recording new leave dates.
          </p>
        ) : null}

        {visibleItems.length === 0 ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-hairline/70 bg-canvas/60 px-3 py-3">
            <div className="flex min-w-0 items-center gap-2 text-xs font-medium text-ink-muted">
              <CalendarOff size={14} className="shrink-0 opacity-75" />
              <span className="truncate">
                {filter === 'ACTIVE_UPCOMING'
                  ? 'No upcoming time off scheduled'
                  : filter === 'PAST'
                    ? 'No past leave history'
                    : filter === 'CANCELLED'
                      ? 'No cancelled leaves'
                      : 'No leave records yet'}
              </span>
            </div>
            <span className="shrink-0 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
              All clear
            </span>
          </div>
        ) : (
          <div className="max-h-[430px] space-y-2 overflow-y-auto pr-0.5">
            {visibleItems.map(
              ({ leave: lv, temporalState, canCancel, canExtend }) => {
                const meta =
                  LEAVE_TYPE_META[lv.leaveType] || LEAVE_TYPE_META.OTHER;
                const statusStyle = TEMPORAL_BADGES[temporalState];
                const daysCount = computeLeaveDayCount(
                  lv.startDate,
                  lv.endDate,
                );
                const isMuted =
                  temporalState === 'CANCELLED' ||
                  temporalState === 'COMPLETED';
                const customReason =
                  lv.reason &&
                  lv.reason.trim().toLowerCase() !== meta.label.toLowerCase()
                    ? lv.reason.trim()
                    : '';

                const cardDepthClass =
                  temporalState === 'ACTIVE_TODAY'
                    ? 'border-rose-500/45 bg-gradient-to-br from-rose-500/[0.11] via-surface to-surface shadow-[0_4px_14px_-6px_rgba(244,63,94,0.22)]'
                    : isMuted
                      ? 'border-hairline/75 bg-canvas/60 opacity-75'
                      : LEAVE_CARD_DEPTH[lv.leaveType] || LEAVE_CARD_DEPTH.OTHER;

                const showStatusPill =
                  temporalState === 'ACTIVE_TODAY' ||
                  filter === 'ALL' ||
                  temporalState !== 'UPCOMING';

                return (
                  <div
                    key={lv.id}
                    className={`rounded-xl border px-3 py-2.5 transition ${cardDepthClass} ${
                      isMuted ? 'grayscale-[25%]' : ''
                    }`}
                  >
                    {/* Row 1: Date + Duration Pill on Left, Type & Status on Right */}
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="text-[13px] font-extrabold text-ink">
                          {lv.startDate === lv.endDate
                            ? formatShortDateLabel(lv.startDate)
                            : `${formatShortDateLabel(lv.startDate)} → ${formatShortDateLabel(
                                lv.endDate,
                              )}`}
                        </span>
                        <span className="shrink-0 rounded-md bg-canvas px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums text-ink-secondary">
                          {lv.isPartialDay && lv.startTime && lv.endTime ? (
                            <span className="inline-flex items-center gap-1">
                              <Clock size={10} />
                              {formatTimeCompact12h(lv.startTime)}–
                              {formatTimeCompact12h(lv.endTime)}
                            </span>
                          ) : (
                            `${daysCount}d`
                          )}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                        {showStatusPill ? (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${statusStyle.className}`}
                          >
                            {statusStyle.label}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {/* Row 2: Reason (Only When Provided) + Compact Right-Aligned Actions */}
                    {customReason || canCancel || temporalState === 'COMPLETED' ? (
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0 flex-1 text-[11px] font-medium text-ink-secondary">
                          {customReason ? (
                            <span className="line-clamp-1">{customReason}</span>
                          ) : temporalState === 'COMPLETED' ? (
                            <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-ink-muted">
                              <Lock size={10} /> Past record
                            </span>
                          ) : (
                            <span className="text-[10.5px] text-ink-muted">
                              {lv.isPartialDay ? 'Partial hours' : 'Full day off'}
                            </span>
                          )}
                        </div>

                        {canCancel ? (
                          <div className="flex shrink-0 items-center gap-1.5">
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
                              className="inline-flex h-7 items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/[0.08] px-2 text-[11px] font-bold text-rose-700 transition hover:bg-rose-500/15 disabled:opacity-50 dark:text-rose-300"
                            >
                              <XCircle size={11} /> Cancel
                            </button>
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    {lv.notes ? (
                      <p className="mt-1.5 rounded-lg border border-hairline/60 bg-surface/80 px-2.5 py-1 text-[10.5px] text-ink-muted">
                        Note: {lv.notes}
                      </p>
                    ) : null}
                  </div>
                );
              },
            )}
          </div>
        )}
      </div>
    </div>
  );
}
