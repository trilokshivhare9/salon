import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import type { StylistProfileRecord } from '@/features/stylists/types';
import {
  LEAVE_TYPE_META,
  type CalendarDayStatus,
  type LeaveCalendarCell,
} from '@/features/stylists/utils/break-and-leave-helpers';
import { formatTimeCompact12h } from '@/features/stylists/utils/schedule-summary';

interface LeaveCalendarCardProps {
  stylist: StylistProfileRecord;
  calYear: number;
  calMonth: number;
  selectedIso: string;
  calendarCells: LeaveCalendarCell[];
  busy?: boolean;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onToday: () => void;
  onSelectDate: (isoDate: string) => void;
  onMarkLeaveDate: (isoDate: string, partial?: boolean) => void;
}

const WEEKDAY_HEADERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const CELL_STYLES: Record<CalendarDayStatus, string> = {
  WORKING:
    'border-transparent bg-transparent text-ink hover:bg-emerald-500/[0.10]',
  WEEKLY_OFF:
    'border-transparent bg-canvas/70 text-ink-muted/75 hover:bg-canvas',
  SALON_CLOSED: 'border-transparent bg-canvas/55 text-ink-muted/60',
  HOLIDAY_CLOSURE:
    'border-violet-500/35 bg-violet-500/12 text-violet-800 dark:text-violet-200',
  ON_LEAVE:
    'border-rose-500/40 bg-rose-500/14 text-rose-700 dark:text-rose-200',
  PARTIAL_LEAVE:
    'border-amber-500/40 bg-amber-500/14 text-amber-800 dark:text-amber-200',
};

export function LeaveCalendarCard({
  stylist,
  calYear,
  calMonth,
  selectedIso,
  calendarCells,
  busy = false,
  onPrevMonth,
  onNextMonth,
  onToday,
  onSelectDate,
  onMarkLeaveDate,
}: LeaveCalendarCardProps) {
  const monthLabel = new Date(calYear, calMonth, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="overflow-hidden rounded-2xl border border-indigo-500/25 bg-surface shadow-[0_6px_22px_-8px_rgba(99,102,241,0.16)] lg:col-span-7">
      {/* Row 1: Clean Title + Single Primary Mark Leave CTA */}
      <div className="flex items-center justify-between gap-2 border-b border-hairline/70 bg-gradient-to-r from-indigo-500/[0.08] via-sky-500/[0.04] to-transparent px-3.5 py-2.5 sm:px-5 sm:py-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
            <CalendarDays size={14} />
          </span>
          <h2 className="truncate text-xs font-extrabold text-ink sm:text-sm">
            Leave Calendar
          </h2>
        </div>

        <button
          type="button"
          disabled={stylist.status !== 'ACTIVE' || busy}
          onClick={() => onMarkLeaveDate(selectedIso, false)}
          className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-brand px-2.5 text-xs font-bold text-white shadow-2xs transition hover:opacity-95 disabled:opacity-50"
        >
          <Plus size={13} strokeWidth={2.5} />
          <span>Mark Leave</span>
        </button>
      </div>

      <div className="space-y-3 p-3 sm:p-4">
        {/* Month Switcher + Wrapped Clean Legend */}
        <div className="flex flex-col gap-2 border-b border-hairline/60 pb-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center justify-between gap-1.5 sm:justify-start">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onPrevMonth}
                aria-label="Previous month"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-hairline bg-canvas text-ink transition hover:border-mintborder sm:h-8 sm:w-8"
              >
                <ChevronLeft size={14} />
              </button>
              <span className="min-w-[118px] text-center text-xs font-extrabold text-ink sm:min-w-[130px] sm:text-sm">
                {monthLabel}
              </span>
              <button
                type="button"
                onClick={onNextMonth}
                aria-label="Next month"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-hairline bg-canvas text-ink transition hover:border-mintborder sm:h-8 sm:w-8"
              >
                <ChevronRight size={14} />
              </button>
            </div>

            <button
              type="button"
              onClick={onToday}
              className="rounded-lg border border-hairline bg-canvas px-2.5 py-1 text-[11px] font-bold text-ink-secondary transition hover:border-mintborder hover:text-ink"
            >
              Today
            </button>
          </div>

          <div className="flex w-full flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[10px] font-bold text-ink-secondary sm:w-auto sm:justify-end sm:gap-x-3 sm:text-[10.5px]">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Working
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-rose-500" />
              Leave
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              Partial
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-violet-500" />
              Holiday
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-slate-400" />
              Off
            </span>
          </div>
        </div>

        {/* Clean De-Cluttered 7-Column Calendar Grid */}
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {WEEKDAY_HEADERS.map((wd) => (
            <div
              key={wd}
              className="pb-1 text-center text-[10px] font-extrabold uppercase tracking-wider text-ink-muted"
            >
              {wd}
            </div>
          ))}

          {calendarCells.map((cell, idx) => {
            if (!cell.isoDate || cell.dayNumber === null) {
              return <div key={`blank-${idx}`} className="h-9 sm:min-h-[48px]" />;
            }

            const selected = cell.isoDate === selectedIso;
            const canQuickApply =
              stylist.status === 'ACTIVE' &&
              !busy &&
              !cell.isPast &&
              (cell.status === 'WORKING' || cell.status === 'PARTIAL_LEAVE');

            const dotColor =
              cell.status === 'ON_LEAVE'
                ? 'bg-rose-500'
                : cell.status === 'PARTIAL_LEAVE'
                  ? 'bg-amber-500'
                  : cell.status === 'HOLIDAY_CLOSURE'
                    ? 'bg-violet-500'
                    : cell.status === 'WORKING' && !cell.isPast
                      ? 'bg-emerald-500'
                      : 'bg-transparent';

            const desktopTag =
              cell.status === 'ON_LEAVE'
                ? 'Leave'
                : cell.status === 'PARTIAL_LEAVE'
                  ? cell.leaveRecords.length > 1
                    ? `${cell.leaveRecords.length} Partial`
                    : cell.leaveRecord?.startTime
                      ? formatTimeCompact12h(cell.leaveRecord.startTime).replace(
                          ' ',
                          '',
                        )
                      : 'Partial'
                  : cell.status === 'HOLIDAY_CLOSURE'
                    ? 'Holiday'
                    : '';

            const tooltipText =
              cell.leaveRecords.length > 0
                ? cell.leaveRecords
                    .map(
                      (l) =>
                        l.reason || LEAVE_TYPE_META[l.leaveType]?.label || 'Leave',
                    )
                    .join(' · ')
                : cell.closureRecord?.reason ||
                  (canQuickApply ? 'Tap to mark leave on this date' : undefined);

            const ringStyle = cell.isToday
              ? 'ring-1.5 ring-emerald-500 bg-emerald-500/[0.06] text-emerald-700 dark:text-emerald-300'
              : selected && cell.status !== 'ON_LEAVE'
                ? 'ring-1.5 ring-brand/60'
                : '';

            return (
              <button
                key={cell.isoDate}
                type="button"
                title={tooltipText}
                onClick={() => {
                  onSelectDate(cell.isoDate!);
                  if (canQuickApply) {
                    onMarkLeaveDate(cell.isoDate!, false);
                  }
                }}
                className={`flex h-9 flex-col items-center justify-center gap-0.5 rounded-xl border px-1 transition sm:h-auto sm:min-h-[48px] sm:items-stretch sm:justify-between sm:p-1.5 ${
                  CELL_STYLES[cell.status]
                } ${ringStyle} ${
                  cell.isPast && cell.status === 'WORKING'
                    ? 'text-ink-muted/55'
                    : ''
                }`}
              >
                <div className="flex items-center justify-center sm:justify-between">
                  <span className="text-xs font-extrabold tabular-nums leading-none">
                    {cell.dayNumber}
                  </span>
                  {dotColor !== 'bg-transparent' ? (
                    <span
                      className={`hidden h-1.5 w-1.5 rounded-full sm:block ${dotColor}`}
                    />
                  ) : null}
                </div>

                {/* Mobile dot cleanly shown only for active states */}
                {dotColor !== 'bg-transparent' ? (
                  <div className="flex items-center gap-0.5 sm:hidden">
                    <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
                  </div>
                ) : null}

                {desktopTag ? (
                  <div className="hidden truncate text-[9.5px] font-bold sm:block">
                    {desktopTag}
                  </div>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
