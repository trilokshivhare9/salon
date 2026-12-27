'use client';

import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  Coffee,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  DayOfWeekKey,
  RegisterSalonBreak,
  RegisterSalonDaySchedule,
} from '@/types/site';

export const ORDERED_WEEK_DAYS: Array<{
  key: DayOfWeekKey;
  short: string;
  label: string;
}> = [
  { key: 'MONDAY', short: 'Mon', label: 'Monday' },
  { key: 'TUESDAY', short: 'Tue', label: 'Tuesday' },
  { key: 'WEDNESDAY', short: 'Wed', label: 'Wednesday' },
  { key: 'THURSDAY', short: 'Thu', label: 'Thursday' },
  { key: 'FRIDAY', short: 'Fri', label: 'Friday' },
  { key: 'SATURDAY', short: 'Sat', label: 'Saturday' },
  { key: 'SUNDAY', short: 'Sun', label: 'Sunday' },
];

export function createDefaultSchedule(
  openTime = '09:00',
  closeTime = '21:00',
): RegisterSalonDaySchedule[] {
  return ORDERED_WEEK_DAYS.map((day) => ({
    dayOfWeek: day.key,
    isClosed: false,
    startTime: openTime,
    endTime: closeTime,
  }));
}

interface ScheduleAndBreaksCardProps {
  defaultOpenTime: string;
  defaultCloseTime: string;
  schedule: RegisterSalonDaySchedule[];
  breaks: RegisterSalonBreak[];
  onDefaultTimesChange: (openTime: string, closeTime: string) => void;
  onScheduleChange: (next: RegisterSalonDaySchedule[]) => void;
  onBreaksChange: (next: RegisterSalonBreak[]) => void;
}

export function ScheduleAndBreaksCard({
  defaultOpenTime,
  defaultCloseTime,
  schedule,
  breaks,
  onDefaultTimesChange,
  onScheduleChange,
  onBreaksChange,
}: ScheduleAndBreaksCardProps) {
  const [showPerDayHours, setShowPerDayHours] = useState(false);
  const [dayGuardNotice, setDayGuardNotice] = useState('');

  const openDays = schedule.filter((d) => !d.isClosed);
  const closedDays = schedule.filter((d) => d.isClosed);

  const handleToggleDay = (dayKey: DayOfWeekKey) => {
    setDayGuardNotice('');
    const current = schedule.find((d) => d.dayOfWeek === dayKey);
    if (!current) return;

    // Prevent closing the last remaining open day
    if (!current.isClosed && openDays.length <= 1) {
      setDayGuardNotice('Keep at least 1 working day open.');
      return;
    }

    const next = schedule.map((day) => {
      if (day.dayOfWeek !== dayKey) return day;
      const nextClosed = !day.isClosed;
      return {
        ...day,
        isClosed: nextClosed,
        startTime: day.startTime || defaultOpenTime,
        endTime: day.endTime || defaultCloseTime,
      };
    });
    onScheduleChange(next);
  };

  const handleDayTimeChange = (
    dayKey: DayOfWeekKey,
    field: 'startTime' | 'endTime',
    val: string,
  ) => {
    const next = schedule.map((day) =>
      day.dayOfWeek === dayKey ? { ...day, [field]: val } : day,
    );
    onScheduleChange(next);
  };

  const handleAddBreak = () => {
    if (breaks.length >= 5) return;
    const isFirst = breaks.length === 0;
    onBreaksChange([
      ...breaks,
      {
        title: isFirst ? 'Lunch Break' : 'Evening Tea Break',
        startTime: isFirst ? '13:30' : '17:00',
        endTime: isFirst ? '14:30' : '17:15',
      },
    ]);
  };

  const handleBreakChange = (
    index: number,
    patch: Partial<RegisterSalonBreak>,
  ) => {
    const next = breaks.map((item, idx) =>
      idx === index ? { ...item, ...patch } : item,
    );
    onBreaksChange(next);
  };

  const handleRemoveBreak = (index: number) => {
    onBreaksChange(breaks.filter((_, idx) => idx !== index));
  };

  const workingSummary =
    closedDays.length === 0
      ? 'Open all 7 days'
      : `Open ${openDays.length} days • Closed ${closedDays
          .map((d) => ORDERED_WEEK_DAYS.find((w) => w.key === d.dayOfWeek)?.short)
          .filter(Boolean)
          .join(', ')}`;

  return (
    <div className="sm:col-span-2 space-y-3.5 rounded-xl border border-hairline bg-canvas/70 p-3 sm:space-y-4 sm:rounded-2xl sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
          <Clock size={14} className="shrink-0 text-brand" />
          <span>Working Days &amp; Hours</span>
        </div>
        <span className="shrink-0 rounded-full border border-mintborder bg-tint px-2.5 py-0.5 text-[10.5px] font-bold text-brand-text sm:text-[11px]">
          {workingSummary}
        </span>
      </div>

      {/* Quick 7-day toggle bar */}
      <div>
        <div className="mb-2 text-[11px] font-semibold text-ink-secondary">
          Tap a day to toggle Open / Off
        </div>
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {ORDERED_WEEK_DAYS.map((day) => {
            const entry = schedule.find((s) => s.dayOfWeek === day.key);
            const isOpen = entry ? !entry.isClosed : true;
            return (
              <button
                key={day.key}
                type="button"
                onClick={() => handleToggleDay(day.key)}
                aria-pressed={isOpen}
                className={`flex flex-col items-center justify-center rounded-lg border py-1.5 text-[11px] font-bold transition sm:rounded-xl sm:py-2 sm:text-xs ${
                  isOpen
                    ? 'border-mintborder bg-tint text-brand-text hover:border-brand'
                    : 'border-hairline bg-surface text-ink-muted line-through opacity-75 hover:opacity-100'
                }`}
              >
                <span>{day.short}</span>
                <span className="mt-0.5 text-[9px] font-semibold no-underline sm:text-[9.5px]">
                  {isOpen ? 'Open' : 'Off'}
                </span>
              </button>
            );
          })}
        </div>
        {dayGuardNotice ? (
          <p className="mt-1.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
            {dayGuardNotice}
          </p>
        ) : null}
      </div>

      {/* Default opening & closing hours — side-by-side even on 375px mobile */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
        <div className="min-w-0">
          <label
            htmlFor="open-time"
            className="mb-1.5 block text-[11px] font-semibold text-ink-secondary sm:text-xs"
          >
            Opening Time
          </label>
          <input
            id="open-time"
            type="time"
            value={defaultOpenTime}
            onChange={(e) => onDefaultTimesChange(e.target.value, defaultCloseTime)}
            className="h-10 w-full rounded-xl border border-hairline bg-surface px-2.5 text-xs font-medium text-ink outline-none transition focus:border-brand sm:h-11 sm:px-3.5 sm:text-sm"
          />
        </div>

        <div className="min-w-0">
          <label
            htmlFor="close-time"
            className="mb-1.5 block text-[11px] font-semibold text-ink-secondary sm:text-xs"
          >
            Closing Time
          </label>
          <input
            id="close-time"
            type="time"
            value={defaultCloseTime}
            onChange={(e) => onDefaultTimesChange(defaultOpenTime, e.target.value)}
            className="h-10 w-full rounded-xl border border-hairline bg-surface px-2.5 text-xs font-medium text-ink outline-none transition focus:border-brand sm:h-11 sm:px-3.5 sm:text-sm"
          />
        </div>
      </div>

      {/* Optional per-day overrides */}
      <div className="border-t border-hairline pt-3">
        <button
          type="button"
          onClick={() => setShowPerDayHours((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-brand hover:underline"
        >
          {showPerDayHours ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          {showPerDayHours
            ? 'Hide individual day hours'
            : 'Customize hours for specific days (e.g. Weekend timings)'}
        </button>

        {showPerDayHours ? (
          <div className="mt-3 space-y-2 rounded-xl border border-hairline bg-surface p-3">
            {ORDERED_WEEK_DAYS.map((day) => {
              const entry = schedule.find((s) => s.dayOfWeek === day.key);
              const isClosed = entry?.isClosed ?? false;
              return (
                <div
                  key={day.key}
                  className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline/60 pb-2 last:border-b-0 last:pb-0"
                >
                  <div className="flex min-w-[110px] items-center gap-2">
                    <span className="text-xs font-bold text-ink">{day.label}</span>
                  </div>

                  {isClosed ? (
                    <div className="flex items-center gap-3">
                      <span className="rounded-md bg-canvas px-2 py-1 text-[11px] font-semibold text-ink-muted">
                        Weekly Off
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleDay(day.key)}
                        className="text-[11px] font-bold text-brand hover:underline"
                      >
                        Reopen
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        aria-label={`${day.label} opening time`}
                        type="time"
                        value={entry?.startTime || defaultOpenTime}
                        onChange={(e) =>
                          handleDayTimeChange(day.key, 'startTime', e.target.value)
                        }
                        className="h-9 rounded-lg border border-hairline bg-canvas px-2.5 text-xs text-ink outline-none focus:border-brand"
                      />
                      <span className="text-xs text-ink-muted">to</span>
                      <input
                        aria-label={`${day.label} closing time`}
                        type="time"
                        value={entry?.endTime || defaultCloseTime}
                        onChange={(e) =>
                          handleDayTimeChange(day.key, 'endTime', e.target.value)
                        }
                        className="h-9 rounded-lg border border-hairline bg-canvas px-2.5 text-xs text-ink outline-none focus:border-brand"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* Salon Breaks (Lunch / Tea) */}
      <div className="border-t border-hairline pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
              <Coffee size={13} className="text-brand" />
              <span>Daily Salon Breaks (Optional)</span>
            </div>
            <p className="mt-0.5 text-[11px] text-ink-muted">
              Slots are automatically paused across open days during these times.
            </p>
          </div>

          <button
            type="button"
            onClick={handleAddBreak}
            disabled={breaks.length >= 5}
            className="inline-flex items-center gap-1 rounded-lg border border-mintborder bg-tint px-3 py-1.5 text-xs font-bold text-brand-text transition hover:bg-brand hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus size={13} />
            Add Break
          </button>
        </div>

        {breaks.length > 0 ? (
          <div className="mt-3 space-y-2.5">
            {breaks.map((brk, index) => (
              <div
                key={`break-${index}`}
                className="grid grid-cols-12 items-end gap-2 rounded-xl border border-hairline bg-surface p-3"
              >
                <div className="col-span-12 sm:col-span-5">
                  <label className="mb-1 block text-[11px] font-semibold text-ink-secondary">
                    Break Label
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    placeholder="e.g. Lunch Break"
                    value={brk.title}
                    onChange={(e) =>
                      handleBreakChange(index, { title: e.target.value })
                    }
                    className="h-9 w-full rounded-lg border border-hairline bg-canvas px-2.5 text-xs text-ink outline-none focus:border-brand"
                  />
                </div>

                <div className="col-span-5 sm:col-span-3">
                  <label className="mb-1 block text-[11px] font-semibold text-ink-secondary">
                    Start
                  </label>
                  <input
                    type="time"
                    value={brk.startTime}
                    onChange={(e) =>
                      handleBreakChange(index, { startTime: e.target.value })
                    }
                    className="h-9 w-full rounded-lg border border-hairline bg-canvas px-2 text-xs text-ink outline-none focus:border-brand"
                  />
                </div>

                <div className="col-span-5 sm:col-span-3">
                  <label className="mb-1 block text-[11px] font-semibold text-ink-secondary">
                    End
                  </label>
                  <input
                    type="time"
                    value={brk.endTime}
                    onChange={(e) =>
                      handleBreakChange(index, { endTime: e.target.value })
                    }
                    className="h-9 w-full rounded-lg border border-hairline bg-canvas px-2 text-xs text-ink outline-none focus:border-brand"
                  />
                </div>

                <div className="col-span-2 flex justify-end sm:col-span-1">
                  <button
                    type="button"
                    onClick={() => handleRemoveBreak(index)}
                    aria-label="Remove break"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-hairline text-ink-muted transition hover:border-red-500/40 hover:text-red-500"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
