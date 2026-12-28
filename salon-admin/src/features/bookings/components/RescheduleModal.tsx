import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CalendarClock,
  Check,
  Clock,
  Loader2,
  UserCheck,
} from 'lucide-react';
import type { StaffMember } from '@/features/desk/types';
import type { AvailabilitySlot, BookingRecord } from '@/features/bookings/types';
import { useAvailabilitySlots } from '@/features/bookings/hooks/useBookingsData';
import { formatTime12h, getLocalIsoDate } from '@/lib/utils/date-time';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

interface RescheduleModalProps {
  booking: BookingRecord | null;
  salonSlug: string;
  staff: StaffMember[];
  submitting: boolean;
  onClose: () => void;
  onReschedule: (payload: {
    id: string;
    newStartAt: string;
    newEndAt: string;
    proposedStylistId?: string;
  }) => Promise<unknown>;
}

const RESCHEDULE_MIN_LEAD_MINUTES = 120;
const RESCHEDULE_STEP_MINUTES = 30;

function addDaysIso(baseIso: string, offsetDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + offsetDays);
  return getLocalIsoDate(dt);
}

function formatDayPill(
  iso: string,
  offset: number,
): { top: string; bottom: string } {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dayNum = dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  if (offset === 0) return { top: 'Today', bottom: dayNum };
  if (offset === 1) return { top: 'Tomorrow', bottom: dayNum };
  return {
    top: dt.toLocaleDateString('en-IN', { weekday: 'short' }),
    bottom: dayNum,
  };
}

function getSlotPeriod(hhmm: string): 'Morning' | 'Afternoon' | 'Evening' {
  const [h] = hhmm.split(':').map(Number);
  if (h < 12) return 'Morning';
  if (h < 17) return 'Afternoon';
  return 'Evening';
}

export function RescheduleModal({
  booking,
  salonSlug,
  staff,
  submitting,
  onClose,
  onReschedule,
}: RescheduleModalProps) {
  const todayIso = useMemo(() => getLocalIsoDate(), []);
  const datePickerRef = useRef<HTMLInputElement | null>(null);

  const [date, setDate] = useState(todayIso);
  const [stylistId, setStylistId] = useState('');
  const [selectedTime, setSelectedTime] = useState('');
  const [errorText, setErrorText] = useState('');

  useEffect(() => {
    if (!booking) return;
    const bookingDate = booking.startAt
      ? getLocalIsoDate(new Date(booking.startAt))
      : todayIso;
    setDate(bookingDate >= todayIso ? bookingDate : todayIso);
    setStylistId(booking.stylist?.id || '');
    setSelectedTime('');
    setErrorText('');
  }, [booking, todayIso]);

  const serviceIds = useMemo(() => {
    if (!booking) return [];
    return Array.from(
      new Set(
        [
          ...booking.services.map((s) => s.serviceId || s.id),
          booking.serviceId || '',
        ].filter(Boolean),
      ),
    );
  }, [booking]);

  const primaryServiceId = serviceIds[0] || '';

  const slotsQuery = useAvailabilitySlots({
    enabled: Boolean(booking && salonSlug && primaryServiceId && date),
    salonSlug,
    serviceId: primaryServiceId,
    serviceIds,
    date,
    stylistId: stylistId || undefined,
    minLeadTimeMinutes: RESCHEDULE_MIN_LEAD_MINUTES,
    excludeAppointmentId: booking?.id,
    stepMinutes: RESCHEDULE_STEP_MINUTES,
  });

  const activeStaff = useMemo(
    () => staff.filter((s) => !s.status || s.status === 'ACTIVE'),
    [staff],
  );

  const quickDates = useMemo(
    () =>
      [0, 1, 2, 3].map((offset) => {
        const iso = addDaysIso(todayIso, offset);
        return { iso, ...formatDayPill(iso, offset) };
      }),
    [todayIso],
  );

  const isCustomOutOfQuickRange = useMemo(
    () => !quickDates.some((d) => d.iso === date),
    [quickDates, date],
  );

  const slots = useMemo(() => slotsQuery.data?.slots ?? [], [slotsQuery.data?.slots]);
  const groupedSlots = useMemo(() => {
    const groups: Array<{ label: 'Morning' | 'Afternoon' | 'Evening'; items: AvailabilitySlot[] }> = [
      { label: 'Morning', items: [] },
      { label: 'Afternoon', items: [] },
      { label: 'Evening', items: [] },
    ];
    for (const slot of slots) {
      const period = getSlotPeriod(slot.startTime);
      const target = groups.find((g) => g.label === period);
      if (target) target.items.push(slot);
    }
    return groups.filter((g) => g.items.length > 0);
  }, [slots]);

  const selectedSlot = useMemo(
    () => slots.find((slot) => slot.startTime === selectedTime) ?? null,
    [slots, selectedTime],
  );

  const resolvedStylistId = useMemo(() => {
    if (stylistId) return stylistId;
    if (!selectedSlot?.eligibleStaffIds?.length) return undefined;
    if (
      booking?.stylist?.id &&
      selectedSlot.eligibleStaffIds.includes(booking.stylist.id)
    ) {
      return booking.stylist.id;
    }
    return selectedSlot.eligibleStaffIds[0];
  }, [stylistId, selectedSlot, booking?.stylist?.id]);

  const resolvedStylistName = useMemo(() => {
    if (!resolvedStylistId) return null;
    return (
      activeStaff.find((st) => st.id === resolvedStylistId)?.name ||
      (booking?.stylist?.id === resolvedStylistId ? booking.stylist.name : null)
    );
  }, [resolvedStylistId, activeStaff, booking?.stylist]);

  const totalDuration =
    booking?.totalDurationMinutes ||
    slotsQuery.data?.serviceDurationMinutes ||
    30;

  const currentSlotSummary = useMemo(() => {
    if (!booking?.startAt) return '';
    const dt = new Date(booking.startAt);
    const dayStr = dt.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
    return `${dayStr} · ${formatTime12h(booking.startAt)}`;
  }, [booking?.startAt]);

  const selectedDateDisplay = useMemo(() => {
    if (!date) return '';
    const [y, m, d] = date.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  }, [date]);

  const selectedEndDisplay = useMemo(() => {
    if (!selectedSlot) return '';
    if (selectedSlot.endTime) return formatTime12h(selectedSlot.endTime);
    const [y, m, d] = date.split('-').map(Number);
    const [hh, mm] = selectedSlot.startTime.split(':').map(Number);
    const end = new Date(y, m - 1, d, hh, mm + totalDuration, 0);
    return formatTime12h(end);
  }, [selectedSlot, date, totalDuration]);

  const handleSubmit = async () => {
    if (!booking || !selectedSlot) return;
    setErrorText('');

    try {
      let startIso = selectedSlot.isoStartTime;
      let endIso = selectedSlot.isoEndTime;

      if (!startIso || !endIso) {
        const [y, m, d] = date.split('-').map(Number);
        const [hh, mm] = selectedSlot.startTime.split(':').map(Number);
        const start = new Date(y, m - 1, d, hh, mm, 0);
        const end = new Date(start.getTime() + totalDuration * 60_000);
        startIso = start.toISOString();
        endIso = end.toISOString();
      }

      await onReschedule({
        id: booking.id,
        newStartAt: startIso,
        newEndAt: endIso,
        proposedStylistId: resolvedStylistId,
      });
      onClose();
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Unable to reschedule booking.',
      );
    }
  };

  const serviceSummary = booking
    ? booking.services.length > 1
      ? `${booking.services[0]?.name} +${booking.services.length - 1} more`
      : booking.services[0]?.name || 'Service'
    : '';

  return (
    <Modal
      open={Boolean(booking)}
      onClose={onClose}
      title="Reschedule Appointment"
      subtitle={
        booking
          ? `${booking.customer?.name || 'Customer'} • ${serviceSummary} (${totalDuration}m)`
          : ''
      }
    >
      {booking ? (
        <div className="space-y-3.5">
          {/* Current Slot Pill */}
          {currentSlotSummary ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs">
              <span className="font-semibold text-ink-muted">Current slot</span>
              <span className="font-bold tabular-nums text-ink">
                {currentSlotSummary}
              </span>
            </div>
          ) : null}

          {/* Unified Single Date Selector */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-ink-secondary">
                <Calendar size={12} className="text-brand" />
                Pick Date
              </span>

              <div className="relative flex items-center gap-1.5">
                {isCustomOutOfQuickRange ? (
                  <span className="rounded-md bg-tint px-2 py-0.5 text-[11px] font-bold text-brand-text">
                    {selectedDateDisplay}
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    const input = datePickerRef.current;
                    if (!input) return;
                    if (typeof input.showPicker === 'function') {
                      input.showPicker();
                    } else {
                      input.click();
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-canvas px-2 py-1 text-[11px] font-bold text-ink-secondary transition hover:border-mintborder hover:text-ink"
                >
                  <CalendarClock size={11} />
                  <span>Calendar</span>
                </button>
                <input
                  ref={datePickerRef}
                  type="date"
                  aria-label="Pick custom date"
                  value={date}
                  min={todayIso}
                  onChange={(e) => {
                    if (!e.target.value) return;
                    setDate(e.target.value);
                    setSelectedTime('');
                    setErrorText('');
                  }}
                  className="pointer-events-none absolute right-0 top-0 h-0 w-0 opacity-0"
                />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {quickDates.map((item) => {
                const active = date === item.iso;
                return (
                  <button
                    key={item.iso}
                    type="button"
                    onClick={() => {
                      setDate(item.iso);
                      setSelectedTime('');
                      setErrorText('');
                    }}
                    className={`flex flex-col items-center justify-center rounded-xl border py-2 text-center transition focus:outline-none ${
                      active
                        ? 'border-brand bg-tint text-brand-text ring-1 ring-brand/30'
                        : 'border-hairline bg-canvas text-ink-secondary hover:border-mintborder hover:text-ink'
                    }`}
                  >
                    <span className="text-[11px] font-extrabold leading-tight">
                      {item.top}
                    </span>
                    <span className="mt-0.5 text-[10px] font-semibold opacity-80">
                      {item.bottom}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stylist Selector */}
          <div>
            <label
              htmlFor="reschedule-stylist-select"
              className="mb-1 flex items-center gap-1.5 text-xs font-bold text-ink-secondary"
            >
              <UserCheck size={12} className="text-sky-600 dark:text-sky-400" />
              Stylist
            </label>
            <select
              id="reschedule-stylist-select"
              value={stylistId}
              onChange={(e) => {
                setStylistId(e.target.value);
                setSelectedTime('');
                setErrorText('');
              }}
              className="h-10 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-bold text-ink outline-none transition focus:border-brand"
            >
              <option value="">Any Available Stylist</option>
              {activeStaff.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name}
                </option>
              ))}
            </select>
          </div>

          {/* Grouped Time Slots */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-bold text-ink-secondary">
                <Clock size={12} className="text-brand" />
                Available Times
              </span>
              <span className="text-[11px] font-semibold tabular-nums text-ink-muted">
                {slotsQuery.isFetching
                  ? 'Checking...'
                  : `${slots.length} open`}
              </span>
            </div>

            {!primaryServiceId ? (
              <div className="rounded-xl border border-dashed border-hairline bg-canvas p-4 text-center text-xs text-ink-muted">
                Service details missing on this booking. Cancel and re-create a new booking.
              </div>
            ) : slotsQuery.isLoading ? (
              <div className="flex items-center justify-center gap-2 rounded-xl border border-hairline bg-canvas py-7 text-xs font-medium text-ink-muted">
                <Loader2 size={15} className="animate-spin text-brand" />
                Checking {totalDuration}m openings...
              </div>
            ) : slotsQuery.isError ? (
              <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/8 p-3 text-xs text-red-600 dark:text-red-400">
                <AlertCircle size={14} className="mt-0.5 shrink-0" />
                <span>
                  {slotsQuery.error instanceof Error
                    ? slotsQuery.error.message
                    : 'Unable to check slot availability right now.'}
                </span>
              </div>
            ) : slots.length === 0 ? (
              <div className="rounded-xl border border-dashed border-amber-500/40 bg-amber-500/[0.06] px-3 py-5 text-center text-xs text-ink-secondary">
                <p className="font-bold text-ink">
                  {slotsQuery.data?.statusReason ||
                    `No open ${totalDuration}m slots on ${selectedDateDisplay}.`}
                </p>
                {stylistId ? (
                  <p className="mt-1 text-[11px] text-ink-muted">
                    Try switching Stylist to &ldquo;Any Available&rdquo; or pick another date.
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="max-h-52 space-y-2.5 overflow-y-auto pr-1">
                {groupedSlots.map((group) => (
                  <div key={group.label}>
                    <div className="mb-1 text-[10px] font-extrabold uppercase tracking-wider text-ink-muted">
                      {group.label}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                      {group.items.map((slot) => {
                        const active = selectedTime === slot.startTime;
                        return (
                          <button
                            key={slot.startTime}
                            type="button"
                            onClick={() => {
                              setSelectedTime(slot.startTime);
                              setErrorText('');
                            }}
                            className={`h-9 rounded-xl border px-2 text-xs font-bold tabular-nums transition focus:outline-none ${
                              active
                                ? 'border-brand bg-brand text-white shadow-xs'
                                : 'border-hairline bg-canvas text-ink hover:border-mintborder hover:bg-tint'
                            }`}
                          >
                            {formatTime12h(slot.startTime)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Selected New Slot Summary */}
          {selectedSlot ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-mintborder bg-tint px-3 py-2 text-xs text-brand-text">
              <div className="flex items-center gap-1.5 font-bold">
                <Check size={13} className="shrink-0" />
                <span>
                  {selectedDateDisplay} · {formatTime12h(selectedSlot.startTime)}
                  {selectedEndDisplay ? ` – ${selectedEndDisplay}` : ''}
                </span>
              </div>
              {resolvedStylistName ? (
                <span className="truncate text-[11px] font-semibold">
                  {resolvedStylistName}
                </span>
              ) : null}
            </div>
          ) : null}

          {errorText ? (
            <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400">
              {errorText}
            </p>
          ) : null}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <Button
              variant="secondary"
              onClick={onClose}
              className="h-10 whitespace-nowrap"
            >
              Cancel
            </Button>
            <Button
              disabled={!selectedSlot}
              loading={submitting}
              onClick={handleSubmit}
              className="h-10 whitespace-nowrap"
            >
              <Check size={14} />
              Save Slot
            </Button>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
