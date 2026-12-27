import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarX2,
  Clock,
  Lock,
  Plus,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type {
  ClosureMutationResult,
  DayOfWeek,
  PublicHolidaySuggestion,
  SalonClosureRecord,
  SalonClosureType,
  SalonDayWorkingHour,
} from '@/features/stylists/types';
import {
  closureFormSchema,
  type ClosureFormInput,
} from '@/features/stylists/schemas';
import {
  build15MinTimeOptions,
  computeLeaveDayCount,
  formatShortDateLabel,
} from '@/features/stylists/utils/break-and-leave-helpers';
import {
  formatTimeCompact12h,
  toIsoLocalDate,
  toMinutes,
} from '@/features/stylists/utils/schedule-summary';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { ShiftTimeRangeSelects } from '@/features/stylists/components/StylistWorkingHoursTab';

interface SalonClosuresCardProps {
  closures: SalonClosureRecord[];
  upcomingHolidays: PublicHolidaySuggestion[];
  salonHours: SalonDayWorkingHour[];
  busy?: boolean;
  onCreateClosure: (payload: ClosureFormInput) => Promise<ClosureMutationResult>;
  onDeleteClosure: (id: string) => Promise<unknown>;
}

const CLOSURE_TYPES: Array<{
  value: SalonClosureType;
  label: string;
  badgeClass: string;
}> = [
  {
    value: 'FESTIVAL',
    label: 'Festival Holiday',
    badgeClass:
      'border-violet-500/35 bg-violet-500/12 text-violet-700 dark:text-violet-300',
  },
  {
    value: 'HOLIDAY',
    label: 'Planned Off / Vacation',
    badgeClass:
      'border-indigo-500/35 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300',
  },
  {
    value: 'EMERGENCY_CLOSURE',
    label: 'Emergency Close',
    badgeClass:
      'border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300',
  },
  {
    value: 'OTHER',
    label: 'Renovation / Other',
    badgeClass: 'border-hairline bg-canvas text-ink-secondary',
  },
];

function getOffsetIso(daysFromToday: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + daysFromToday);
  return toIsoLocalDate(dt);
}

function getDayEnum(isoDate: string): DayOfWeek {
  const dt = new Date(`${isoDate}T00:00:00`);
  const map: DayOfWeek[] = [
    'SUNDAY',
    'MONDAY',
    'TUESDAY',
    'WEDNESDAY',
    'THURSDAY',
    'FRIDAY',
    'SATURDAY',
  ];
  return map[dt.getDay()];
}

export function SalonClosuresCard({
  closures,
  upcomingHolidays,
  salonHours,
  busy = false,
  onCreateClosure,
  onDeleteClosure,
}: SalonClosuresCardProps) {
  const today = toIsoLocalDate();
  const tomorrow = getOffsetIso(1);

  const [tab, setTab] = useState<'UPCOMING' | 'PAST'>('UPCOMING');
  const [modalOpen, setModalOpen] = useState(false);
  const [reopenTarget, setReopenTarget] = useState<SalonClosureRecord | null>(
    null,
  );

  const [closureType, setClosureType] = useState<SalonClosureType>('HOLIDAY');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [isPartialDay, setIsPartialDay] = useState(false);
  const [startTime, setStartTime] = useState('14:00');
  const [endTime, setEndTime] = useState('19:00');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  const timeOptions = useMemo(() => build15MinTimeOptions(6, 23), []);
  const salonByDay = useMemo(
    () => new Map(salonHours.map((h) => [h.dayOfWeek, h])),
    [salonHours],
  );

  const { upcomingClosures, pastClosures } = useMemo(() => {
    const up: SalonClosureRecord[] = [];
    const past: SalonClosureRecord[] = [];
    for (const c of closures) {
      const e = String(c.endDate || c.startDate).slice(0, 10);
      if (e < today) past.push(c);
      else up.push(c);
    }
    up.sort((a, b) => a.startDate.localeCompare(b.startDate));
    past.sort((a, b) => b.startDate.localeCompare(a.startDate));
    return { upcomingClosures: up, pastClosures: past };
  }, [closures, today]);

  const openClosureModal = (preset?: {
    type: SalonClosureType;
    start: string;
    end: string;
    reason: string;
    partial?: boolean;
  }) => {
    setClosureType(preset?.type || 'HOLIDAY');
    const s = preset?.start || today;
    setStartDate(s);
    setEndDate(preset?.end || s);
    setIsPartialDay(Boolean(preset?.partial));
    setStartTime('14:00');
    setEndTime('19:00');
    setReason(preset?.reason || '');
    setNotes('');
    setFormError('');
    setModalOpen(true);
  };

  // Pre-submit client guard matching backend ClosuresService rules
  const validationWarning = useMemo(() => {
    if (!startDate || !endDate) return null;
    if (endDate < startDate) {
      return 'End date cannot be earlier than start date.';
    }
    const daySpan = computeLeaveDayCount(startDate, endDate);
    if (daySpan > 60) {
      return 'A single closure range cannot exceed 60 consecutive days.';
    }

    const effectiveEnd = isPartialDay ? startDate : endDate;
    if (startDate === effectiveEnd) {
      const dow = getDayEnum(startDate);
      const sDay = salonByDay.get(dow);
      if (sDay?.isClosed) {
        return `${
          dow.charAt(0) + dow.slice(1).toLowerCase()
        } is already a regular salon weekly off.`;
      }
      if (isPartialDay && sDay) {
        const sMin = toMinutes(startTime);
        const eMin = toMinutes(endTime);
        if (sMin >= eMin) {
          return 'Partial closure end time must be after start time.';
        }
        if (eMin - sMin < 15) {
          return 'Partial closure must be at least 15 minutes.';
        }
        if (sDay.startTime && sMin < toMinutes(sDay.startTime)) {
          return `Cannot start before salon opens (${formatTimeCompact12h(
            sDay.startTime,
          )}).`;
        }
        if (sDay.endTime && eMin > toMinutes(sDay.endTime)) {
          return `Cannot end after salon closes (${formatTimeCompact12h(
            sDay.endTime,
          )}).`;
        }
      }
    }

    const overlap = closures.find((existing) => {
      const es = String(existing.startDate || '').slice(0, 10);
      const ee = String(existing.endDate || es).slice(0, 10);
      if (es > effectiveEnd || ee < startDate) return false;
      if (
        isPartialDay &&
        existing.isPartialDay &&
        startDate === effectiveEnd &&
        es === ee &&
        existing.startTime &&
        existing.endTime
      ) {
        return (
          toMinutes(startTime) < toMinutes(existing.endTime) &&
          toMinutes(endTime) > toMinutes(existing.startTime)
        );
      }
      return true;
    });
    if (overlap) {
      return `Overlaps existing closure "${overlap.reason || overlap.closureType}" (${formatShortDateLabel(
        overlap.startDate,
      )}).`;
    }

    return null;
  }, [
    startDate,
    endDate,
    isPartialDay,
    startTime,
    endTime,
    closures,
    salonByDay,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (validationWarning) {
      setFormError(validationWarning);
      return;
    }

    const parsed = closureFormSchema.safeParse({
      closureType,
      startDate,
      endDate: isPartialDay ? startDate : endDate,
      isPartialDay,
      startTime: isPartialDay ? startTime : undefined,
      endTime: isPartialDay ? endTime : undefined,
      reason,
      notes: notes.trim() || undefined,
    });
    if (!parsed.success) {
      setFormError(
        parsed.error.issues[0]?.message || 'Check holiday closure fields.',
      );
      return;
    }

    await onCreateClosure(parsed.data);
    setModalOpen(false);
  };

  const listToShow = tab === 'UPCOMING' ? upcomingClosures : pastClosures;
  const daysCount = computeLeaveDayCount(startDate, endDate);

  return (
    <Card className="p-3 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-400">
            <CalendarX2 size={14} />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-extrabold text-ink">
              Whole-Salon Holidays &amp; Closures
            </h2>
            <p className="truncate text-[11px] text-ink-muted">
              Closes the store completely &amp; updates WhatsApp bookings
            </p>
          </div>
        </div>

        <Button
          size="sm"
          disabled={busy}
          onClick={() => openClosureModal()}
        >
          <Plus size={13} /> Close Salon
        </Button>
      </div>

      {/* Plain-English Quick Actions Bar */}
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 rounded-xl border border-hairline bg-canvas/70 px-2.5 py-2">
        <span className="text-[10.5px] font-bold text-ink-muted">
          Quick Close:
        </span>
        <button
          type="button"
          onClick={() =>
            openClosureModal({
              type: 'EMERGENCY_CLOSURE',
              start: today,
              end: today,
              reason: 'Emergency Store Closure',
            })
          }
          className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 text-[10.5px] font-bold text-rose-700 transition hover:bg-rose-500/18 dark:text-rose-300"
        >
          Close Today
        </button>
        <button
          type="button"
          onClick={() =>
            openClosureModal({
              type: 'EMERGENCY_CLOSURE',
              start: today,
              end: today,
              reason: 'Closing Early Today',
              partial: true,
            })
          }
          className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[10.5px] font-bold text-amber-800 transition hover:bg-amber-500/18 dark:text-amber-200"
        >
          Half-Day / Early Close
        </button>
        <button
          type="button"
          onClick={() =>
            openClosureModal({
              type: 'HOLIDAY',
              start: tomorrow,
              end: tomorrow,
              reason: 'Planned Store Holiday',
            })
          }
          className="rounded-lg border border-hairline bg-surface px-2 py-0.5 text-[10.5px] font-bold text-ink-secondary transition hover:border-mintborder hover:text-ink"
        >
          Close Tomorrow
        </button>
      </div>

      {/* Upcoming / Past Segmented Switch */}
      <div className="mt-2.5 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setTab('UPCOMING')}
          className={`rounded-xl border px-2.5 py-1 text-[10.5px] font-bold transition ${
            tab === 'UPCOMING'
              ? 'border-mintborder bg-tint text-brand-text'
              : 'border-hairline bg-canvas text-ink-muted hover:text-ink'
          }`}
        >
          Active &amp; Upcoming ({upcomingClosures.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('PAST')}
          className={`rounded-xl border px-2.5 py-1 text-[10.5px] font-bold transition ${
            tab === 'PAST'
              ? 'border-mintborder bg-tint text-brand-text'
              : 'border-hairline bg-canvas text-ink-muted hover:text-ink'
          }`}
        >
          Past ({pastClosures.length})
        </button>
      </div>

      {listToShow.length === 0 ? (
        <div className="mt-3 rounded-2xl border border-dashed border-hairline bg-canvas px-4 py-6 text-center">
          <CalendarX2 size={20} className="mx-auto text-ink-muted" />
          <p className="mt-1.5 text-xs font-bold text-ink">
            {tab === 'UPCOMING'
              ? 'No Upcoming Salon Closures'
              : 'No Past Closures Recorded'}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            {tab === 'UPCOMING'
              ? 'Use Close Salon or tap a festival below to lock booking dates.'
              : 'Completed store holidays will appear here.'}
          </p>
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          {listToShow.map((c) => {
            const isPast = String(c.endDate || c.startDate).slice(0, 10) < today;
            const isActiveToday =
              String(c.startDate).slice(0, 10) <= today &&
              String(c.endDate || c.startDate).slice(0, 10) >= today;
            const meta =
              CLOSURE_TYPES.find((t) => t.value === c.closureType) ||
              CLOSURE_TYPES[3];
            const spanDays = computeLeaveDayCount(c.startDate, c.endDate);

            return (
              <div
                key={c.id}
                className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 ${
                  isActiveToday
                    ? 'border-rose-500/40 bg-rose-500/[0.08]'
                    : isPast
                      ? 'border-hairline/60 bg-canvas/50 opacity-75'
                      : 'border-hairline bg-canvas/85'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[9.5px] font-bold ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                    {isActiveToday ? (
                      <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[9.5px] font-extrabold text-rose-700 dark:text-rose-200">
                        Closed Today
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-1 truncate text-xs font-extrabold text-ink">
                    {c.reason || meta.label}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-ink-secondary">
                    <span>
                      {c.startDate === c.endDate
                        ? formatShortDateLabel(c.startDate)
                        : `${formatShortDateLabel(
                            c.startDate,
                          )} → ${formatShortDateLabel(c.endDate)}`}
                    </span>
                    <span className="text-ink-muted">·</span>
                    <span className="text-ink-muted">
                      {c.isPartialDay && c.startTime && c.endTime ? (
                        <span className="inline-flex items-center gap-1">
                          <Clock size={10} />
                          {formatTimeCompact12h(c.startTime)}–
                          {formatTimeCompact12h(c.endTime)}
                        </span>
                      ) : (
                        `${spanDays} ${spanDays === 1 ? 'Day' : 'Days'}`
                      )}
                    </span>
                  </div>
                </div>

                {!isPast ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setReopenTarget(c)}
                    className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-hairline bg-surface px-2.5 text-[10.5px] font-bold text-ink transition hover:border-emerald-500/50 hover:text-emerald-700 dark:hover:text-emerald-300"
                    title="Reopen salon dates"
                  >
                    <RotateCcw size={11} /> Reopen
                  </button>
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-1 text-[10.5px] font-semibold text-ink-muted">
                    <Lock size={10} /> Past
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Upcoming Festivals Quick-Add */}
      {upcomingHolidays.length > 0 ? (
        <div className="mt-3 border-t border-hairline/70 pt-2.5">
          <div className="mb-1.5 flex items-center gap-1 text-[10.5px] font-bold text-ink-muted">
            <Sparkles size={11} className="text-violet-500" /> Festival Calendar
            Quick-Close:
          </div>
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap">
            {upcomingHolidays.slice(0, 6).map((h) => (
              <button
                key={`${h.date}-${h.name}`}
                type="button"
                onClick={() =>
                  openClosureModal({
                    type: 'FESTIVAL',
                    start: h.date,
                    end: h.date,
                    reason: h.name,
                  })
                }
                className="shrink-0 rounded-xl border border-hairline bg-canvas px-2.5 py-1 text-[11px] font-bold text-ink transition hover:border-violet-500/40 hover:bg-violet-500/10"
              >
                + {h.name} ({formatShortDateLabel(h.date).slice(0, 6)})
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* Schedule Salon Holiday / Closure Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Schedule Salon Closure / Holiday"
        subtitle="Blocks bookings store-wide & notifies affected customers on WhatsApp"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* Closure Type Chips */}
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Closure Type
            </label>
            <div className="flex flex-wrap gap-1.5">
              {CLOSURE_TYPES.map((ct) => {
                const active = closureType === ct.value;
                return (
                  <button
                    key={ct.value}
                    type="button"
                    onClick={() => setClosureType(ct.value)}
                    className={`rounded-xl border px-2.5 py-1 text-[11px] font-bold transition ${
                      active
                        ? `${ct.badgeClass} ring-1 ring-current/25`
                        : 'border-hairline bg-canvas text-ink-secondary hover:text-ink'
                    }`}
                  >
                    {ct.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dates */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-bold text-ink">
                {isPartialDay ? 'Date' : 'From Date'}
              </label>
              <input
                type="date"
                min={today}
                value={startDate}
                onChange={(e) => {
                  const next = e.target.value;
                  setStartDate(next);
                  if (isPartialDay || endDate < next) setEndDate(next);
                }}
                className="h-10 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-semibold text-ink outline-none focus:border-brand"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-ink">
                To Date (
                {isPartialDay
                  ? 'Single Day'
                  : `${daysCount} ${daysCount === 1 ? 'Day' : 'Days'}`}
                )
              </label>
              <input
                type="date"
                min={startDate}
                disabled={isPartialDay}
                value={isPartialDay ? startDate : endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-10 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-semibold text-ink outline-none focus:border-brand disabled:opacity-55"
              />
            </div>
          </div>

          {/* Full Day vs Specific Hours */}
          <div className="rounded-xl border border-hairline bg-canvas p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-ink">
                  Closure Coverage
                </div>
                <p className="text-[11px] text-ink-muted">
                  Close all day or only specific hours (e.g. half-day)
                </p>
              </div>
              <div className="inline-flex rounded-xl border border-hairline bg-surface p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setIsPartialDay(false)}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    !isPartialDay
                      ? 'bg-brand text-white shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Full Day
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPartialDay(true);
                    setEndDate(startDate);
                  }}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    isPartialDay
                      ? 'bg-brand text-white shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Specific Hours
                </button>
              </div>
            </div>

            {isPartialDay ? (
              <div className="mt-3 border-t border-hairline/70 pt-2.5">
                <ShiftTimeRangeSelects
                  startLabel="Partial closure start"
                  endLabel="Partial closure end"
                  startValue={startTime}
                  endValue={endTime}
                  options={timeOptions}
                  onChangeStart={setStartTime}
                  onChangeEnd={setEndTime}
                  selectClassName="h-9 border-hairline bg-surface"
                  separator="to"
                />
              </div>
            ) : null}
          </div>

          {/* Reason + Notes */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-ink">
                Closure Reason *
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Diwali, Deep Cleaning"
                maxLength={120}
                className="h-9 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-medium text-ink outline-none focus:border-brand"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-ink">
                Internal Note (Optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional note..."
                maxLength={180}
                className="h-9 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-medium text-ink outline-none focus:border-brand"
              />
            </div>
          </div>

          {validationWarning ? (
            <div className="flex items-start gap-2 rounded-xl border border-amber-500/45 bg-amber-500/12 p-3 text-xs font-semibold text-amber-900 dark:text-amber-200">
              <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-600" />
              <span>{validationWarning}</span>
            </div>
          ) : (
            <p className="rounded-xl border border-hairline bg-canvas px-3 py-2 text-[11px] font-medium text-ink-secondary">
              Any existing customer bookings during this closure will receive
              automatic WhatsApp reschedule options.
            </p>
          )}

          {formError ? (
            <p className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300">
              {formError}
            </p>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-hairline pt-3">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              loading={busy}
              disabled={Boolean(validationWarning)}
            >
              Confirm Store Closure
            </Button>
          </div>
        </form>
      </Modal>

      {/* Confirm Reopen Store Modal */}
      <Modal
        open={Boolean(reopenTarget)}
        onClose={() => setReopenTarget(null)}
        title="Reopen Salon on These Dates?"
        subtitle={
          reopenTarget
            ? `${reopenTarget.reason || reopenTarget.closureType} · ${formatShortDateLabel(
                reopenTarget.startDate,
              )}`
            : ''
        }
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-4">
          <p className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs font-medium text-emerald-900 dark:text-emerald-200">
            Removing this closure immediately restores normal salon hours so
            clients can book slots on WhatsApp again.
          </p>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setReopenTarget(null)}
            >
              Keep Closed
            </Button>
            <Button
              size="sm"
              loading={busy}
              onClick={async () => {
                if (!reopenTarget) return;
                const id = reopenTarget.id;
                setReopenTarget(null);
                await onDeleteClosure(id);
              }}
            >
              Yes, Reopen Store
            </Button>
          </div>
        </div>
      </Modal>
    </Card>
  );
}
