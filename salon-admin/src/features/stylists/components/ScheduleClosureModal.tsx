import { useEffect, useId, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CalendarX2,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  MoreHorizontal,
  PartyPopper,
  ShieldAlert,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { bookingsApi } from '@/features/bookings/api';
import type { BookingRecord } from '@/features/bookings/types';
import type {
  ClosureMutationResult,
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
} from '@/features/stylists/utils/break-and-leave-helpers';
import {
  filterBookingsImpactedByClosure,
  formatClosureBookingServicesSummary,
  validateSalonClosureInput,
} from '@/features/stylists/utils/salon-closure-helpers';
import { toIsoLocalDate } from '@/features/stylists/utils/schedule-summary';
import { formatTime12h } from '@/lib/utils/date-time';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { TimeSlotSelect } from '@/components/ui/TimeSlotSelect';

export interface ClosurePresetDraft {
  type: SalonClosureType;
  startDate: string;
  endDate: string;
  reason: string;
  isPartialDay?: boolean;
}

interface ScheduleClosureModalProps {
  open: boolean;
  preset?: ClosurePresetDraft | null;
  closures: SalonClosureRecord[];
  salonHours: SalonDayWorkingHour[];
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: ClosureFormInput) => Promise<ClosureMutationResult>;
}

type ClosureOptionKey =
  | 'HOLIDAY'
  | 'FESTIVAL'
  | 'EMERGENCY_CLOSURE'
  | 'MAINTENANCE'
  | 'OTHER';

const CLOSURE_TYPES: Array<{
  key: ClosureOptionKey;
  value: SalonClosureType;
  label: string;
  defaultReason: string;
  suggestions: string[];
  icon: typeof Sparkles;
  activeClass: string;
}> = [
  {
    key: 'HOLIDAY',
    value: 'HOLIDAY',
    label: 'Holiday',
    defaultReason: 'Planned Store Holiday',
    suggestions: ['Personal Holiday', 'Team Off Day', 'Family Event'],
    icon: Sparkles,
    activeClass:
      'border-teal-500/50 bg-teal-500/15 text-teal-800 shadow-2xs dark:text-teal-200',
  },
  {
    key: 'FESTIVAL',
    value: 'FESTIVAL',
    label: 'Festival',
    defaultReason: 'Festival Holiday',
    suggestions: ['Diwali Holiday', 'Holi Closed', 'Public Holiday'],
    icon: PartyPopper,
    activeClass:
      'border-violet-500/50 bg-violet-500/15 text-violet-800 shadow-2xs dark:text-violet-200',
  },
  {
    key: 'EMERGENCY_CLOSURE',
    value: 'EMERGENCY_CLOSURE',
    label: 'Emergency',
    defaultReason: 'Emergency Store Closure',
    suggestions: ['Power / Water Cut', 'Medical Emergency', 'Staff Short'],
    icon: ShieldAlert,
    activeClass:
      'border-rose-500/50 bg-rose-500/15 text-rose-800 shadow-2xs dark:text-rose-200',
  },
  {
    key: 'MAINTENANCE',
    value: 'OTHER',
    label: 'Maintenance',
    defaultReason: 'Maintenance & Cleaning',
    suggestions: ['Deep Cleaning', 'Renovation', 'Equipment Repair'],
    icon: Wrench,
    activeClass:
      'border-amber-500/50 bg-amber-500/15 text-amber-900 shadow-2xs dark:text-amber-200',
  },
  {
    key: 'OTHER',
    value: 'OTHER',
    label: 'Other',
    defaultReason: 'Salon Closed',
    suggestions: ['Private Event', 'Training Session', 'Personal Work'],
    icon: MoreHorizontal,
    activeClass:
      'border-indigo-500/50 bg-indigo-500/15 text-indigo-800 shadow-2xs dark:text-indigo-200',
  },
];

function getOffsetIso(daysFromToday: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + daysFromToday);
  return toIsoLocalDate(dt);
}

export function ScheduleClosureModal({
  open,
  preset,
  closures,
  salonHours,
  submitting = false,
  onClose,
  onSubmit,
}: ScheduleClosureModalProps) {
  const formId = useId();
  const now = new Date();
  const today = toIsoLocalDate(now);
  const tomorrow = getOffsetIso(1);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const [selectedOption, setSelectedOption] =
    useState<ClosureOptionKey>('HOLIDAY');
  const [closureType, setClosureType] = useState<SalonClosureType>('HOLIDAY');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [isPartialDay, setIsPartialDay] = useState(false);
  const [startTime, setStartTime] = useState('14:00');
  const [endTime, setEndTime] = useState('19:00');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState('');

  const [checkingBookings, setCheckingBookings] = useState(false);
  const [impactedBookings, setImpactedBookings] = useState<BookingRecord[]>([]);
  const [previewUnavailable, setPreviewUnavailable] = useState(false);

  const timeOptions = useMemo(() => build15MinTimeOptions(6, 23), []);

  useEffect(() => {
    if (!open) return;
    const s =
      preset?.startDate && preset.startDate >= today ? preset.startDate : today;
    const initType = preset?.type || 'HOLIDAY';
    setSelectedOption(initType);
    setClosureType(initType);
    setStartDate(s);
    setEndDate(preset?.endDate && preset.endDate >= s ? preset.endDate : s);
    setIsPartialDay(Boolean(preset?.isPartialDay));
    setStartTime('14:00');
    setEndTime('19:00');
    setReason(preset?.reason || '');
    setFormError('');
    setImpactedBookings([]);
    setPreviewUnavailable(false);
  }, [open, preset, today]);

  const activeTypeMeta =
    CLOSURE_TYPES.find((t) => t.key === selectedOption) || CLOSURE_TYPES[0];

  const validationWarning = useMemo(
    () =>
      validateSalonClosureInput({
        startDate,
        endDate,
        isPartialDay,
        startTime,
        endTime,
        closures,
        salonHours,
        todayIso: today,
        nowMinutes,
      }),
    [
      startDate,
      endDate,
      isPartialDay,
      startTime,
      endTime,
      closures,
      salonHours,
      today,
      nowMinutes,
    ],
  );

  // Live preview of existing salon-wide customer bookings on target dates
  useEffect(() => {
    const effectiveEnd = isPartialDay ? startDate : endDate;
    if (!open || !startDate || !effectiveEnd || validationWarning) {
      setImpactedBookings([]);
      setPreviewUnavailable(false);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setCheckingBookings(true);
      setPreviewUnavailable(false);
      try {
        const list = await bookingsApi.getAppointmentsRange({
          startDate,
          endDate: effectiveEnd,
        });
        if (cancelled) return;
        const active = filterBookingsImpactedByClosure(list, {
          isPartialDay,
          startTime,
          endTime,
        });
        setImpactedBookings(active);
      } catch {
        if (!cancelled) {
          setPreviewUnavailable(true);
          setImpactedBookings([]);
        }
      } finally {
        if (!cancelled) setCheckingBookings(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    open,
    startDate,
    endDate,
    isPartialDay,
    startTime,
    endTime,
    validationWarning,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (validationWarning) {
      setFormError(validationWarning);
      return;
    }

    const finalReason = reason.trim() || activeTypeMeta.defaultReason;

    const parsed = closureFormSchema.safeParse({
      closureType,
      startDate,
      endDate: isPartialDay ? startDate : endDate,
      isPartialDay,
      startTime: isPartialDay ? startTime : undefined,
      endTime: isPartialDay ? endTime : undefined,
      reason: finalReason,
    });

    if (!parsed.success) {
      setFormError(
        parsed.error.issues[0]?.message || 'Check closure dates and timing.',
      );
      return;
    }

    try {
      await onSubmit(parsed.data);
      onClose();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Could not save salon closure right now. Please try again.',
      );
    }
  };

  const daysCount = computeLeaveDayCount(startDate, endDate);
  const isTodayQuick = startDate === today && endDate === today;
  const isTomorrowQuick = startDate === tomorrow && endDate === tomorrow;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Close Salon"
      subtitle="Pick dates & hours to pause bookings on WhatsApp"
      hideSubtitleOnMobile
      maxWidthClass="max-w-lg"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={onClose}
            className="flex-1 sm:flex-initial"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form={formId}
            size="sm"
            loading={submitting}
            disabled={Boolean(validationWarning)}
            className="flex-1 whitespace-nowrap sm:flex-initial"
          >
            <CalendarX2 size={14} /> Close Salon
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-3">
        {/* 1. Select Dates (Indigo Accent + Today / Tomorrow Pills) */}
        <div className="rounded-2xl border border-indigo-500/25 bg-gradient-to-br from-indigo-500/[0.06] via-surface to-surface p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-ink">
              <CalendarDays
                size={13}
                className="text-indigo-600 dark:text-indigo-400"
              />
              Select Dates
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setFormError('');
                  setStartDate(today);
                  setEndDate(today);
                }}
                className={`rounded-lg border px-2 py-0.5 text-[10.5px] font-bold transition ${
                  isTodayQuick
                    ? 'border-indigo-500/45 bg-indigo-500/15 text-indigo-800 dark:text-indigo-200'
                    : 'border-hairline bg-surface text-ink-secondary hover:text-ink'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => {
                  setFormError('');
                  setStartDate(tomorrow);
                  setEndDate(tomorrow);
                }}
                className={`rounded-lg border px-2 py-0.5 text-[10.5px] font-bold transition ${
                  isTomorrowQuick
                    ? 'border-indigo-500/45 bg-indigo-500/15 text-indigo-800 dark:text-indigo-200'
                    : 'border-hairline bg-surface text-ink-secondary hover:text-ink'
                }`}
              >
                Tomorrow
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
                {isPartialDay ? 'Date' : 'From'}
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
                className="h-9 w-full rounded-xl border border-hairline bg-surface px-2.5 text-xs font-bold tabular-nums text-ink outline-none focus:border-brand"
              />
            </div>

            <div>
              <label className="mb-1 block text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
                To ({isPartialDay ? '1 Day' : `${daysCount} ${daysCount === 1 ? 'Day' : 'Days'}`})
              </label>
              <input
                type="date"
                min={startDate}
                disabled={isPartialDay}
                value={isPartialDay ? startDate : endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-9 w-full rounded-xl border border-hairline bg-surface px-2.5 text-xs font-bold tabular-nums text-ink outline-none focus:border-brand disabled:opacity-55"
              />
            </div>
          </div>
        </div>

        {/* 2. Duration Type: Full Day Closed vs Few Hours Closed (Amber Accent) */}
        <div className="rounded-2xl border border-amber-500/25 bg-gradient-to-br from-amber-500/[0.06] via-surface to-surface p-3">
          <div className="grid h-9 grid-cols-2 gap-1 rounded-xl border border-hairline bg-surface p-0.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => setIsPartialDay(false)}
              className={`flex items-center justify-center rounded-[10px] transition ${
                !isPartialDay
                  ? 'bg-brand text-white shadow-sm'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              Full Day Closed
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPartialDay(true);
                setEndDate(startDate);
              }}
              className={`flex items-center justify-center gap-1 rounded-[10px] transition ${
                isPartialDay
                  ? 'bg-amber-500 text-white shadow-sm'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <Clock size={12} /> Few Hours Closed
            </button>
          </div>

          {isPartialDay ? (
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
                  From Time
                </label>
                <TimeSlotSelect
                  label="Closure start time"
                  value={startTime}
                  options={timeOptions}
                  onChange={(nextStart) => {
                    setStartTime(nextStart);
                    if (endTime <= nextStart) {
                      const nextValidEnd = timeOptions.find(
                        (o) => o.value > nextStart,
                      );
                      if (nextValidEnd) setEndTime(nextValidEnd.value);
                    }
                  }}
                />
              </div>
              <div>
                <label className="mb-1 block text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
                  To Time
                </label>
                <TimeSlotSelect
                  label="Closure end time"
                  value={endTime}
                  options={
                    timeOptions.filter((o) => o.value > startTime).length > 0
                      ? timeOptions.filter((o) => o.value > startTime)
                      : timeOptions
                  }
                  onChange={setEndTime}
                />
              </div>
            </div>
          ) : null}
        </div>

        {/* 3. Closure Type (Includes Holiday, Festival, Emergency, Other) + Optional Note */}
        <div className="space-y-2.5 rounded-2xl border border-hairline bg-canvas/55 p-3">
          <div>
            <label className="mb-1.5 block text-xs font-extrabold text-ink">
              Why are you closing?
            </label>
            <div className="flex flex-wrap gap-1.5">
              {CLOSURE_TYPES.map((ct) => {
                const active = selectedOption === ct.key;
                const Icon = ct.icon;
                return (
                  <button
                    key={ct.key}
                    type="button"
                    onClick={() => {
                      setSelectedOption(ct.key);
                      setClosureType(ct.value);
                      setFormError('');
                    }}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
                      active
                        ? ct.activeClass
                        : 'border-hairline bg-surface text-ink-secondary hover:text-ink'
                    }`}
                  >
                    <Icon size={12} className="shrink-0" />
                    <span>{ct.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-ink">
              Reason / Note (Optional)
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={`e.g. ${activeTypeMeta.suggestions[0]}...`}
              maxLength={120}
              className="h-9 w-full rounded-xl border border-hairline bg-surface px-3 text-xs font-medium text-ink outline-none focus:border-brand"
            />
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {activeTypeMeta.suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setReason(s)}
                  className={`rounded-lg border px-2 py-0.5 text-[10.5px] font-bold transition ${
                    reason === s
                      ? 'border-brand bg-tint text-brand-text'
                      : 'border-hairline bg-surface text-ink-muted hover:border-mintborder hover:text-ink'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 4. Live Booking Impact / Validation Banner */}
        {validationWarning ? (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/45 bg-amber-500/12 px-3 py-2.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-600" />
            <span>{validationWarning}</span>
          </div>
        ) : checkingBookings ? (
          <div className="flex items-center gap-2 rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs font-semibold text-ink-muted">
            <Loader2 size={14} className="animate-spin text-brand" />
            Checking booked customer appointments...
          </div>
        ) : previewUnavailable ? (
          <div className="flex items-center gap-2 rounded-xl border border-hairline bg-canvas px-3 py-2 text-[11px] font-medium text-ink-secondary">
            <Info size={14} className="shrink-0 text-brand" />
            Conflicting customer bookings will be auto-notified on WhatsApp.
          </div>
        ) : impactedBookings.length > 0 ? (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs">
            <div className="flex items-center gap-1.5 font-extrabold text-rose-800 dark:text-rose-200">
              <AlertTriangle size={14} />
              {impactedBookings.length} active customer booking
              {impactedBookings.length === 1 ? '' : 's'} affected
            </div>
            <p className="mt-0.5 text-[11px] text-rose-700/90 dark:text-rose-300">
              Confirming automatically sends WhatsApp reschedule notices.
            </p>
            <div className="mt-2 max-h-24 space-y-1 overflow-y-auto">
              {impactedBookings.slice(0, 4).map((b) => {
                const dt = new Date(b.startAt);
                const hhmm = `${String(dt.getHours()).padStart(2, '0')}:${String(
                  dt.getMinutes(),
                ).padStart(2, '0')}`;
                return (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-surface/85 px-2 py-1 text-[11px] font-semibold text-ink"
                  >
                    <span className="truncate">
                      {b.customer?.name || 'Client'} ·{' '}
                      {formatClosureBookingServicesSummary(b)}
                    </span>
                    <span className="shrink-0 tabular-nums text-ink-muted">
                      {formatTime12h(hhmm)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/[0.09] px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 size={14} className="shrink-0 text-emerald-600" />
            Ready to close — no conflicting customer bookings.
          </div>
        )}

        {formError ? (
          <p className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300">
            {formError}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
