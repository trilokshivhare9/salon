import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, Loader2, MessageSquare, Zap } from 'lucide-react';
import type { StaffMember } from '@/features/desk/types';
import type { BookingRecord, RescheduleMode } from '@/features/bookings/types';
import { canRescheduleBooking } from '@/features/bookings/utils/booking-filters';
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
  onInstantReschedule: (payload: {
    id: string;
    newDate: string;
    newStartTime: string;
    stylistId?: string;
  }) => Promise<unknown>;
  onProposeWhatsApp: (payload: {
    id: string;
    newStartAt: string;
    newEndAt: string;
    proposedStylistId?: string;
  }) => Promise<unknown>;
}

export function RescheduleModal({
  booking,
  salonSlug,
  staff,
  submitting,
  onClose,
  onInstantReschedule,
  onProposeWhatsApp,
}: RescheduleModalProps) {
  const todayIso = useMemo(() => getLocalIsoDate(), []);
  const reschedSpec = canRescheduleBooking(booking?.status || '');

  const [mode, setMode] = useState<RescheduleMode>('instant');
  const [date, setDate] = useState(todayIso);
  const [stylistId, setStylistId] = useState('');
  const [selectedTime, setSelectedTime] = useState('');
  const [errorText, setErrorText] = useState('');

  useEffect(() => {
    if (!booking) return;
    const spec = canRescheduleBooking(booking.status);
    setMode(spec.canInstantMove ? 'instant' : 'propose');
    const bookingDate = booking.startAt ? getLocalIsoDate(new Date(booking.startAt)) : todayIso;
    setDate(bookingDate >= todayIso ? bookingDate : todayIso);
    setStylistId(booking.stylist?.id || '');
    setSelectedTime('');
    setErrorText('');
  }, [booking, todayIso]);

  const serviceId =
    booking?.serviceId || booking?.services[0]?.serviceId || booking?.services[0]?.id || '';

  const slotsQuery = useAvailabilitySlots({
    enabled: Boolean(booking && salonSlug && serviceId && date),
    salonSlug,
    serviceId,
    date,
    stylistId: stylistId || undefined,
    minLeadTimeMinutes: mode === 'instant' ? 0 : 60,
  });

  const activeStaff = useMemo(
    () => staff.filter((s) => !s.status || s.status === 'ACTIVE'),
    [staff],
  );

  const slots = slotsQuery.data?.slots ?? [];

  const handleSubmit = async () => {
    if (!booking || !selectedTime) return;
    setErrorText('');

    try {
      if (mode === 'instant') {
        await onInstantReschedule({
          id: booking.id,
          newDate: date,
          newStartTime: selectedTime,
          stylistId: stylistId || undefined,
        });
      } else {
        const [y, m, d] = date.split('-').map(Number);
        const [hh, mm] = selectedTime.split(':').map(Number);
        const start = new Date(y, m - 1, d, hh, mm, 0);
        const end = new Date(
          start.getTime() + (booking.totalDurationMinutes || 30) * 60_000,
        );
        await onProposeWhatsApp({
          id: booking.id,
          newStartAt: start.toISOString(),
          newEndAt: end.toISOString(),
          proposedStylistId: stylistId || undefined,
        });
      }
      onClose();
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Unable to complete reschedule.',
      );
    }
  };

  return (
    <Modal
      open={Boolean(booking)}
      onClose={onClose}
      title="Reschedule Appointment"
      subtitle={
        booking
          ? `${booking.customer?.name || 'Customer'} • ${
              booking.services[0]?.name || 'Service'
            } (${booking.totalDurationMinutes}m)`
          : ''
      }
    >
      {booking ? (
        <div className="space-y-4">
          {/* Mode Switcher: Move Instantly vs Send WhatsApp Approval */}
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-hairline bg-canvas p-1">
            <button
              type="button"
              disabled={!reschedSpec.canInstantMove}
              onClick={() => {
                setMode('instant');
                setSelectedTime('');
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                mode === 'instant'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <Zap size={13} /> Move Now
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('propose');
                setSelectedTime('');
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-bold transition ${
                mode === 'propose'
                  ? 'bg-brand text-white shadow-sm'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <MessageSquare size={13} /> Ask on WhatsApp
            </button>
          </div>

          <p className="rounded-xl border border-hairline bg-canvas px-3 py-2 text-[11.5px] text-ink-secondary">
            {mode === 'instant'
              ? 'Immediately updates the calendar and sends a confirmation message. Use when the client is on a call or at the desk.'
              : 'Locks the chosen slot for 1 hour and lets the client tap Accept or Cancel on WhatsApp.'}
          </p>

          {/* Stylist & Date */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                Stylist
              </label>
              <select
                value={stylistId}
                onChange={(e) => {
                  setStylistId(e.target.value);
                  setSelectedTime('');
                }}
                className="h-10 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-semibold text-ink outline-none focus:border-brand"
              >
                <option value="">Any Available Stylist</option>
                {activeStaff.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                New Date
              </label>
              <input
                type="date"
                value={date}
                min={todayIso}
                onChange={(e) => {
                  setDate(e.target.value);
                  setSelectedTime('');
                }}
                className="h-10 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-bold text-ink outline-none focus:border-brand"
              />
            </div>
          </div>

          {/* Live Slot Chips */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-bold text-ink-secondary">Available Slots</span>
              <span className="font-semibold text-ink-muted">
                {slotsQuery.isFetching
                  ? 'Checking...'
                  : `${slots.length} slot${slots.length === 1 ? '' : 's'}`}
              </span>
            </div>

            {!serviceId ? (
              <div className="rounded-xl border border-dashed border-hairline bg-canvas p-4 text-center text-xs text-ink-muted">
                Service reference missing on this booking. Cancel and re-create as walk-in.
              </div>
            ) : slotsQuery.isLoading ? (
              <div className="flex items-center justify-center gap-2 rounded-xl border border-hairline bg-canvas py-8 text-xs text-ink-muted">
                <Loader2 size={16} className="animate-spin text-brand" />
                Loading open slots...
              </div>
            ) : slots.length === 0 ? (
              <div className="rounded-xl border border-dashed border-hairline bg-canvas px-3 py-6 text-center text-xs text-ink-muted">
                No free slots on {date} for this selection. Try another date or switch stylist to &ldquo;Any Available&rdquo;.
              </div>
            ) : (
              <div className="grid max-h-52 grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4">
                {slots.map((slot) => {
                  const active = selectedTime === slot.startTime;
                  return (
                    <button
                      key={slot.startTime}
                      type="button"
                      onClick={() => setSelectedTime(slot.startTime)}
                      className={`rounded-xl border px-2 py-2 text-xs font-bold tabular-nums transition ${
                        active
                          ? 'border-brand bg-brand text-white shadow-sm'
                          : 'border-hairline bg-canvas text-ink hover:border-mintborder'
                      }`}
                    >
                      {formatTime12h(slot.startTime)}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {errorText ? (
            <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400">
              {errorText}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              disabled={!selectedTime}
              loading={submitting}
              onClick={handleSubmit}
            >
              <CalendarClock size={14} />
              {mode === 'instant' ? 'Confirm Reschedule' : 'Send Proposal'}
            </Button>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
