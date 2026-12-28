import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import type {
  SalonCalendarCell,
  SalonCalendarDayStatus,
} from '@/features/stylists/utils/salon-closure-helpers';
import { formatTimeCompact12h } from '@/features/stylists/utils/schedule-summary';
import type { ClosurePresetDraft } from '@/features/stylists/components/ScheduleClosureModal';

interface SalonClosureCalendarCardProps {
  calYear: number;
  calMonth: number;
  selectedIso: string;
  cells: SalonCalendarCell[];
  busy?: boolean;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onToday: () => void;
  onSelectDate: (isoDate: string) => void;
  onOpenCloseModal: (preset: ClosurePresetDraft) => void;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const CELL_STYLES: Record<SalonCalendarDayStatus, string> = {
  OPEN: 'border-transparent bg-transparent text-ink hover:bg-emerald-500/[0.10]',
  WEEKLY_OFF: 'border-transparent bg-canvas/70 text-ink-muted/75',
  FULL_CLOSURE:
    'border-rose-500/40 bg-rose-500/14 text-rose-800 dark:text-rose-200',
  PARTIAL_CLOSURE:
    'border-amber-500/40 bg-amber-500/14 text-amber-800 dark:text-amber-200',
  FESTIVAL_OPEN:
    'border-violet-500/40 bg-violet-500/[0.10] text-violet-800 hover:bg-violet-500/15 dark:text-violet-200',
};

export function SalonClosureCalendarCard({
  calYear,
  calMonth,
  selectedIso,
  cells,
  busy = false,
  onPrevMonth,
  onNextMonth,
  onToday,
  onSelectDate,
  onOpenCloseModal,
}: SalonClosureCalendarCardProps) {
  const monthLabel = new Date(calYear, calMonth, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="overflow-hidden rounded-2xl border border-rose-500/20 bg-surface shadow-[0_6px_22px_-8px_rgba(244,63,94,0.14)] lg:col-span-7">
      {/* Header Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-hairline/70 bg-gradient-to-r from-rose-500/[0.08] via-violet-500/[0.04] to-transparent px-3.5 py-2.5 sm:px-5 sm:py-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-500/15 text-rose-700 dark:text-rose-300">
            <CalendarDays size={14} />
          </span>
          <h2 className="truncate text-xs font-extrabold text-ink sm:text-sm">
            Store Holiday Calendar
          </h2>
        </div>

        <button
          type="button"
          onClick={onToday}
          className="rounded-lg border border-hairline bg-surface px-2.5 py-1 text-[11px] font-bold text-ink-secondary transition hover:border-mintborder hover:text-ink"
        >
          Today
        </button>
      </div>

      <div className="space-y-3 p-3 sm:p-4">
        {/* Month Switcher + Evenly Distributed Legend */}
        <div className="flex flex-col gap-2 border-b border-hairline/60 pb-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center justify-between gap-1 sm:justify-start">
            <button
              type="button"
              onClick={onPrevMonth}
              aria-label="Previous month"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-hairline bg-canvas text-ink transition hover:border-mintborder sm:h-8 sm:w-8"
            >
              <ChevronLeft size={14} />
            </button>
            <span className="min-w-[124px] text-center text-xs font-extrabold text-ink sm:min-w-[134px] sm:text-sm">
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

          <div className="flex w-full flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[10px] font-bold text-ink-secondary sm:w-auto sm:justify-end sm:gap-x-3 sm:text-[10.5px]">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Open
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-rose-500" />
              Closed
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              Partial
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-violet-500" />
              Festival
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-slate-400" />
              Off
            </span>
          </div>
        </div>

        {/* De-Cluttered 7-Column Calendar Grid */}
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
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
              return <div key={`blank-${idx}`} className="h-9 sm:min-h-[50px]" />;
            }

            const selected = cell.isoDate === selectedIso;
            const canQuickClose =
              !busy &&
              !cell.isPast &&
              (cell.status === 'OPEN' ||
                cell.status === 'FESTIVAL_OPEN' ||
                cell.status === 'PARTIAL_CLOSURE');

            const dotColor =
              cell.status === 'FULL_CLOSURE'
                ? 'bg-rose-500'
                : cell.status === 'PARTIAL_CLOSURE'
                  ? 'bg-amber-500'
                  : cell.status === 'FESTIVAL_OPEN'
                    ? 'bg-violet-500'
                    : cell.status === 'OPEN' && !cell.isPast
                      ? 'bg-emerald-500'
                      : 'bg-transparent';

            const desktopTag =
              cell.status === 'FULL_CLOSURE'
                ? 'Closed'
                : cell.status === 'PARTIAL_CLOSURE'
                  ? cell.closures[0]?.startTime
                    ? formatTimeCompact12h(cell.closures[0].startTime).replace(
                        ' ',
                        '',
                      )
                    : 'Partial'
                  : cell.status === 'FESTIVAL_OPEN'
                    ? 'Festival'
                    : cell.staffLeaves.length > 0
                      ? `${cell.staffLeaves.length} off`
                      : '';

            const tooltipText =
              cell.closures.length > 0
                ? cell.closures
                    .map((c) => c.reason || c.closureType)
                    .join(' · ')
                : cell.festivals.length > 0
                  ? `${cell.festivals.map((f) => f.name).join(' · ')}${
                      canQuickClose ? ' · Click to close store' : ''
                    }`
                  : canQuickClose
                    ? 'Click to close store on this date'
                    : undefined;

            const ringStyle = cell.isToday
              ? 'ring-1.5 ring-emerald-500 bg-emerald-500/[0.06] text-emerald-700 dark:text-emerald-300'
              : selected && cell.status !== 'FULL_CLOSURE'
                ? 'ring-1.5 ring-brand/60'
                : '';

            return (
              <button
                key={cell.isoDate}
                type="button"
                title={tooltipText}
                onClick={() => {
                  onSelectDate(cell.isoDate!);
                  if (canQuickClose) {
                    onOpenCloseModal({
                      type:
                        cell.festivals.length > 0 ? 'FESTIVAL' : 'HOLIDAY',
                      startDate: cell.isoDate!,
                      endDate: cell.isoDate!,
                      reason: cell.festivals[0]?.name || '',
                    });
                  }
                }}
                className={`flex h-9 flex-col items-center justify-center gap-0.5 rounded-xl border px-1 transition sm:h-auto sm:min-h-[50px] sm:items-stretch sm:justify-between sm:p-1.5 ${
                  CELL_STYLES[cell.status]
                } ${ringStyle} ${
                  cell.isPast && cell.status === 'OPEN'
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

                {(dotColor !== 'bg-transparent' ||
                  (cell.status === 'OPEN' && cell.staffLeaves.length > 0)) ? (
                  <div className="flex items-center gap-0.5 sm:hidden">
                    {dotColor !== 'bg-transparent' ? (
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${dotColor}`}
                      />
                    ) : null}
                    {cell.status === 'OPEN' && cell.staffLeaves.length > 0 ? (
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                    ) : null}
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
