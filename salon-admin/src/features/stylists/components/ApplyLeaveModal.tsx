import { useEffect, useId, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CalendarOff,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { stylistsApi } from '@/features/stylists/api';
import type {
  LeavePreviewConflict,
  SalonClosureRecord,
  SalonDayWorkingHour,
  StylistDayWorkingHour,
  StylistLeaveRecord,
  StylistLeaveType,
  StylistProfileRecord,
} from '@/features/stylists/types';
import {
  applyLeaveSchema,
  type ApplyLeaveFormInput,
} from '@/features/stylists/schemas';
import {
  build15MinTimeOptions,
  computeLeaveDayCount,
  evaluateClosureImpactForLeave,
  evaluateTeamCoverageImpact,
  findNextWorkingDateIso,
  findOverlappingLeave,
  formatShortDateLabel,
  LEAVE_TYPE_META,
  validateLeaveBoundariesClient,
  validatePartialLeaveShiftBounds,
} from '@/features/stylists/utils/break-and-leave-helpers';
import { toIsoLocalDate } from '@/features/stylists/utils/schedule-summary';
import { formatTime12h } from '@/lib/utils/date-time';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { TimeSlotSelect } from '@/components/ui/TimeSlotSelect';

interface ApplyLeaveModalProps {
  open: boolean;
  stylist: StylistProfileRecord | null;
  stylistHours?: StylistDayWorkingHour[];
  salonHours?: SalonDayWorkingHour[];
  closures?: SalonClosureRecord[];
  existingLeaves?: StylistLeaveRecord[];
  allStylists?: StylistProfileRecord[];
  serviceNameMap?: Map<string, string>;
  initialDate?: string;
  initialPartialDay?: boolean;
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (staffId: string, payload: ApplyLeaveFormInput) => Promise<unknown>;
}

const LEAVE_TYPE_OPTIONS: Array<{
  value: StylistLeaveType;
  shortLabel: string;
  activeClass: string;
}> = [
  {
    value: 'CASUAL_LEAVE',
    shortLabel: 'Casual',
    activeClass:
      'border-teal-500/50 bg-teal-500/15 text-teal-800 shadow-2xs dark:text-teal-200',
  },
  {
    value: 'SICK_LEAVE',
    shortLabel: 'Sick',
    activeClass:
      'border-rose-500/50 bg-rose-500/15 text-rose-800 shadow-2xs dark:text-rose-200',
  },
  {
    value: 'EMERGENCY_LEAVE',
    shortLabel: 'Emergency',
    activeClass:
      'border-orange-500/50 bg-orange-500/15 text-orange-800 shadow-2xs dark:text-orange-200',
  },
  {
    value: 'UNPAID_LEAVE',
    shortLabel: 'Unpaid',
    activeClass:
      'border-amber-500/50 bg-amber-500/15 text-amber-900 shadow-2xs dark:text-amber-200',
  },
  {
    value: 'OTHER',
    shortLabel: 'Other',
    activeClass:
      'border-indigo-500/50 bg-indigo-500/15 text-indigo-800 shadow-2xs dark:text-indigo-200',
  },
];

function getOffsetIso(daysFromToday: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + daysFromToday);
  return toIsoLocalDate(dt);
}

export function ApplyLeaveModal({
  open,
  stylist,
  stylistHours = [],
  salonHours = [],
  closures = [],
  existingLeaves = [],
  allStylists = [],
  serviceNameMap,
  initialDate,
  initialPartialDay = false,
  submitting = false,
  onClose,
  onSubmit,
}: ApplyLeaveModalProps) {
  const formId = useId();
  const today = toIsoLocalDate();
  const tomorrow = getOffsetIso(1);

  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [isPartialDay, setIsPartialDay] = useState(false);
  const [startTime, setStartTime] = useState('14:00');
  const [endTime, setEndTime] = useState('18:00');
  const [leaveType, setLeaveType] = useState<StylistLeaveType>('CASUAL_LEAVE');
  const [reason, setReason] = useState('');

  const [checkingPreview, setCheckingPreview] = useState(false);
  const [previewConflicts, setPreviewConflicts] = useState<LeavePreviewConflict[]>(
    [],
  );
  const [previewError, setPreviewError] = useState('');
  const [formError, setFormError] = useState('');

  const timeOptions = useMemo(() => build15MinTimeOptions(6, 23), []);

  const effectiveHours = useMemo(
    () => (stylistHours.length > 0 ? stylistHours : stylist?.workingHours || []),
    [stylistHours, stylist?.workingHours],
  );

  useEffect(() => {
    if (!open) return;
    const rawTarget = initialDate && initialDate >= today ? initialDate : today;
    const t = findNextWorkingDateIso(rawTarget, effectiveHours, closures);
    setStartDate(t);
    setEndDate(t);
    setIsPartialDay(Boolean(initialPartialDay));
    setStartTime('14:00');
    setEndTime('18:00');
    setLeaveType('CASUAL_LEAVE');
    setReason('');
    setPreviewConflicts([]);
    setPreviewError('');
    setFormError('');
  }, [
    open,
    stylist?.id,
    initialDate,
    initialPartialDay,
    today,
    effectiveHours,
    closures,
  ]);

  const effectiveLeaves = useMemo(
    () => (existingLeaves.length > 0 ? existingLeaves : stylist?.absences || []),
    [existingLeaves, stylist?.absences],
  );

  const shiftTimeOptions = useMemo(() => {
    if (!startDate) return timeOptions;
    const dt = new Date(`${startDate}T00:00:00`);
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
    const shift = effectiveHours.find((h) => h.dayOfWeek === dow);
    if (!shift || !shift.isWorking || shift.salonIsClosed) return timeOptions;
    const filtered = timeOptions.filter(
      (o) => o.value >= shift.startTime && o.value <= shift.endTime,
    );
    return filtered.length >= 2 ? filtered : timeOptions;
  }, [startDate, effectiveHours, timeOptions]);

  const toTimeOptions = useMemo(() => {
    const afterStart = shiftTimeOptions.filter((o) => o.value > startTime);
    return afterStart.length > 0 ? afterStart : shiftTimeOptions;
  }, [shiftTimeOptions, startTime]);

  const closureImpact = useMemo(
    () => evaluateClosureImpactForLeave(startDate, endDate, closures),
    [startDate, endDate, closures],
  );

  const blockingValidation = useMemo(() => {
    const boundary = validateLeaveBoundariesClient(
      startDate,
      endDate,
      effectiveHours,
    );
    if (boundary) return boundary;

    if (closureImpact.blockedBySingleClosure) {
      const cReason =
        closureImpact.blockedBySingleClosure.reason || 'Salon Holiday / Closure';
      return `Salon is closed on this date (${cReason}).`;
    }

    if (isPartialDay) {
      const partialErr = validatePartialLeaveShiftBounds(
        startDate,
        endDate,
        startTime,
        endTime,
        effectiveHours,
      );
      if (partialErr) return partialErr;
    }

    const overlap = findOverlappingLeave(
      {
        startDate,
        endDate,
        isPartialDay,
        startTime: isPartialDay ? startTime : undefined,
        endTime: isPartialDay ? endTime : undefined,
      },
      effectiveLeaves,
    );
    if (overlap) {
      const when =
        overlap.startDate === overlap.endDate
          ? formatShortDateLabel(overlap.startDate)
          : `${formatShortDateLabel(overlap.startDate)} – ${formatShortDateLabel(overlap.endDate)}`;
      return `Already on leave on ${when}${
        overlap.isPartialDay && overlap.startTime && overlap.endTime
          ? ` (${formatTime12h(overlap.startTime)}–${formatTime12h(overlap.endTime)})`
          : ''
      }.`;
    }

    return null;
  }, [
    startDate,
    endDate,
    effectiveHours,
    closureImpact.blockedBySingleClosure,
    isPartialDay,
    startTime,
    endTime,
    effectiveLeaves,
  ]);

  const teamCoverage = useMemo(() => {
    if (!stylist || allStylists.length === 0) return null;
    return evaluateTeamCoverageImpact({
      stylist,
      allStylists,
      salonHours,
      startDate,
      endDate,
      serviceNameMap,
    });
  }, [stylist, allStylists, salonHours, startDate, endDate, serviceNameMap]);

  // Live dry-run preview of existing customer bookings impacted by this leave
  useEffect(() => {
    if (!open || !stylist?.id || !startDate || !endDate || blockingValidation) {
      setPreviewConflicts([]);
      setPreviewError('');
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setCheckingPreview(true);
      setPreviewError('');
      try {
        const raw = await stylistsApi.previewLeave(stylist.id, {
          startDate,
          endDate,
        });
        if (cancelled) return;
        const filtered = isPartialDay
          ? raw.filter((c) => {
              const dt = new Date(c.startAt);
              if (Number.isNaN(dt.getTime())) return true;
              const hhmm = `${String(dt.getHours()).padStart(2, '0')}:${String(
                dt.getMinutes(),
              ).padStart(2, '0')}`;
              return hhmm >= startTime && hhmm < endTime;
            })
          : raw;
        setPreviewConflicts(filtered);
      } catch (err) {
        if (!cancelled) {
          setPreviewError(
            err instanceof Error ? err.message : 'Unable to check schedule impact.',
          );
          setPreviewConflicts([]);
        }
      } finally {
        if (!cancelled) setCheckingPreview(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    open,
    stylist?.id,
    startDate,
    endDate,
    isPartialDay,
    startTime,
    endTime,
    blockingValidation,
  ]);

  if (!stylist) return null;

  const daysCount = computeLeaveDayCount(startDate, endDate);
  const isTodayQuick = startDate === today && endDate === today;
  const isTomorrowQuick = startDate === tomorrow && endDate === tomorrow;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (blockingValidation) {
      setFormError(blockingValidation);
      return;
    }

    const parsed = applyLeaveSchema.safeParse({
      startDate,
      endDate: isPartialDay ? startDate : endDate,
      isPartialDay,
      startTime: isPartialDay ? startTime : undefined,
      endTime: isPartialDay ? endTime : undefined,
      leaveType,
      reason: reason.trim() || LEAVE_TYPE_META[leaveType].label,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || 'Check leave dates and times.');
      return;
    }

    await onSubmit(stylist.id, parsed.data);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Mark Leave · ${stylist.name}`}
      subtitle="Pick dates & hours to pause WhatsApp bookings"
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
            disabled={Boolean(blockingValidation)}
            className="flex-1 sm:flex-initial"
          >
            <CalendarOff size={14} /> Confirm Leave
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-3">
        {/* 1. Dates Card (Indigo Accent + Quick Today / Tomorrow Pills) */}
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

        {/* 2. Duration Type: Full Day vs Few Hours (Amber Accent) */}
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
              Full Day Off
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
              <Clock size={12} /> Few Hours Off
            </button>
          </div>

          {isPartialDay ? (
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
                  From Time
                </label>
                <TimeSlotSelect
                  label="From time"
                  value={startTime}
                  options={shiftTimeOptions}
                  onChange={(nextStart) => {
                    setStartTime(nextStart);
                    if (endTime <= nextStart) {
                      const nextValidEnd = shiftTimeOptions.find(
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
                  label="To time"
                  value={endTime}
                  options={toTimeOptions}
                  onChange={setEndTime}
                />
              </div>
            </div>
          ) : null}
        </div>

        {/* 3. Simple Leave Type Pills + Optional Single Reason Input */}
        <div className="space-y-2.5 rounded-2xl border border-hairline bg-canvas/55 p-3">
          <div>
            <label className="mb-1.5 block text-xs font-extrabold text-ink">
              Leave Type
            </label>
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
              {LEAVE_TYPE_OPTIONS.map((opt) => {
                const active = leaveType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setLeaveType(opt.value)}
                    className={`rounded-xl border px-2 py-1.5 text-[11px] font-bold transition ${
                      active
                        ? opt.activeClass
                        : 'border-hairline bg-surface text-ink-secondary hover:text-ink'
                    }`}
                  >
                    {opt.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-ink">
              Note / Reason (Optional)
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Family function, doctor visit..."
              maxLength={120}
              className="h-9 w-full rounded-xl border border-hairline bg-surface px-3 text-xs font-medium text-ink outline-none focus:border-brand"
            />
          </div>
        </div>

        {/* Skipped Store Holidays Notice */}
        {!closureImpact.blockedBySingleClosure &&
        closureImpact.skippedHolidays.length > 0 ? (
          <div className="flex items-start gap-2 rounded-xl border border-violet-500/35 bg-violet-500/10 px-3 py-2 text-[11px] font-semibold text-violet-900 dark:text-violet-200">
            <Info size={14} className="mt-0.5 shrink-0 text-violet-600" />
            <span>
              Includes {closureImpact.skippedHolidays.length} salon holiday date
              {closureImpact.skippedHolidays.length > 1 ? 's' : ''} (
              {closureImpact.skippedHolidays[0].reason}).
            </span>
          </div>
        ) : null}

        {/* Team Coverage Advisory */}
        {teamCoverage && !blockingValidation ? (
          <div
            className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-[11px] font-semibold ${
              teamCoverage.riskLevel === 'ZERO_BACKUP'
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-200'
                : teamCoverage.riskLevel === 'LOW'
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200'
                  : 'border-hairline bg-canvas text-ink-secondary'
            }`}
          >
            {teamCoverage.riskLevel === 'SAFE' ? (
              <Users size={14} className="mt-0.5 shrink-0 text-emerald-600" />
            ) : (
              <ShieldAlert
                size={14}
                className={`mt-0.5 shrink-0 ${
                  teamCoverage.riskLevel === 'ZERO_BACKUP'
                    ? 'text-rose-600'
                    : 'text-amber-600'
                }`}
              />
            )}
            <span>{teamCoverage.summaryText}</span>
          </div>
        ) : null}

        {/* Live Booking Conflict Preview */}
        {blockingValidation ? (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/45 bg-amber-500/12 px-3 py-2.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-600" />
            <span>{blockingValidation}</span>
          </div>
        ) : checkingPreview ? (
          <div className="flex items-center gap-2 rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs font-semibold text-ink-muted">
            <Loader2 size={14} className="animate-spin text-brand" />
            Checking appointments on selected dates...
          </div>
        ) : previewError ? (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
            {previewError}
          </div>
        ) : previewConflicts.length > 0 ? (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs">
            <div className="flex items-center gap-1.5 font-extrabold text-rose-800 dark:text-rose-200">
              <AlertTriangle size={14} />
              {previewConflicts.length} upcoming booking
              {previewConflicts.length === 1 ? '' : 's'} affected
            </div>
            <p className="mt-0.5 text-[11px] text-rose-700/90 dark:text-rose-300">
              Affected clients will receive an automatic reschedule notice.
            </p>
            <div className="mt-2 max-h-24 space-y-1 overflow-y-auto">
              {previewConflicts.slice(0, 4).map((c) => {
                const dt = new Date(c.startAt);
                const hhmm = `${String(dt.getHours()).padStart(2, '0')}:${String(
                  dt.getMinutes(),
                ).padStart(2, '0')}`;
                return (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-lg bg-surface/80 px-2 py-1 text-[11px] font-semibold text-ink"
                  >
                    <span className="truncate">
                      {c.customerName} · {c.serviceName}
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
            Ready to block — no existing appointments conflict.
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
