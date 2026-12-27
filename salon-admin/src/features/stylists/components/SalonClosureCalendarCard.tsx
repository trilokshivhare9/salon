import {
  CalendarDays,
  CalendarX2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  RotateCcw,
  Sparkles,
  Users,
} from 'lucide-react';
import type { SalonClosureRecord } from '@/features/stylists/types';
import { formatShortDateLabel } from '@/features/stylists/utils/break-and-leave-helpers';
import type {
  SalonCalendarCell,
  SalonCalendarDayStatus,
} from '@/features/stylists/utils/salon-closure-helpers';
import { formatTimeCompact12h } from '@/features/stylists/utils/schedule-summary';
import type { ClosurePresetDraft } from '@/features/stylists/components/ScheduleClosureModal';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

interface SalonClosureCalendarCardProps {
  calYear: number;
  calMonth: number;
  selectedIso: string;
  todayIso: string;
  cells: SalonCalendarCell[];
  busy?: boolean;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onToday: () => void;
  onSelectDate: (isoDate: string) => void;
  onOpenCloseModal: (preset: ClosurePresetDraft) => void;
  onRequestReopen: (closure: SalonClosureRecord) => void;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const CELL_STYLES: Record<SalonCalendarDayStatus, string> = {
  OPEN: 'border-hairline/70 bg-surface text-ink hover:border-emerald-500/60 hover:bg-emerald-500/[0.06]',
  WEEKLY_OFF: 'border-hairline/50 bg-canvas/70 text-ink-muted',
  FULL_CLOSURE:
    'border-rose-500/45 bg-rose-500/14 text-rose-900 dark:text-rose-200',
  PARTIAL_CLOSURE:
    'border-amber-500/45 bg-amber-500/14 text-amber-900 dark:text-amber-200',
  FESTIVAL_OPEN:
    'border-violet-500/45 bg-violet-500/[0.10] text-violet-900 hover:bg-violet-500/15 dark:text-violet-200',
};

export function SalonClosureCalendarCard({
  calYear,
  calMonth,
  selectedIso,
  todayIso,
  cells,
  busy = false,
  onPrevMonth,
  onNextMonth,
  onToday,
  onSelectDate,
  onOpenCloseModal,
  onRequestReopen,
}: SalonClosureCalendarCardProps) {
  const selectedCell = cells.find((c) => c.isoDate === selectedIso) ?? null;

  const monthLabel = new Date(calYear, calMonth, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <Card className="p-3 sm:p-5 lg:col-span-7">
      {/* Calendar Header — Stacks cleanly on <sm so title never truncates to "Sto..." */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-400 sm:h-8 sm:w-8 sm:rounded-xl">
            <CalendarDays size={15} />
          </span>
          <h2 className="text-sm font-extrabold text-ink">
            Store Holiday Calendar
          </h2>
        </div>

        <div className="flex items-center justify-between gap-1 rounded-xl border border-hairline bg-canvas/70 px-1.5 py-1 sm:border-0 sm:bg-transparent sm:p-0">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onPrevMonth}
              aria-label="Previous month"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-hairline bg-surface text-ink hover:border-mintborder sm:h-8 sm:w-8 sm:rounded-xl sm:bg-canvas"
            >
              <ChevronLeft size={14} />
            </button>
            <span className="min-w-[116px] text-center text-xs font-extrabold text-ink sm:min-w-[120px] sm:text-sm">
              {monthLabel}
            </span>
            <button
              type="button"
              onClick={onNextMonth}
              aria-label="Next month"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-hairline bg-surface text-ink hover:border-mintborder sm:h-8 sm:w-8 sm:rounded-xl sm:bg-canvas"
            >
              <ChevronRight size={14} />
            </button>
          </div>
          <button
            type="button"
            onClick={onToday}
            className="rounded-lg border border-hairline bg-surface px-2.5 py-1 text-[10.5px] font-bold text-ink-secondary hover:text-ink sm:ml-1 sm:bg-canvas"
          >
            Today
          </button>
        </div>
      </div>

      {/* Crisp Color Legend */}
      <div className="no-scrollbar mt-2.5 flex items-center gap-3 overflow-x-auto text-[10px] font-bold text-ink-secondary sm:flex-wrap sm:text-[10.5px]">
        <span className="inline-flex shrink-0 items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          Open
        </span>
        <span className="inline-flex shrink-0 items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-rose-500" />
          Store Closed
        </span>
        <span className="inline-flex shrink-0 items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-amber-500" />
          Partial Close
        </span>
        <span className="inline-flex shrink-0 items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-violet-500" />
          Festival
        </span>
        <span className="inline-flex shrink-0 items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-slate-400" />
          Weekly Off
        </span>
      </div>

      {/* Grid */}
      <div className="mt-2.5 grid grid-cols-7 gap-1 sm:gap-1.5">
        {WEEKDAYS.map((wd) => (
          <div
            key={wd}
            className="pb-1 text-center text-[10px] font-extrabold uppercase tracking-wider text-ink-muted"
          >
            {wd}
          </div>
        ))}

        {cells.map((cell, idx) => {
          if (!cell.isoDate || cell.dayNumber === null) {
            return <div key={`blank-${idx}`} className="h-11 sm:min-h-[58px]" />;
          }

          const selected = cell.isoDate === selectedIso;
          const dotColor =
            cell.status === 'FULL_CLOSURE'
              ? 'bg-rose-500'
              : cell.status === 'PARTIAL_CLOSURE'
                ? 'bg-amber-500'
                : cell.status === 'FESTIVAL_OPEN'
                  ? 'bg-violet-500'
                  : cell.status === 'WEEKLY_OFF'
                    ? 'bg-slate-400/70'
                    : 'bg-emerald-500';

          const desktopTag =
            cell.status === 'FULL_CLOSURE'
              ? 'Closed'
              : cell.status === 'PARTIAL_CLOSURE'
                ? cell.closures[0]?.startTime
                  ? `${formatTimeCompact12h(cell.closures[0].startTime).replace(' ', '')}`
                  : 'Half Day'
                : cell.status === 'FESTIVAL_OPEN'
                  ? 'Festival'
                  : cell.status === 'WEEKLY_OFF'
                    ? 'Off'
                    : cell.staffLeaves.length > 0
                      ? `${cell.staffLeaves.length} off`
                      : '';

          const tooltipText =
            cell.closures.length > 0
              ? cell.closures.map((c) => c.reason || c.closureType).join(' · ')
              : cell.festivals.length > 0
                ? cell.festivals.map((f) => f.name).join(' · ')
                : cell.staffLeaves.length > 0
                  ? `Stylists off: ${cell.staffLeaves.map((l) => l.stylistName).join(', ')}`
                  : undefined;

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
              } ${cell.isPast && cell.status === 'OPEN' ? 'opacity-65' : ''}`}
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

              {/* Mobile dots */}
              <div className="flex items-center gap-0.5 sm:hidden">
                <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
                {cell.status === 'OPEN' && cell.staffLeaves.length > 0 ? (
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

      {/* Selected Date Inspector */}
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
                {selectedCell.status === 'FULL_CLOSURE'
                  ? `Store Closed · ${selectedCell.closures[0]?.reason || 'Holiday'}`
                  : selectedCell.status === 'WEEKLY_OFF'
                    ? 'Regular weekly salon off day (bookings closed)'
                    : selectedCell.status === 'PARTIAL_CLOSURE'
                      ? `Partial closure scheduled · Open hours ${formatTimeCompact12h(
                          selectedCell.shiftStart || '09:00',
                        )}–${formatTimeCompact12h(selectedCell.shiftEnd || '19:00')}`
                      : selectedCell.isPast
                        ? 'Past open day'
                        : `Store Open · ${formatTimeCompact12h(
                            selectedCell.shiftStart || '09:00',
                          )} – ${formatTimeCompact12h(selectedCell.shiftEnd || '19:00')}`}
              </div>
            </div>

            {selectedCell.status === 'WEEKLY_OFF' ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-ink-muted">
                <Lock size={11} /> Weekly Off
              </span>
            ) : !selectedCell.isPast &&
              (selectedCell.status === 'OPEN' ||
                selectedCell.status === 'FESTIVAL_OPEN' ||
                selectedCell.status === 'PARTIAL_CLOSURE') ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {selectedCell.status !== 'PARTIAL_CLOSURE' ? (
                  <Button
                    size="sm"
                    onClick={() =>
                      onOpenCloseModal({
                        type:
                          selectedCell.festivals.length > 0
                            ? 'FESTIVAL'
                            : 'HOLIDAY',
                        startDate: selectedCell.isoDate!,
                        endDate: selectedCell.isoDate!,
                        reason:
                          selectedCell.festivals[0]?.name || 'Store Holiday',
                      })
                    }
                  >
                    <CalendarX2 size={12} /> Close Day
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    onOpenCloseModal({
                      type: 'EMERGENCY_CLOSURE',
                      startDate: selectedCell.isoDate!,
                      endDate: selectedCell.isoDate!,
                      reason: 'Partial Store Closure',
                      isPartialDay: true,
                    })
                  }
                >
                  <Clock size={12} /> Partial Close
                </Button>
              </div>
            ) : null}
          </div>

          {/* Festival indicator if date is an unclosed festival */}
          {selectedCell.festivals.length > 0 &&
          selectedCell.status !== 'FULL_CLOSURE' ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-violet-500/35 bg-violet-500/10 px-2.5 py-2 text-[11px]">
              <div className="flex items-center gap-1.5 font-bold text-violet-900 dark:text-violet-200">
                <Sparkles size={12} className="shrink-0 text-violet-600" />
                <span>
                  Festival: {selectedCell.festivals.map((f) => f.name).join(', ')}
                </span>
              </div>
              {!selectedCell.isPast && selectedCell.status !== 'WEEKLY_OFF' ? (
                <button
                  type="button"
                  onClick={() =>
                    onOpenCloseModal({
                      type: 'FESTIVAL',
                      startDate: selectedCell.isoDate!,
                      endDate: selectedCell.isoDate!,
                      reason: selectedCell.festivals[0].name,
                    })
                  }
                  className="shrink-0 rounded-lg bg-violet-600 px-2 py-0.5 text-[10.5px] font-bold text-white hover:bg-violet-700"
                >
                  Close for Festival
                </button>
              ) : null}
            </div>
          ) : null}

          {/* Stylist leaves notice on open date */}
          {selectedCell.staffLeaves.length > 0 &&
          selectedCell.status !== 'FULL_CLOSURE' &&
          selectedCell.status !== 'WEEKLY_OFF' ? (
            <div className="flex items-start gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-900 dark:text-amber-200">
              <Users size={12} className="mt-0.5 shrink-0 text-amber-600" />
              <span>
                Team off today:{' '}
                {selectedCell.staffLeaves.map((l) => l.stylistName).join(', ')}
              </span>
            </div>
          ) : null}

          {/* Active Closures on Selected Date */}
          {selectedCell.closures.length > 0 ? (
            <div className="space-y-1.5 border-t border-hairline/70 pt-2">
              {selectedCell.closures.map((c) => {
                const isPastClosure =
                  String(c.endDate || c.startDate).slice(0, 10) < todayIso;
                return (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-hairline bg-surface px-2.5 py-2"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-extrabold text-ink">
                        {c.reason || c.closureType}
                      </div>
                      <div className="text-[11px] font-medium text-ink-muted">
                        {c.isPartialDay && c.startTime && c.endTime
                          ? `Partial: ${formatTimeCompact12h(
                              c.startTime,
                            )} – ${formatTimeCompact12h(c.endTime)}`
                          : 'Full Day Closure'}
                      </div>
                    </div>
                    {!isPastClosure ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onRequestReopen(c)}
                        className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-hairline bg-canvas px-2 text-[10.5px] font-bold text-ink hover:border-emerald-500/50 hover:text-emerald-700"
                      >
                        <RotateCcw size={11} /> Reopen
                      </button>
                    ) : (
                      <span className="text-[10.5px] font-semibold text-ink-muted">
                        Past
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
