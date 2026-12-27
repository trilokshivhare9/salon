import {
  Building2,
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  Plus,
  XCircle,
} from 'lucide-react';
import type {
  SalonDayWorkingHour,
  StylistDayWorkingHour,
  StylistLeaveRecord,
  StylistProfileRecord,
} from '@/features/stylists/types';
import {
  canCancelOrExtendLeave,
  formatShortDateLabel,
  LEAVE_TYPE_META,
  type CalendarDayStatus,
  type LeaveCalendarCell,
} from '@/features/stylists/utils/break-and-leave-helpers';
import { formatTimeCompact12h } from '@/features/stylists/utils/schedule-summary';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

interface LeaveCalendarCardProps {
  stylist: StylistProfileRecord;
  stylistHours: StylistDayWorkingHour[];
  salonHours: SalonDayWorkingHour[];
  calYear: number;
  calMonth: number;
  selectedIso: string;
  todayIso: string;
  calendarCells: LeaveCalendarCell[];
  busy?: boolean;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onToday: () => void;
  onSelectDate: (isoDate: string) => void;
  onMarkLeaveDate: (isoDate: string, partial?: boolean) => void;
  onExtendLeave: (leave: StylistLeaveRecord) => void;
  onRequestCancelLeave: (leave: StylistLeaveRecord) => void;
  onOpenSalonHours: () => void;
}

const WEEKDAY_HEADERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const CELL_STYLES: Record<CalendarDayStatus, string> = {
  WORKING:
    'border-hairline/70 bg-surface text-ink hover:border-emerald-500/60 hover:bg-emerald-500/[0.06]',
  WEEKLY_OFF:
    'border-hairline/50 bg-canvas/70 text-ink-muted hover:border-hairline',
  SALON_CLOSED: 'border-hairline/50 bg-canvas/55 text-ink-muted/70',
  HOLIDAY_CLOSURE:
    'border-violet-500/35 bg-violet-500/12 text-violet-800 dark:text-violet-200',
  ON_LEAVE:
    'border-rose-500/45 bg-rose-500/14 text-rose-900 dark:text-rose-200',
  PARTIAL_LEAVE:
    'border-amber-500/45 bg-amber-500/14 text-amber-900 dark:text-amber-200',
};

function getDayShiftLabel(
  isoDate: string,
  stylistHours: StylistDayWorkingHour[],
  salonHours: SalonDayWorkingHour[],
): string | null {
  const dt = new Date(`${isoDate}T00:00:00`);
  const enums = [
    'SUNDAY',
    'MONDAY',
    'TUESDAY',
    'WEDNESDAY',
    'THURSDAY',
    'FRIDAY',
    'SATURDAY',
  ] as const;
  const dow = enums[dt.getDay()];
  const stShift = stylistHours.find((h) => h.dayOfWeek === dow);
  if (stShift && stShift.isWorking && !stShift.salonIsClosed) {
    return `Shift: ${formatTimeCompact12h(stShift.startTime)} – ${formatTimeCompact12h(stShift.endTime)}`;
  }
  const slShift = salonHours.find((h) => h.dayOfWeek === dow);
  if (slShift && !slShift.isClosed) {
    return `Shift: ${formatTimeCompact12h(slShift.startTime)} – ${formatTimeCompact12h(slShift.endTime)}`;
  }
  return null;
}

export function LeaveCalendarCard({
  stylist,
  stylistHours,
  salonHours,
  calYear,
  calMonth,
  selectedIso,
  todayIso,
  calendarCells,
  busy = false,
  onPrevMonth,
  onNextMonth,
  onToday,
  onSelectDate,
  onMarkLeaveDate,
  onExtendLeave,
  onRequestCancelLeave,
  onOpenSalonHours,
}: LeaveCalendarCardProps) {
  const selectedCell =
    calendarCells.find((c) => c.isoDate === selectedIso) ?? null;

  const monthLabel = new Date(calYear, calMonth, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });

  const shiftLabel = selectedCell?.isoDate
    ? getDayShiftLabel(selectedCell.isoDate, stylistHours, salonHours)
    : null;

  return (
    <Card className="p-3 sm:p-5 lg:col-span-7">
      {/* Month Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 sm:h-8 sm:w-8 sm:rounded-xl">
            <CalendarDays size={15} />
          </span>
          <h2 className="truncate text-sm font-extrabold text-ink">
            Leave Calendar
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onPrevMonth}
            aria-label="Previous month"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-hairline bg-canvas text-ink hover:border-mintborder sm:h-8 sm:w-8 sm:rounded-xl"
          >
            <ChevronLeft size={14} />
          </button>
          <span className="min-w-[96px] text-center text-xs font-extrabold text-ink sm:min-w-[118px] sm:text-sm">
            {monthLabel}
          </span>
          <button
            type="button"
            onClick={onNextMonth}
            aria-label="Next month"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-hairline bg-canvas text-ink hover:border-mintborder sm:h-8 sm:w-8 sm:rounded-xl"
          >
            <ChevronRight size={14} />
          </button>
          <button
            type="button"
            onClick={onToday}
            className="ml-0.5 rounded-lg border border-hairline bg-canvas px-2 py-1 text-[10.5px] font-bold text-ink-secondary hover:text-ink"
          >
            Today
          </button>
        </div>
      </div>

      {/* 1-Line Color Legend */}
      <div className="no-scrollbar mt-2.5 flex items-center gap-3 overflow-x-auto text-[10px] font-bold text-ink-secondary sm:flex-wrap sm:text-[10.5px]">
        <span className="inline-flex shrink-0 items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          Working
        </span>
        <span className="inline-flex shrink-0 items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-rose-500" />
          On Leave
        </span>
        <span className="inline-flex shrink-0 items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-amber-500" />
          Partial Hours
        </span>
        <span className="inline-flex shrink-0 items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-violet-500" />
          Holiday
        </span>
        <span className="inline-flex shrink-0 items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-slate-400" />
          Off / Closed
        </span>
      </div>

      {/* Calendar Grid */}
      <div className="mt-2.5 grid grid-cols-7 gap-1 sm:gap-1.5">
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
            return <div key={`blank-${idx}`} className="h-11 sm:min-h-[58px]" />;
          }

          const selected = cell.isoDate === selectedIso;
          const dotColor =
            cell.status === 'ON_LEAVE'
              ? 'bg-rose-500'
              : cell.status === 'PARTIAL_LEAVE'
                ? 'bg-amber-500'
                : cell.status === 'HOLIDAY_CLOSURE'
                  ? 'bg-violet-500'
                  : cell.status === 'WORKING'
                    ? 'bg-emerald-500'
                    : 'bg-slate-400/70';

          const desktopTag =
            cell.status === 'ON_LEAVE'
              ? 'On Leave'
              : cell.status === 'PARTIAL_LEAVE'
                ? cell.leaveRecords.length > 1
                  ? `${cell.leaveRecords.length} Partial`
                  : cell.leaveRecord?.startTime && cell.leaveRecord?.endTime
                    ? `${formatTimeCompact12h(cell.leaveRecord.startTime).replace(' ', '')}`
                    : 'Partial'
                : cell.status === 'HOLIDAY_CLOSURE'
                  ? 'Holiday'
                  : cell.status === 'SALON_CLOSED'
                    ? 'Closed'
                    : cell.status === 'WEEKLY_OFF'
                      ? 'Off'
                      : '';

          const tooltipText =
            cell.leaveRecords.length > 0
              ? cell.leaveRecords
                  .map((l) => l.reason || LEAVE_TYPE_META[l.leaveType]?.label || 'Leave')
                  .join(' · ')
              : cell.closureRecord?.reason || undefined;

          return (
            <button
              key={cell.isoDate}
              type="button"
              title={tooltipText}
              onClick={() => onSelectDate(cell.isoDate!)}
              className={`flex h-11 flex-col items-center justify-center gap-1 rounded-xl border px-1 py-1 transition sm:h-auto sm:min-h-[58px] sm:items-stretch sm:justify-between sm:p-2 ${
                CELL_STYLES[cell.status]
              } ${
                selected
                  ? 'ring-2 ring-brand ring-offset-1 ring-offset-surface'
                  : cell.isToday
                    ? 'ring-1 ring-emerald-500/70'
                    : ''
              } ${cell.isPast && cell.status === 'WORKING' ? 'opacity-65' : ''}`}
            >
              <div className="flex items-center justify-center sm:justify-between">
                <span
                  className={`text-xs font-extrabold tabular-nums leading-none ${
                    cell.isToday ? 'underline decoration-2 underline-offset-2' : ''
                  }`}
                >
                  {cell.dayNumber}
                </span>
                <span className={`hidden h-2 w-2 rounded-full sm:block ${dotColor}`} />
              </div>

              {/* Mobile dot cleanly centered under date number */}
              <div className="flex items-center gap-0.5 sm:hidden">
                <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
                {cell.leaveRecords.length > 1 ? (
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                ) : null}
              </div>

              <div className="hidden truncate text-[9.5px] font-bold sm:block">
                {desktopTag}
              </div>
            </button>
          );
        })}
      </div>

      {/* Interactive Selected Date Inspector */}
      {selectedCell && selectedCell.isoDate ? (
        <div className="mt-3 space-y-2.5 rounded-2xl border border-hairline bg-canvas p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-ink">
                <span>{formatShortDateLabel(selectedCell.isoDate)}</span>
                {selectedCell.isToday ? (
                  <span className="rounded-full bg-brand/15 px-2 py-0.5 text-[10px] font-bold text-brand">
                    Today
                  </span>
                ) : null}
              </div>
              <div className="mt-0.5 text-[11px] font-medium text-ink-secondary">
                {selectedCell.status === 'HOLIDAY_CLOSURE'
                  ? `Salon Holiday · ${selectedCell.closureRecord?.reason || 'Store Closed'}`
                  : selectedCell.status === 'SALON_CLOSED'
                    ? 'Whole salon is closed on this weekday'
                    : selectedCell.status === 'WEEKLY_OFF'
                      ? `${stylist.name} has a scheduled weekly off day`
                      : selectedCell.leaveRecords.length > 0
                        ? `${selectedCell.leaveRecords.length} leave entry${
                            selectedCell.leaveRecords.length > 1 ? 'ies' : ''
                          } on this date${shiftLabel ? ` · ${shiftLabel}` : ''}`
                        : selectedCell.isPast
                          ? 'Past working day'
                          : shiftLabel || 'Scheduled working day'}
              </div>
            </div>

            {selectedCell.status === 'SALON_CLOSED' ||
            selectedCell.status === 'HOLIDAY_CLOSURE' ? (
              <button
                type="button"
                onClick={onOpenSalonHours}
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-hairline bg-surface px-2.5 text-[11px] font-bold text-ink-secondary hover:border-mintborder hover:text-ink"
              >
                <Building2 size={11} /> Store Holidays
              </button>
            ) : stylist.status === 'ACTIVE' &&
              !selectedCell.isPast &&
              (selectedCell.status === 'WORKING' ||
                selectedCell.status === 'PARTIAL_LEAVE') ? (
              <div className="flex items-center gap-1.5">
                {selectedCell.status === 'WORKING' ? (
                  <Button
                    size="sm"
                    onClick={() => onMarkLeaveDate(selectedCell.isoDate!, false)}
                  >
                    <Plus size={13} /> Mark Leave
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => onMarkLeaveDate(selectedCell.isoDate!, true)}
                >
                  <Clock size={12} /> Partial Off
                </Button>
              </div>
            ) : null}
          </div>

          {/* Active Leave(s) on Selected Date */}
          {selectedCell.leaveRecords.length > 0 ? (
            <div className="space-y-1.5 border-t border-hairline/70 pt-2">
              {selectedCell.leaveRecords.map((lv) => {
                const meta = LEAVE_TYPE_META[lv.leaveType] || LEAVE_TYPE_META.OTHER;
                const { canCancel, canExtend } = canCancelOrExtendLeave(
                  lv,
                  todayIso,
                );

                return (
                  <div
                    key={lv.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline bg-surface px-2.5 py-2"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                        <span className="text-[11px] font-bold text-ink">
                          {lv.isPartialDay && lv.startTime && lv.endTime
                            ? `${formatTimeCompact12h(lv.startTime)} – ${formatTimeCompact12h(lv.endTime)}`
                            : 'Full Day'}
                        </span>
                      </div>
                      {lv.reason ? (
                        <div className="mt-0.5 truncate text-[11px] text-ink-muted">
                          {lv.reason}
                        </div>
                      ) : null}
                    </div>

                    {canCancel ? (
                      <div className="flex items-center gap-1.5">
                        {canExtend ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onExtendLeave(lv)}
                            className="inline-flex h-7 items-center gap-1 rounded-lg border border-hairline bg-canvas px-2 text-[10.5px] font-bold text-ink hover:border-mintborder"
                          >
                            <CalendarPlus size={11} /> Extend
                          </button>
                        ) : null}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onRequestCancelLeave(lv)}
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2 text-[10.5px] font-bold text-rose-700 hover:bg-rose-500/20 dark:text-rose-300"
                        >
                          <XCircle size={11} /> Cancel
                        </button>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-ink-muted">
                        <Lock size={10} /> Past
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
