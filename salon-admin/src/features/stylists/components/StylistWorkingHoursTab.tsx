import { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  ChevronDown,
  Clock,
  Lock,
  Pencil,
  RotateCcw,
  Zap,
} from 'lucide-react';
import type {
  DayOfWeek,
  SalonDayWorkingHour,
  StylistDayWorkingHour,
} from '@/features/stylists/types';
import { DAY_ORDER } from '@/features/stylists/schemas';
import { build15MinTimeOptions } from '@/features/stylists/utils/break-and-leave-helpers';
import {
  formatTimeCompact12h,
  toMinutes,
} from '@/features/stylists/utils/schedule-summary';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

interface StylistWorkingHoursTabProps {
  stylistName: string;
  followsSalonSchedule?: boolean;
  hours: StylistDayWorkingHour[];
  salonHours: SalonDayWorkingHour[];
  saving?: boolean;
  onOpenSalonHours: () => void;
  onSaveHours: (payload: {
    followsSalonSchedule: boolean;
    hours: Array<{
      dayOfWeek: DayOfWeek;
      isWorking: boolean;
      startTime: string;
      endTime: string;
      isCustomized: boolean;
    }>;
  }) => Promise<unknown>;
  onResetHours: () => Promise<unknown>;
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

interface TimeOption {
  value: string;
  label: string;
}

export function ShiftTimeRangeSelects({
  startLabel,
  endLabel,
  startValue,
  endValue,
  options,
  onChangeStart,
  onChangeEnd,
  className = '',
  selectClassName = 'h-8 border-hairline bg-canvas',
  separator = '–',
}: {
  startLabel: string;
  endLabel: string;
  startValue: string;
  endValue: string;
  options: TimeOption[];
  onChangeStart: (value: string) => void;
  onChangeEnd: (value: string) => void;
  className?: string;
  selectClassName?: string;
  separator?: string;
}) {
  return (
    <div
      className={`grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 ${className}`}
    >
      <div className="relative min-w-0">
        <select
          aria-label={startLabel}
          value={startValue}
          onChange={(e) => onChangeStart(e.target.value)}
          className={`w-full appearance-none rounded-lg border pl-2 pr-6 text-[11px] font-bold tabular-nums text-ink outline-none focus:border-brand sm:pl-2.5 sm:pr-6 sm:text-xs ${selectClassName}`}
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <ChevronDown
          size={13}
          className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-ink-muted sm:right-2"
        />
      </div>
      <span className="text-[10.5px] font-bold text-ink-muted">
        {separator}
      </span>
      <div className="relative min-w-0">
        <select
          aria-label={endLabel}
          value={endValue}
          onChange={(e) => onChangeEnd(e.target.value)}
          className={`w-full appearance-none rounded-lg border pl-2 pr-6 text-[11px] font-bold tabular-nums text-ink outline-none focus:border-brand sm:pl-2.5 sm:pr-6 sm:text-xs ${selectClassName}`}
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <ChevronDown
          size={13}
          className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-ink-muted sm:right-2"
        />
      </div>
    </div>
  );
}

function isCustomDayFromSalon(
  day: StylistDayWorkingHour,
  salonMap: Map<DayOfWeek, SalonDayWorkingHour>,
  salonMinStart: string,
  salonMaxEnd: string,
): boolean {
  const sDay = salonMap.get(day.dayOfWeek);
  const sClosed = Boolean(day.salonIsClosed || sDay?.isClosed);
  if (sClosed) return false;
  const sStart = sDay?.startTime || salonMinStart;
  const sEnd = sDay?.endTime || salonMaxEnd;
  return !day.isWorking || day.startTime !== sStart || day.endTime !== sEnd;
}

export function StylistWorkingHoursTab({
  stylistName,
  followsSalonSchedule = true,
  hours,
  salonHours,
  saving = false,
  onOpenSalonHours,
  onSaveHours,
  onResetHours,
}: StylistWorkingHoursTabProps) {
  const [draftHours, setDraftHours] = useState<StylistDayWorkingHour[]>([]);
  const [bulkStart, setBulkStart] = useState('09:00');
  const [bulkEnd, setBulkEnd] = useState('19:00');
  const [editingDay, setEditingDay] = useState<DayOfWeek | null>(null);
  const [hoursError, setHoursError] = useState('');

  const allTimeOptions = useMemo(() => build15MinTimeOptions(6, 23), []);
  const salonMap = useMemo(
    () => new Map(salonHours.map((h) => [h.dayOfWeek, h])),
    [salonHours],
  );

  // Store-wide open window (min start & max end across open salon days)
  const { salonMinStart, salonMaxEnd } = useMemo(() => {
    const openDays = salonHours.filter((h) => !h.isClosed);
    if (openDays.length === 0) {
      return { salonMinStart: '09:00', salonMaxEnd: '21:00' };
    }
    let minS = openDays[0].startTime || '09:00';
    let maxE = openDays[0].endTime || '21:00';
    for (const d of openDays) {
      if (d.startTime && d.startTime < minS) minS = d.startTime;
      if (d.endTime && d.endTime > maxE) maxE = d.endTime;
    }
    return { salonMinStart: minS, salonMaxEnd: maxE };
  }, [salonHours]);

  useEffect(() => {
    const byDay = new Map(hours.map((h) => [h.dayOfWeek, h]));
    const normalized = DAY_ORDER.map((day) => {
      const existing = byDay.get(day);
      const sDay = salonMap.get(day);
      const salonIsClosed = Boolean(existing?.salonIsClosed || sDay?.isClosed);
      const sStart = sDay?.startTime || salonMinStart;
      const sEnd = sDay?.endTime || salonMaxEnd;

      const isCustom =
        Boolean(existing?.isCustomized) ||
        (existing !== undefined && !existing.isWorking && !salonIsClosed);

      const isWorking = salonIsClosed
        ? false
        : isCustom && existing
          ? existing.isWorking
          : !salonIsClosed;

      const rawStart =
        isCustom && existing?.startTime ? existing.startTime : sStart;
      const rawEnd = isCustom && existing?.endTime ? existing.endTime : sEnd;

      return {
        dayOfWeek: day,
        isWorking,
        isCustomized: isCustom,
        startTime: rawStart < sStart ? sStart : rawStart,
        endTime: rawEnd > sEnd ? sEnd : rawEnd,
        salonIsClosed,
        canWork: !salonIsClosed,
      };
    });

    setDraftHours(normalized);

    // Detect dominant shift across working days for All-Day Default Shift setter
    const freq = new Map<string, number>();
    let bestPair = `${salonMinStart}_${salonMaxEnd}`;
    let bestCount = 0;
    for (const d of normalized) {
      if (!d.isWorking || d.salonIsClosed) continue;
      const key = `${d.startTime}_${d.endTime}`;
      const count = (freq.get(key) || 0) + 1;
      freq.set(key, count);
      if (count > bestCount) {
        bestCount = count;
        bestPair = key;
      }
    }
    const [bS, bE] = bestPair.split('_');
    setBulkStart(bS || salonMinStart);
    setBulkEnd(bE || salonMaxEnd);
    setEditingDay(null);
    setHoursError('');
  }, [hours, salonMap, salonMinStart, salonMaxEnd, followsSalonSchedule]);

  // Count how many days differ from main salon working hours
  const customDaysCount = useMemo(
    () =>
      draftHours.filter((d) =>
        isCustomDayFromSalon(d, salonMap, salonMinStart, salonMaxEnd),
      ).length,
    [draftHours, salonMap, salonMinStart, salonMaxEnd],
  );
  const differsFromSalon = customDaysCount > 0;

  const dirty = useMemo(() => {
    const origMap = new Map(hours.map((h) => [h.dayOfWeek, h]));
    return draftHours.some((d) => {
      const orig = origMap.get(d.dayOfWeek);
      if (!orig) return true;
      return (
        d.isWorking !== Boolean(orig.isWorking && !d.salonIsClosed) ||
        d.startTime !== orig.startTime ||
        d.endTime !== orig.endTime
      );
    });
  }, [hours, draftHours]);

  const updateDay = (
    dayOfWeek: DayOfWeek,
    patch: Partial<StylistDayWorkingHour>,
  ) => {
    setHoursError('');
    setDraftHours((prev) =>
      prev.map((d) =>
        d.dayOfWeek === dayOfWeek
          ? { ...d, ...patch, isCustomized: true }
          : d,
      ),
    );
  };

  const handleBulkTimeChange = (nextStart: string, nextEnd: string) => {
    setBulkStart(nextStart);
    setBulkEnd(nextEnd);
    setHoursError('');
    if (toMinutes(nextStart) >= toMinutes(nextEnd)) {
      setHoursError('All-Day Shift start time must be earlier than end time.');
      return;
    }
    setDraftHours((prev) =>
      prev.map((d) => {
        if (d.salonIsClosed || !d.isWorking) return d;
        const sDay = salonMap.get(d.dayOfWeek);
        const sStart = sDay?.startTime || salonMinStart;
        const sEnd = sDay?.endTime || salonMaxEnd;
        const clampedStart = nextStart < sStart ? sStart : nextStart;
        const clampedEnd = nextEnd > sEnd ? sEnd : nextEnd;
        return {
          ...d,
          startTime: clampedStart,
          endTime: clampedEnd,
          isCustomized: clampedStart !== sStart || clampedEnd !== sEnd,
        };
      }),
    );
  };

  const handleResetToSalon = async () => {
    setHoursError('');
    setDraftHours((prev) =>
      prev.map((d) => {
        const sDay = salonMap.get(d.dayOfWeek);
        const sClosed = Boolean(d.salonIsClosed || sDay?.isClosed);
        const sStart = sDay?.startTime || salonMinStart;
        const sEnd = sDay?.endTime || salonMaxEnd;
        return {
          ...d,
          isWorking: !sClosed,
          isCustomized: false,
          startTime: sStart,
          endTime: sEnd,
        };
      }),
    );
    setBulkStart(salonMinStart);
    setBulkEnd(salonMaxEnd);
    setEditingDay(null);

    const hasSavedCustom =
      !followsSalonSchedule || hours.some((h) => h.isCustomized);
    if (hasSavedCustom) {
      await onResetHours();
    }
  };

  const handleSaveHours = async () => {
    setHoursError('');
    for (const d of draftHours) {
      if (d.isWorking && toMinutes(d.startTime) >= toMinutes(d.endTime)) {
        setHoursError(
          `${DAY_LABELS[d.dayOfWeek]}: Start time must be earlier than end time.`,
        );
        return;
      }
    }

    const payloadHours = draftHours.map((d) => {
      const sDay = salonMap.get(d.dayOfWeek);
      const sClosed = Boolean(d.salonIsClosed || sDay?.isClosed);
      const sStart = sDay?.startTime || salonMinStart;
      const sEnd = sDay?.endTime || salonMaxEnd;
      const isWorking = !sClosed && d.isWorking;
      const isIdenticalToSalon =
        !sClosed && isWorking && d.startTime === sStart && d.endTime === sEnd;

      return {
        dayOfWeek: d.dayOfWeek,
        isWorking,
        startTime: d.startTime,
        endTime: d.endTime,
        isCustomized: !isIdenticalToSalon,
      };
    });

    const anyCustomized = payloadHours.some((h) => h.isCustomized);
    await onSaveHours({
      followsSalonSchedule: !anyCustomized,
      hours: payloadHours,
    });
  };

  const workingDaysTotal = draftHours.filter(
    (d) => d.isWorking && !d.salonIsClosed,
  ).length;

  const bulkOptions = useMemo(
    () =>
      allTimeOptions.filter(
        (o) => o.value >= salonMinStart && o.value <= salonMaxEnd,
      ),
    [allTimeOptions, salonMinStart, salonMaxEnd],
  );

  return (
    <div className="space-y-3">
      {/* 1. All-Day Default Shift Setter Card (matches legacy quick bulk setter) */}
      <Card className="border-amber-500/30 bg-gradient-to-r from-amber-500/[0.06] via-surface to-surface p-2.5 sm:p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-300">
              <Zap size={14} />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-ink sm:text-sm">
                All-Day Default Shift
              </div>
              <div className="truncate text-[11px] text-ink-muted">
                Apply to working days · Store:{' '}
                {formatTimeCompact12h(salonMinStart)} –{' '}
                {formatTimeCompact12h(salonMaxEnd)}
              </div>
            </div>
          </div>

          <ShiftTimeRangeSelects
            startLabel="Default shift start"
            endLabel="Default shift end"
            startValue={bulkStart}
            endValue={bulkEnd}
            options={bulkOptions.length > 0 ? bulkOptions : allTimeOptions}
            onChangeStart={(v) => handleBulkTimeChange(v, bulkEnd)}
            onChangeEnd={(v) => handleBulkTimeChange(bulkStart, v)}
            className="sm:w-[236px]"
            selectClassName="h-8 border-hairline bg-surface"
            separator="to"
          />
        </div>
      </Card>

      {/* 2. Weekly Schedule Card (Single-Row Controls + Custom Amber Highlighting) */}
      <Card className="p-2.5 sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
              <Clock size={14} />
            </span>
            <div>
              <h2 className="text-xs font-extrabold text-ink sm:text-sm">
                Weekly Schedule
              </h2>
              <p className="text-[11px] font-semibold text-ink-muted">
                {stylistName} · {workingDaysTotal}/7 active ·{' '}
                {differsFromSalon
                  ? `${customDaysCount} custom day${customDaysCount > 1 ? 's' : ''}`
                  : `Matches Salon (${formatTimeCompact12h(salonMinStart)}–${formatTimeCompact12h(salonMaxEnd)})`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenSalonHours}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2 text-[11px] font-bold text-indigo-700 dark:text-indigo-300"
              title="Edit Salon Opening Hours"
            >
              <Building2 size={12} />
              <span className="hidden sm:inline">Store Hours</span>
            </button>

            <Button
              size="sm"
              loading={saving}
              disabled={!dirty}
              onClick={() => void handleSaveHours()}
              className="h-8"
            >
              Save
            </Button>
          </div>
        </div>

        {/* Show Match Salon Hours Banner ONLY when stylist differs from main salon hours */}
        {differsFromSalon ? (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/[0.10] px-2.5 py-1.5 sm:mt-2.5 sm:px-3 sm:py-2">
            <div className="flex min-w-0 items-center gap-2">
              <Building2
                size={14}
                className="shrink-0 text-amber-600 dark:text-amber-300"
              />
              <div className="min-w-0">
                <div className="truncate text-xs font-extrabold text-amber-900 dark:text-amber-200">
                  Custom hours active ({customDaysCount}{' '}
                  {customDaysCount === 1 ? 'day' : 'days'})
                </div>
                <div className="truncate text-[10.5px] font-medium text-amber-800/80 dark:text-amber-200/80">
                  Differs from Salon Hours:{' '}
                  {formatTimeCompact12h(salonMinStart)} –{' '}
                  {formatTimeCompact12h(salonMaxEnd)}
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleResetToSalon()}
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-amber-500/50 bg-surface px-2.5 text-[11px] font-bold text-amber-800 shadow-2xs transition hover:bg-amber-500 hover:text-white disabled:opacity-50 dark:text-amber-200"
            >
              <RotateCcw size={11} /> Match Salon
            </button>
          </div>
        ) : null}

        {/* 7-Day Clean Summary List — Click Any Working Day to Edit Time */}
        <div className="mt-2 divide-y divide-hairline overflow-hidden rounded-2xl border border-hairline bg-surface sm:mt-2.5">
          {draftHours.map((d) => {
            const sDay = salonMap.get(d.dayOfWeek);
            const sStart = sDay?.startTime || salonMinStart;
            const sEnd = sDay?.endTime || salonMaxEnd;
            const dayOptions = allTimeOptions.filter(
              (o) => o.value >= sStart && o.value <= sEnd,
            );
            const opts = dayOptions.length > 0 ? dayOptions : allTimeOptions;

            const shiftMins = Math.max(
              0,
              toMinutes(d.endTime) - toMinutes(d.startTime),
            );
            const hrsText = `${Math.round((shiftMins / 60) * 10) / 10}h`;
            const isActiveWorking = d.isWorking && !d.salonIsClosed;
            const isCustomDay = isCustomDayFromSalon(
              d,
              salonMap,
              salonMinStart,
              salonMaxEnd,
            );
            const isEditing = isActiveWorking && editingDay === d.dayOfWeek;

            return (
              <div
                key={d.dayOfWeek}
                className={`transition ${
                  isCustomDay
                    ? 'bg-amber-500/[0.11] shadow-[inset_3px_0_0_0_#f59e0b] dark:bg-amber-500/[0.14]'
                    : isActiveWorking
                      ? 'bg-surface'
                      : 'bg-canvas/50'
                }`}
              >
                {/* Clean Single-Row Day Summary */}
                <div
                  onClick={() => {
                    if (!isActiveWorking) return;
                    setEditingDay((curr) =>
                      curr === d.dayOfWeek ? null : d.dayOfWeek,
                    );
                  }}
                  className={`flex items-center justify-between gap-2 px-2.5 py-2.5 sm:gap-3 sm:px-3.5 ${
                    isActiveWorking
                      ? 'cursor-pointer hover:bg-canvas/40'
                      : ''
                  }`}
                >
                  {/* Left: Day Pill (desktop) + Day Name + Custom / Duration */}
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span
                      className={`hidden h-6 w-9 shrink-0 items-center justify-center rounded-md text-[10px] font-extrabold uppercase sm:flex ${
                        d.salonIsClosed
                          ? 'bg-canvas text-ink-muted'
                          : isCustomDay
                            ? 'bg-amber-500/20 text-amber-800 ring-1 ring-amber-500/40 dark:text-amber-200'
                            : d.isWorking
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-slate-500/12 text-ink-muted'
                      }`}
                    >
                      {d.dayOfWeek.slice(0, 3)}
                    </span>
                    <div className="flex min-w-0 items-center gap-1.5">
                      {isCustomDay ? (
                        <span
                          aria-hidden="true"
                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500 sm:hidden"
                        />
                      ) : null}
                      <span
                        className={`truncate text-xs font-extrabold sm:text-[13px] ${
                          d.salonIsClosed
                            ? 'text-ink-muted'
                            : isCustomDay
                              ? 'text-amber-900 dark:text-amber-200'
                              : 'text-ink'
                        }`}
                      >
                        {DAY_LABELS[d.dayOfWeek]}
                      </span>
                      {isActiveWorking ? (
                        <span className="hidden text-[10.5px] font-semibold text-ink-muted sm:inline">
                          · {hrsText}
                        </span>
                      ) : null}
                      {isCustomDay ? (
                        <span className="hidden shrink-0 rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[9.5px] font-extrabold text-amber-800 sm:inline-block dark:text-amber-200">
                          Custom
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* Right: Plain Clean Time Numbers (Tap to Edit) + Switch */}
                  <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                    {isActiveWorking ? (
                      <button
                        type="button"
                        aria-expanded={isEditing}
                        aria-label={`Edit ${DAY_LABELS[d.dayOfWeek]} hours`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingDay((curr) =>
                            curr === d.dayOfWeek ? null : d.dayOfWeek,
                          );
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-bold tabular-nums transition sm:text-[13px] ${
                          isEditing
                            ? 'bg-brand/12 text-brand'
                            : isCustomDay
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
                              : isCustomDay
                                ? 'text-amber-600 dark:text-amber-300'
                                : 'text-ink-muted/70'
                          }
                        />
                      </button>
                    ) : !d.salonIsClosed ? (
                      <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                        Day Off
                      </span>
                    ) : null}

                    {d.salonIsClosed ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-hairline bg-canvas px-2 py-0.5 text-[10.5px] font-bold text-ink-muted">
                        <Lock size={10} /> Closed
                      </span>
                    ) : (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={d.isWorking}
                        aria-label={`${DAY_LABELS[d.dayOfWeek]} working switch`}
                        onClick={(e) => {
                          e.stopPropagation();
                          const nextWorking = !d.isWorking;
                          updateDay(d.dayOfWeek, { isWorking: nextWorking });
                          if (!nextWorking && editingDay === d.dayOfWeek) {
                            setEditingDay(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-hairline bg-canvas py-0.5 pl-1 pr-2 transition hover:border-mintborder"
                      >
                        <span
                          className={`relative inline-flex h-4 w-7 shrink-0 rounded-full transition-colors sm:h-5 sm:w-8 ${
                            d.isWorking ? 'bg-emerald-500' : 'bg-slate-400/50'
                          }`}
                        >
                          <span
                            className={`mt-0.5 inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform sm:h-4 sm:w-4 ${
                              d.isWorking ? 'translate-x-3.5' : 'translate-x-0.5'
                            }`}
                          />
                        </span>
                        <span
                          className={`text-[10px] font-extrabold sm:text-[10.5px] ${
                            d.isWorking
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-ink-muted'
                          }`}
                        >
                          {d.isWorking ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Expanded Inline Time Picker Drawer (Shown only when user taps that day) */}
                {isEditing ? (
                  <div className="border-t border-hairline/70 bg-canvas/50 px-2.5 pb-2.5 pt-2 sm:px-3.5 sm:pb-3">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <ShiftTimeRangeSelects
                        startLabel={`${DAY_LABELS[d.dayOfWeek]} start time`}
                        endLabel={`${DAY_LABELS[d.dayOfWeek]} end time`}
                        startValue={d.startTime}
                        endValue={d.endTime}
                        options={opts}
                        onChangeStart={(value) =>
                          updateDay(d.dayOfWeek, { startTime: value })
                        }
                        onChangeEnd={(value) =>
                          updateDay(d.dayOfWeek, { endTime: value })
                        }
                        className="sm:w-[250px]"
                        selectClassName={`h-8 ${
                          isCustomDay
                            ? 'border-amber-500/45 bg-surface'
                            : 'border-hairline bg-surface'
                        }`}
                        separator="to"
                      />

                      <div className="flex items-center justify-between gap-2 text-[11px] sm:justify-end">
                        <span className="font-medium text-ink-muted">
                          Salon: {formatTimeCompact12h(sStart)} –{' '}
                          {formatTimeCompact12h(sEnd)}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {isCustomDay ? (
                            <button
                              type="button"
                              onClick={() =>
                                updateDay(d.dayOfWeek, {
                                  startTime: sStart,
                                  endTime: sEnd,
                                  isWorking: true,
                                  isCustomized: false,
                                })
                              }
                              className="rounded-lg border border-amber-500/40 bg-surface px-2 py-1 font-bold text-amber-800 hover:bg-amber-500/15 dark:text-amber-200"
                            >
                              Match Salon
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
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        {hoursError ? (
          <p className="mt-3 rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300">
            {hoursError}
          </p>
        ) : null}
      </Card>
    </div>
  );
}
