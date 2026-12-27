import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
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

const LEAVE_TYPES: StylistLeaveType[] = [
  'CASUAL_LEAVE',
  'SICK_LEAVE',
  'EMERGENCY_LEAVE',
  'UNPAID_LEAVE',
  'OTHER',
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
  const today = toIsoLocalDate();
  const tomorrow = getOffsetIso(1);

  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [isPartialDay, setIsPartialDay] = useState(false);
  const [startTime, setStartTime] = useState('14:00');
  const [endTime, setEndTime] = useState('18:00');
  const [leaveType, setLeaveType] = useState<StylistLeaveType>('CASUAL_LEAVE');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');

  const [checkingPreview, setCheckingPreview] = useState(false);
  const [previewConflicts, setPreviewConflicts] = useState<LeavePreviewConflict[]>(
    [],
  );
  const [previewError, setPreviewError] = useState('');
  const [formError, setFormError] = useState('');

  const timeOptions = useMemo(() => build15MinTimeOptions(6, 23), []);

  useEffect(() => {
    if (!open) return;
    const t = initialDate && initialDate >= today ? initialDate : today;
    setStartDate(t);
    setEndDate(t);
    setIsPartialDay(Boolean(initialPartialDay));
    setStartTime('14:00');
    setEndTime('18:00');
    setLeaveType('CASUAL_LEAVE');
    setReason('');
    setNotes('');
    setPreviewConflicts([]);
    setPreviewError('');
    setFormError('');
  }, [open, stylist?.id, initialDate, initialPartialDay, today]);

  const effectiveHours = useMemo(
    () => (stylistHours.length > 0 ? stylistHours : stylist?.workingHours || []),
    [stylistHours, stylist?.workingHours],
  );

  const effectiveLeaves = useMemo(
    () => (existingLeaves.length > 0 ? existingLeaves : stylist?.absences || []),
    [existingLeaves, stylist?.absences],
  );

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
      return `The salon is already closed on this date (${cReason}). Leave cannot be recorded on store holidays.`;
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
      return `Overlaps existing active leave on ${when}${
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

  const applyPreset = (preset: 'TODAY_EMERGENCY' | 'TOMORROW') => {
    setFormError('');
    if (preset === 'TODAY_EMERGENCY') {
      setStartDate(today);
      setEndDate(today);
      setIsPartialDay(false);
      setLeaveType('EMERGENCY_LEAVE');
      if (!reason.trim()) setReason('Emergency absence today');
    } else {
      setStartDate(tomorrow);
      setEndDate(tomorrow);
      setIsPartialDay(false);
      if (leaveType === 'EMERGENCY_LEAVE') setLeaveType('CASUAL_LEAVE');
    }
  };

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
      notes: notes.trim() || undefined,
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
      subtitle="Block full day(s) or specific hours on the booking calendar"
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        {/* One-Tap Quick Presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
            Quick:
          </span>
          <button
            type="button"
            onClick={() => applyPreset('TODAY_EMERGENCY')}
            className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1 text-[11px] font-bold text-rose-700 transition hover:bg-rose-500/18 dark:text-rose-300"
          >
            Today (Emergency)
          </button>
          <button
            type="button"
            onClick={() => applyPreset('TOMORROW')}
            className="rounded-lg border border-hairline bg-canvas px-2.5 py-1 text-[11px] font-bold text-ink-secondary transition hover:border-mintborder hover:text-ink"
          >
            Tomorrow
          </button>
        </div>

        {/* Leave Type Chips */}
        <div>
          <label className="mb-1.5 block text-xs font-bold text-ink">
            Reason Category
          </label>
          <div className="flex flex-wrap gap-1.5">
            {LEAVE_TYPES.map((lt) => {
              const active = leaveType === lt;
              const meta = LEAVE_TYPE_META[lt];
              return (
                <button
                  key={lt}
                  type="button"
                  onClick={() => setLeaveType(lt)}
                  className={`rounded-xl border px-2.5 py-1 text-[11px] font-bold transition ${
                    active
                      ? `${meta.badgeClass} ring-1 ring-current/25`
                      : 'border-hairline bg-canvas text-ink-secondary hover:text-ink'
                  }`}
                >
                  {meta.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Date Range */}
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
              To Date ({isPartialDay ? 'Single Day' : `${daysCount} ${daysCount === 1 ? 'Day' : 'Days'}`})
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
              <div className="text-xs font-bold text-ink">Time Coverage</div>
              <p className="text-[11px] text-ink-muted">
                Block the entire shift or just a few hours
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
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-hairline/70 pt-2.5">
              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-bold text-ink-secondary">
                  <Clock size={11} /> Start Time
                </label>
                <select
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="h-9 w-full rounded-xl border border-hairline bg-surface px-2.5 text-xs font-semibold text-ink outline-none focus:border-brand"
                >
                  {timeOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-bold text-ink-secondary">
                  <Clock size={11} /> End Time
                </label>
                <select
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="h-9 w-full rounded-xl border border-hairline bg-surface px-2.5 text-xs font-semibold text-ink outline-none focus:border-brand"
                >
                  {timeOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : null}
        </div>

        {/* Reason + Internal Note */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-ink">
              Reason (Optional)
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Family function..."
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
              placeholder="Front desk handoff..."
              maxLength={180}
              className="h-9 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-medium text-ink outline-none focus:border-brand"
            />
          </div>
        </div>

        {/* Skipped Store Holidays Notice inside Multi-Day Range */}
        {!closureImpact.blockedBySingleClosure &&
        closureImpact.skippedHolidays.length > 0 ? (
          <div className="flex items-start gap-2 rounded-xl border border-violet-500/35 bg-violet-500/10 px-3 py-2 text-[11px] font-semibold text-violet-900 dark:text-violet-200">
            <Info size={14} className="mt-0.5 shrink-0 text-violet-600" />
            <span>
              Includes {closureImpact.skippedHolidays.length} salon holiday date
              {closureImpact.skippedHolidays.length > 1 ? 's' : ''} (
              {closureImpact.skippedHolidays[0].reason}) which will be treated
              as store closed.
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

        {/* Live Booking Conflict Preview Card */}
        {blockingValidation ? (
          <div className="rounded-xl border border-amber-500/45 bg-amber-500/12 p-3 text-xs font-semibold text-amber-900 dark:text-amber-200">
            <div className="flex items-start gap-2">
              <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-600" />
              <span>{blockingValidation}</span>
            </div>
          </div>
        ) : checkingPreview ? (
          <div className="flex items-center gap-2 rounded-xl border border-hairline bg-canvas px-3 py-2.5 text-xs font-semibold text-ink-muted">
            <Loader2 size={14} className="animate-spin text-brand" />
            Checking existing bookings on selected dates...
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
              {previewConflicts.length === 1 ? '' : 's'} will be affected
            </div>
            <p className="mt-0.5 text-[11px] text-rose-700/90 dark:text-rose-300">
              Clients with bookings during this leave will receive a WhatsApp reschedule notice automatically.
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
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 size={14} className="shrink-0 text-emerald-600" />
            No existing appointments conflict with these leave dates.
          </div>
        )}

        {formError ? (
          <p className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300">
            {formError}
          </p>
        ) : null}

        <div className="flex justify-end gap-2 border-t border-hairline pt-3">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            loading={submitting}
            disabled={Boolean(blockingValidation)}
          >
            <CalendarOff size={14} /> Confirm Leave
          </Button>
        </div>
      </form>
    </Modal>
  );
}
