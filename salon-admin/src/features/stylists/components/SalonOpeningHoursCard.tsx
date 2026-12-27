import { useEffect, useMemo, useState } from 'react';
import { Clock, Loader2, Pencil, Zap } from 'lucide-react';
import type { DayOfWeek, SalonDayWorkingHour } from '@/features/stylists/types';
import { build15MinTimeOptions } from '@/features/stylists/utils/break-and-leave-helpers';
import {
  formatTimeCompact12h,
  toMinutes,
} from '@/features/stylists/utils/schedule-summary';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ShiftTimeRangeSelects } from '@/features/stylists/components/StylistWorkingHoursTab';

interface SalonOpeningHoursCardProps {
  draftHours: SalonDayWorkingHour[];
  loading?: boolean;
  saving?: boolean;
  dirty?: boolean;
  error?: string;
  onChangeHours: (next: SalonDayWorkingHour[]) => void;
  onSave: () => Promise<void>;
}

const DAY_LABELS: Record<DayOfWeek, string> = {
  MONDAY: 'Monday',
  TUESDAY: 'Tuesday',
  WEDNESDAY: 'Wednesday',
  THURSDAY: 'Thursday',
  FRIDAY: 'Friday',
  SATURDAY: 'Saturday',
  SUNDAY: 'Sunday',
};

export function SalonOpeningHoursCard({
  draftHours,
  loading = false,
  saving = false,
  dirty = false,
  error = '',
  onChangeHours,
  onSave,
}: SalonOpeningHoursCardProps) {
  const [bulkStart, setBulkStart] = useState('09:00');
  const [bulkEnd, setBulkEnd] = useState('19:00');
  const [editingDay, setEditingDay] = useState<DayOfWeek | null>(null);
  const [bulkError, setBulkError] = useState('');

  const timeOptions = useMemo(() => build15MinTimeOptions(6, 23), []);

  // Detect dominant standard shift across open days
  const { standardStart, standardEnd, openDaysCount } = useMemo(() => {
    const open = draftHours.filter((d) => !d.isClosed);
    if (open.length === 0) {
      return { standardStart: '09:00', standardEnd: '19:00', openDaysCount: 0 };
    }
    const freq = new Map<string, number>();
    let bestKey = `${open[0].startTime}_${open[0].endTime}`;
    let bestCount = 0;
    for (const d of open) {
      const k = `${d.startTime}_${d.endTime}`;
      const c = (freq.get(k) || 0) + 1;
      freq.set(k, c);
      if (c > bestCount) {
        bestCount = c;
        bestKey = k;
      }
    }
    const [s, e] = bestKey.split('_');
    return {
      standardStart: s || '09:00',
      standardEnd: e || '19:00',
      openDaysCount: open.length,
    };
  }, [draftHours]);

  useEffect(() => {
    setBulkStart(standardStart);
    setBulkEnd(standardEnd);
  }, [standardStart, standardEnd]);

  const handleBulkChange = (nextStart: string, nextEnd: string) => {
    setBulkStart(nextStart);
    setBulkEnd(nextEnd);
    setBulkError('');
    if (toMinutes(nextStart) >= toMinutes(nextEnd)) {
      setBulkError('Opening time must be earlier than closing time.');
      return;
    }
    onChangeHours(
      draftHours.map((d) =>
        d.isClosed ? d : { ...d, startTime: nextStart, endTime: nextEnd },
      ),
    );
  };

  const updateDay = (
    dayOfWeek: DayOfWeek,
    patch: Partial<SalonDayWorkingHour>,
  ) => {
    onChangeHours(
      draftHours.map((d) =>
        d.dayOfWeek === dayOfWeek ? { ...d, ...patch } : d,
      ),
    );
  };

  const customDaysCount = draftHours.filter(
    (d) =>
      !d.isClosed && (d.startTime !== bulkStart || d.endTime !== bulkEnd),
  ).length;

  return (
    <div className="space-y-3">
      {/* 1. All-Day Default Store Opening Hours */}
      <Card className="border-emerald-500/25 bg-gradient-to-r from-emerald-500/[0.06] via-surface to-surface p-3 sm:p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
              <Zap size={14} />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-ink sm:text-sm">
                All-Day Default Opening Hours
              </div>
              <div className="truncate text-[11px] text-ink-muted">
                Apply to all {openDaysCount} open days at once
              </div>
            </div>
          </div>

          <ShiftTimeRangeSelects
            startLabel="All-day salon open time"
            endLabel="All-day salon close time"
            startValue={bulkStart}
            endValue={bulkEnd}
            options={timeOptions}
            onChangeStart={(v) => handleBulkChange(v, bulkEnd)}
            onChangeEnd={(v) => handleBulkChange(bulkStart, v)}
            className="sm:w-[236px]"
            selectClassName="h-8 border-hairline bg-surface"
            separator="to"
          />
        </div>
        {bulkError ? (
          <p className="mt-2 rounded-lg border border-red-500/35 bg-red-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 dark:text-red-300">
            {bulkError}
          </p>
        ) : null}
      </Card>

      {/* 2. Weekly Salon Opening Roster */}
      <Card className="p-3 sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
              <Clock size={14} />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-xs font-extrabold text-ink sm:text-sm">
                Weekly Opening Schedule
              </h2>
              <p className="truncate text-[11px] font-semibold text-ink-muted">
                {openDaysCount}/7 open
                {customDaysCount > 0
                  ? ` · ${customDaysCount} custom day${customDaysCount > 1 ? 's' : ''}`
                  : ` · ${formatTimeCompact12h(bulkStart)}–${formatTimeCompact12h(bulkEnd)}`}
              </p>
            </div>
          </div>

          <Button
            size="sm"
            loading={saving}
            disabled={!dirty}
            onClick={() => void onSave()}
            className="h-8 shrink-0 whitespace-nowrap px-3"
          >
            <span className="sm:hidden">Save</span>
            <span className="hidden sm:inline">Save Hours</span>
          </Button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs font-semibold text-ink-muted">
            <Loader2 size={16} className="animate-spin text-brand" /> Loading
            salon opening hours...
          </div>
        ) : (
          <div className="mt-2.5 divide-y divide-hairline overflow-hidden rounded-2xl border border-hairline bg-surface">
            {draftHours.map((d) => {
              const isOpen = !d.isClosed;
              const isCustom =
                isOpen &&
                customDaysCount < openDaysCount &&
                (d.startTime !== bulkStart || d.endTime !== bulkEnd);
              const isEditing = isOpen && editingDay === d.dayOfWeek;
              const mins = Math.max(
                0,
                toMinutes(d.endTime) - toMinutes(d.startTime),
              );
              const hrsText = `${Math.round((mins / 60) * 10) / 10}h`;

              return (
                <div
                  key={d.dayOfWeek}
                  className={`transition ${
                    isCustom
                      ? 'bg-amber-500/[0.10] shadow-[inset_3px_0_0_0_#f59e0b] dark:bg-amber-500/[0.14]'
                      : isOpen
                        ? 'bg-surface'
                        : 'bg-canvas/55'
                  }`}
                >
                  <div
                    onClick={() => {
                      if (!isOpen) return;
                      setEditingDay((curr) =>
                        curr === d.dayOfWeek ? null : d.dayOfWeek,
                      );
                    }}
                    className={`flex items-center justify-between gap-2 px-2.5 py-2.5 sm:gap-3 sm:px-3.5 ${
                      isOpen ? 'cursor-pointer hover:bg-canvas/40' : ''
                    }`}
                  >
                    {/* Left: Day Pill (desktop) + Day Name + Custom / Duration */}
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span
                        className={`hidden h-6 w-9 shrink-0 items-center justify-center rounded-md text-[10px] font-extrabold uppercase sm:flex ${
                          !isOpen
                            ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                            : isCustom
                              ? 'bg-amber-500/20 text-amber-800 ring-1 ring-amber-500/40 dark:text-amber-200'
                              : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {d.dayOfWeek.slice(0, 3)}
                      </span>
                      <div className="flex min-w-0 items-center gap-1.5">
                        {isCustom ? (
                          <span
                            aria-hidden="true"
                            className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500 sm:hidden"
                          />
                        ) : null}
                        <span
                          className={`truncate text-xs font-extrabold sm:text-[13px] ${
                            !isOpen
                              ? 'text-ink-muted'
                              : isCustom
                                ? 'text-amber-900 dark:text-amber-200'
                                : 'text-ink'
                          }`}
                        >
                          {DAY_LABELS[d.dayOfWeek]}
                        </span>
                        {isOpen ? (
                          <span className="hidden text-[10.5px] font-semibold text-ink-muted sm:inline">
                            · {hrsText}
                          </span>
                        ) : null}
                        {isCustom ? (
                          <span className="hidden shrink-0 rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[9.5px] font-extrabold text-amber-800 sm:inline-block dark:text-amber-200">
                            Custom
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {/* Right: Clean Time Text (Tap to Edit) + Open/Closed Switch */}
                    <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                      {isOpen ? (
                        <button
                          type="button"
                          aria-expanded={isEditing}
                          aria-label={`Edit ${DAY_LABELS[d.dayOfWeek]} opening hours`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingDay((curr) =>
                              curr === d.dayOfWeek ? null : d.dayOfWeek,
                            );
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-bold tabular-nums transition sm:text-[13px] ${
                            isEditing
                              ? 'bg-brand/12 text-brand'
                              : isCustom
                                ? 'text-amber-800 hover:bg-amber-500/15 dark:text-amber-200'
                                : 'text-ink hover:bg-canvas'
                          }`}
                        >
                          <span>
                            {formatTimeCompact12h(d.startTime)} –{' '}
                            {formatTimeCompact12h(d.endTime)}
                          </span>
                          <Pencil
                            size={11}
                            className={
                              isEditing
                                ? 'text-brand'
                                : isCustom
                                  ? 'text-amber-600 dark:text-amber-300'
                                  : 'text-ink-muted/70'
                            }
                          />
                        </button>
                      ) : (
                        <span className="text-[11px] font-semibold text-rose-700/80 dark:text-rose-300/80">
                          Weekly Off
                        </span>
                      )}

                      <button
                        type="button"
                        role="switch"
                        aria-checked={isOpen}
                        aria-label={`${DAY_LABELS[d.dayOfWeek]} open switch`}
                        onClick={(e) => {
                          e.stopPropagation();
                          const nextClosed = isOpen;
                          updateDay(d.dayOfWeek, { isClosed: nextClosed });
                          if (nextClosed && editingDay === d.dayOfWeek) {
                            setEditingDay(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-hairline bg-canvas py-0.5 pl-1 pr-2 transition hover:border-mintborder"
                      >
                        <span
                          className={`relative inline-flex h-4 w-7 shrink-0 rounded-full transition-colors sm:h-5 sm:w-8 ${
                            isOpen ? 'bg-emerald-500' : 'bg-rose-400/70'
                          }`}
                        >
                          <span
                            className={`mt-0.5 inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform sm:h-4 sm:w-4 ${
                              isOpen ? 'translate-x-3.5' : 'translate-x-0.5'
                            }`}
                          />
                        </span>
                        <span
                          className={`text-[10px] font-extrabold sm:text-[10.5px] ${
                            isOpen
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {isOpen ? 'Open' : 'Off'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Expanded Inline Editor for Day */}
                  {isEditing ? (
                    <div className="border-t border-hairline/70 bg-canvas/50 px-2.5 pb-2.5 pt-2 sm:px-3.5 sm:pb-3">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <ShiftTimeRangeSelects
                          startLabel={`${DAY_LABELS[d.dayOfWeek]} opening time`}
                          endLabel={`${DAY_LABELS[d.dayOfWeek]} closing time`}
                          startValue={d.startTime}
                          endValue={d.endTime}
                          options={timeOptions}
                          onChangeStart={(value) =>
                            updateDay(d.dayOfWeek, { startTime: value })
                          }
                          onChangeEnd={(value) =>
                            updateDay(d.dayOfWeek, { endTime: value })
                          }
                          className="sm:w-[250px]"
                          selectClassName="h-8 border-hairline bg-surface"
                          separator="to"
                        />

                        <div className="flex items-center justify-end gap-1.5 text-[11px]">
                          {isCustom ? (
                            <button
                              type="button"
                              onClick={() =>
                                updateDay(d.dayOfWeek, {
                                  startTime: bulkStart,
                                  endTime: bulkEnd,
                                })
                              }
                              className="rounded-lg border border-amber-500/40 bg-surface px-2.5 py-1 font-bold text-amber-800 hover:bg-amber-500/15 dark:text-amber-200"
                            >
                              Match Standard
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => setEditingDay(null)}
                            className="rounded-lg bg-ink px-2.5 py-1 font-bold text-surface hover:opacity-90"
                          >
                            Done
                          </button>
                        </div>
                      </div>
                      {toMinutes(d.startTime) >= toMinutes(d.endTime) ? (
                        <p className="mt-1.5 text-[11px] font-semibold text-red-600 dark:text-red-400">
                          Opening time must be earlier than closing time.
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}

        {error ? (
          <p className="mt-2.5 rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300">
            {error}
          </p>
        ) : null}
      </Card>
    </div>
  );
}
