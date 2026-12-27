import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarX2,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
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
import { ShiftTimeRangeSelects } from '@/features/stylists/components/StylistWorkingHoursTab';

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

const CLOSURE_TYPES: Array<{
  value: SalonClosureType;
  label: string;
  defaultReason: string;
  suggestions: string[];
  icon: typeof Sparkles;
  activeClass: string;
}> = [
  {
    value: 'HOLIDAY',
    label: 'Holiday',
    defaultReason: 'Planned Store Holiday',
    suggestions: ['Personal Holiday', 'Team Off Day', 'Family Event'],
    icon: Sparkles,
    activeClass:
      'border-indigo-500/50 bg-indigo-500/12 text-indigo-800 ring-1 ring-indigo-500/25 dark:text-indigo-200',
  },
  {
    value: 'FESTIVAL',
    label: 'Festival',
    defaultReason: 'Festival Holiday',
    suggestions: ['Diwali Holiday', 'Holi Closed', 'Public Holiday'],
    icon: PartyPopper,
    activeClass:
      'border-violet-500/50 bg-violet-500/12 text-violet-800 ring-1 ring-violet-500/25 dark:text-violet-200',
  },
  {
    value: 'EMERGENCY_CLOSURE',
    label: 'Emergency',
    defaultReason: 'Emergency Store Closure',
    suggestions: ['Power / Water Cut', 'Medical Emergency', 'Staff Short'],
    icon: ShieldAlert,
    activeClass:
      'border-rose-500/50 bg-rose-500/12 text-rose-800 ring-1 ring-rose-500/25 dark:text-rose-200',
  },
  {
    value: 'OTHER',
    label: 'Maintenance',
    defaultReason: 'Maintenance & Cleaning',
    suggestions: ['Deep Cleaning', 'Renovation', 'Equipment Service'],
    icon: Wrench,
    activeClass:
      'border-amber-500/50 bg-amber-500/12 text-amber-900 ring-1 ring-amber-500/25 dark:text-amber-200',
  },
];

export function ScheduleClosureModal({
  open,
  preset,
  closures,
  salonHours,
  submitting = false,
  onClose,
  onSubmit,
}: ScheduleClosureModalProps) {
  const now = new Date();
  const today = toIsoLocalDate(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const [closureType, setClosureType] = useState<SalonClosureType>('HOLIDAY');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [isPartialDay, setIsPartialDay] = useState(false);
  const [startTime, setStartTime] = useState('14:00');
  const [endTime, setEndTime] = useState('19:00');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [showNoteField, setShowNoteField] = useState(false);
  const [formError, setFormError] = useState('');

  const [checkingBookings, setCheckingBookings] = useState(false);
  const [impactedBookings, setImpactedBookings] = useState<BookingRecord[]>([]);
  const [previewUnavailable, setPreviewUnavailable] = useState(false);

  const timeOptions = useMemo(() => build15MinTimeOptions(6, 23), []);

  useEffect(() => {
    if (!open) return;
    const s = preset?.startDate && preset.startDate >= today ? preset.startDate : today;
    setClosureType(preset?.type || 'HOLIDAY');
    setStartDate(s);
    setEndDate(preset?.endDate && preset.endDate >= s ? preset.endDate : s);
    setIsPartialDay(Boolean(preset?.isPartialDay));
    setStartTime('14:00');
    setEndTime('19:00');
    setReason(preset?.reason || '');
    setNotes('');
    setShowNoteField(false);
    setFormError('');
    setImpactedBookings([]);
    setPreviewUnavailable(false);
  }, [open, preset, today]);

  const activeTypeMeta =
    CLOSURE_TYPES.find((t) => t.value === closureType) || CLOSURE_TYPES[0];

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
    [startDate, endDate, isPartialDay, startTime, endTime, closures, salonHours, today, nowMinutes],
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
  }, [open, startDate, endDate, isPartialDay, startTime, endTime, validationWarning]);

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
      notes: notes.trim() || undefined,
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

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Close Salon"
      subtitle="Lock bookings & automatically update booked customers on WhatsApp"
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Step 1: Closure Reason Type (clean 2x2 mobile / 4-col desktop grid) */}
        <div>
          <label className="mb-1.5 block text-xs font-extrabold text-ink">
            Why are you closing?
          </label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {CLOSURE_TYPES.map((ct) => {
              const active = closureType === ct.value;
              const Icon = ct.icon;
              return (
                <button
                  key={ct.value}
                  type="button"
                  onClick={() => {
                    setClosureType(ct.value);
                    setFormError('');
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-bold transition ${
                    active
                      ? ct.activeClass
                      : 'border-hairline bg-canvas text-ink-secondary hover:border-mintborder hover:text-ink'
                  }`}
                >
                  <Icon size={13} className="shrink-0" />
                  <span className="truncate">{ct.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: Dates & Full-Day vs Specific Hours */}
        <div className="space-y-3 rounded-2xl border border-hairline bg-canvas/70 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-ink">
              When is the salon closed?
            </span>
            {!isPartialDay ? (
              <span className="rounded-full bg-surface px-2 py-0.5 text-[10.5px] font-bold text-ink-secondary">
                {daysCount} {daysCount === 1 ? 'Day' : 'Days'}
              </span>
            ) : (
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-bold text-amber-800 dark:text-amber-200">
                Half-Day
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-ink-muted">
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
                className="h-9 w-full rounded-xl border border-hairline bg-surface px-2.5 text-xs font-bold text-ink outline-none focus:border-brand"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-ink-muted">
                To Date
              </label>
              <input
                type="date"
                min={startDate}
                disabled={isPartialDay}
                value={isPartialDay ? startDate : endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-9 w-full rounded-xl border border-hairline bg-surface px-2.5 text-xs font-bold text-ink outline-none focus:border-brand disabled:opacity-50"
              />
            </div>
          </div>

          {/* Non-wrapping Segmented Switch */}
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-hairline bg-surface p-1">
            <button
              type="button"
              onClick={() => setIsPartialDay(false)}
              className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-bold transition ${
                !isPartialDay
                  ? 'bg-brand text-white shadow-sm'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <CalendarX2 size={12} /> Full Day
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPartialDay(true);
                setEndDate(startDate);
              }}
              className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-bold transition ${
                isPartialDay
                  ? 'bg-brand text-white shadow-sm'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Clock size={12} /> Specific Hours
            </button>
          </div>

          {isPartialDay ? (
            <div className="border-t border-hairline/70 pt-2.5">
              <label className="mb-1 block text-[11px] font-bold text-ink-muted">
                Closed Hours Window
              </label>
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

        {/* Step 3: Optional Label + Quick Suggestions */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-extrabold text-ink">
              Closure Title{' '}
              <span className="font-medium text-ink-muted">(Optional)</span>
            </label>
            {!showNoteField ? (
              <button
                type="button"
                onClick={() => setShowNoteField(true)}
                className="text-[11px] font-bold text-brand-text hover:underline"
              >
                + Add internal note
              </button>
            ) : null}
          </div>

          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={activeTypeMeta.defaultReason}
            maxLength={120}
            className="h-9 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-semibold text-ink outline-none focus:border-brand"
          />

          <div className="flex flex-wrap gap-1.5">
            {activeTypeMeta.suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setReason(s)}
                className={`rounded-lg border px-2 py-0.5 text-[10.5px] font-bold transition ${
                  reason === s
                    ? 'border-brand bg-tint text-brand-text'
                    : 'border-hairline bg-canvas text-ink-muted hover:border-mintborder hover:text-ink'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          {showNoteField ? (
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Internal note for desk staff..."
              maxLength={180}
              className="h-9 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-medium text-ink outline-none focus:border-brand"
            />
          ) : null}
        </div>

        {/* Step 4: Clean Validation / Booking Impact Card */}
        {validationWarning ? (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/45 bg-amber-500/12 p-3 text-xs font-semibold text-amber-900 dark:text-amber-200">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-600" />
            <span>{validationWarning}</span>
          </div>
        ) : checkingBookings ? (
          <div className="flex items-center gap-2 rounded-xl border border-hairline bg-canvas px-3 py-2.5 text-xs font-semibold text-ink-muted">
            <Loader2 size={14} className="animate-spin text-brand" />
            Checking booked customer appointments...
          </div>
        ) : previewUnavailable ? (
          <div className="flex items-center gap-2 rounded-xl border border-hairline bg-canvas px-3 py-2 text-[11px] font-medium text-ink-secondary">
            <Info size={14} className="shrink-0 text-brand" />
            Any conflicting customer bookings will be auto-notified on WhatsApp when you confirm.
          </div>
        ) : impactedBookings.length > 0 ? (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs">
            <div className="flex items-center gap-1.5 font-extrabold text-rose-800 dark:text-rose-200">
              <AlertTriangle size={14} />
              {impactedBookings.length} active customer booking
              {impactedBookings.length === 1 ? '' : 's'} affected
            </div>
            <p className="mt-0.5 text-[11px] text-rose-700/90 dark:text-rose-300">
              Confirming automatically sends WhatsApp reschedule choices to these clients.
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
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 size={14} className="shrink-0 text-emerald-600" />
            No active customer appointments conflict with these dates.
          </div>
        )}

        {formError ? (
          <p className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300">
            {formError}
          </p>
        ) : null}

        <div className="flex items-center justify-end gap-2 border-t border-hairline pt-3">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            loading={submitting}
            disabled={Boolean(validationWarning)}
          >
            <CalendarX2 size={14} /> Confirm Close Salon
          </Button>
        </div>
      </form>
    </Modal>
  );
}
