import { AlertTriangle, CheckCircle2, Clock, Timer } from 'lucide-react';
import { AppointmentStatus } from '@/config/booking-enums';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';

interface BookingGuideModalProps {
  open: boolean;
  onClose: () => void;
}

const FLOW_STAGES = [
  {
    status: AppointmentStatus.BOOKED,
    title: 'Slot is reserved',
    meaning:
      'Client picked a time. WhatsApp sends a reminder 2 hours before to make sure they are coming.',
  },
  {
    status: AppointmentStatus.CONFIRMED,
    title: 'Seat is locked in',
    meaning:
      'Client confirmed YES. 15 minutes before start time, WhatsApp asks if they are on the way.',
  },
  {
    status: AppointmentStatus.ON_THE_WAY,
    title: 'Client is coming now',
    meaning:
      'Client confirmed they left for the salon. Get the chair ready for them.',
  },
  {
    status: AppointmentStatus.CHECKED_IN,
    title: 'Waiting at reception',
    meaning:
      'Client has reached the salon. Tap Seat in Chair as soon as their stylist starts.',
  },
  {
    status: AppointmentStatus.SEATED_IN_CHAIR,
    title: 'Service is running',
    meaning:
      'Client is in the chair. Tap Complete Visit when done (or it wraps up when time finishes).',
  },
  {
    status: AppointmentStatus.COMPLETED,
    title: 'Visit done & billed',
    meaning:
      'Finished successfully and added to your daily earnings & client loyalty count.',
  },
] as const;

const SPECIAL_SCENARIOS = [
  {
    status: AppointmentStatus.PENDING_ACCEPTANCE,
    title: 'Quick seat request (5 min timer)',
    meaning:
      'Client asked for a quick slot right away. Tap Accept to confirm, or Decline if chairs are busy.',
    toneClass: 'border-amber-500/35 bg-amber-500/[0.07]',
  },
  {
    status: AppointmentStatus.PENDING_RESCHEDULE,
    title: 'New time sent on WhatsApp',
    meaning:
      'You suggested a different time to the client. We are waiting for them to tap Accept on WhatsApp.',
    toneClass: 'border-amber-500/35 bg-amber-500/[0.07]',
  },
  {
    status: AppointmentStatus.CANCELLED,
    title: 'Cancelled / Slot freed up',
    meaning:
      'Cancelled by client, salon, or automatically because client did not reply to WhatsApp reminders.',
    toneClass: 'border-red-500/35 bg-red-500/[0.06]',
  },
] as const;

export function BookingGuideModal({ open, onClose }: BookingGuideModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Booking Stages & Alerts Guide"
      subtitle="Simple guide to every status, timer, and alert on your booking cards"
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-4 text-xs">
        <div>
          <h3 className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
            Normal Visit Steps (Progress Bar)
          </h3>
          <div className="space-y-2">
            {FLOW_STAGES.map((stage) => (
              <div
                key={stage.status}
                className="rounded-xl border border-hairline bg-canvas/80 p-2.5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={stage.status} />
                  <span className="font-bold text-ink">{stage.title}</span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-ink-secondary">
                  {stage.meaning}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div>
          <h3 className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
            Special Requests &amp; Cancellations
          </h3>
          <div className="space-y-2">
            {SPECIAL_SCENARIOS.map((item) => (
              <div
                key={item.status}
                className={`rounded-xl border p-2.5 ${item.toneClass}`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={item.status} />
                  <span className="font-bold text-ink">{item.title}</span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-ink-secondary">
                  {item.meaning}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div>
          <h3 className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
            What the Timer Box Colors Mean
          </h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-2.5 text-sky-900 dark:text-sky-200">
              <div className="flex items-center gap-1.5 font-extrabold">
                <Clock size={12} /> Blue — Next Reminder
              </div>
              <p className="mt-0.5 text-[11px] opacity-90">
                Shows when the next WhatsApp reminder will go to the client automatically.
              </p>
            </div>

            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5 text-amber-900 dark:text-amber-200">
              <div className="flex items-center gap-1.5 font-extrabold">
                <Timer size={12} /> Orange — Waiting Reply
              </div>
              <p className="mt-0.5 text-[11px] opacity-90">
                Waiting for client reply (or your Accept). Call client anytime if needed.
              </p>
            </div>

            <div className="rounded-xl border border-red-500/45 bg-red-500/10 p-2.5 text-red-800 dark:text-red-200">
              <div className="flex items-center gap-1.5 font-extrabold">
                <AlertTriangle size={12} /> Red — Urgent (&lt; 3 mins left)
              </div>
              <p className="mt-0.5 text-[11px] opacity-90">
                Will auto-cancel very soon! Call client or tap <strong>Confirm Slot / Mark On The Way</strong> to save it.
              </p>
            </div>

            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-emerald-900 dark:text-emerald-200">
              <div className="flex items-center gap-1.5 font-extrabold">
                <CheckCircle2 size={12} /> Green — Complete In
              </div>
              <p className="mt-0.5 text-[11px] opacity-90">
                Visit timer is running and shows how much time is left for the service.
              </p>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
