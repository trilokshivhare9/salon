import {
  Bell,
  CalendarClock,
  CheckCircle2,
  Clock,
  History,
  XCircle,
} from 'lucide-react';
import {
  AppointmentStatus,
  BookingType,
  formatBookingSourceLabel,
  formatCancellationReason,
  formatCancelledByLabel,
  formatClientEtaLabel,
  normalizeAppointmentStatus,
} from '@/config/booking-enums';
import type { BookingRecord } from '@/features/bookings/types';
import { formatTime12h } from '@/lib/utils/date-time';
import { Card } from '@/components/ui/Card';

function formatStamp(iso: string | null | undefined): string {
  if (!iso) return 'Not yet';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Not yet';
  const d = dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return `${d}, ${formatTime12h(dt)}`;
}

interface TimelineEntry {
  key: string;
  label: string;
  detail: string;
  timestamp: string;
  done: boolean;
  tone: 'emerald' | 'sky' | 'amber' | 'rose' | 'neutral';
}

const DOT_TONE = {
  emerald: 'bg-emerald-500 ring-emerald-500/20',
  sky: 'bg-sky-500 ring-sky-500/20',
  amber: 'bg-amber-500 ring-amber-500/20',
  rose: 'bg-red-500 ring-red-500/20',
  neutral: 'bg-hairline ring-transparent',
} as const;

export function BookingAuditTimeline({ booking }: { booking: BookingRecord }) {
  const status = normalizeAppointmentStatus(booking.status);
  const etaLabel = formatClientEtaLabel(booking.clientEtaStatus);
  const sourceText = formatBookingSourceLabel(booking.source);

  const entries: TimelineEntry[] = [
    {
      key: 'created',
      label: 'Booking Created',
      detail: `Via ${sourceText}${booking.bookingType === BookingType.QUICK ? ' (Quick Slot)' : ''}`,
      timestamp: formatStamp(booking.createdAt),
      done: true,
      tone: 'sky',
    },
    {
      key: 'rem2h',
      label: '2-Hour WhatsApp Reminder',
      detail: booking.reminder2hSentAt
        ? 'Confirmation prompt delivered on WhatsApp'
        : booking.source === 'WALK_IN'
          ? 'Skipped for walk-in'
          : 'Waiting for T-2h window',
      timestamp: booking.reminder2hSentAt ? formatStamp(booking.reminder2hSentAt) : '—',
      done: Boolean(booking.reminder2hSentAt),
      tone: booking.reminder2hSentAt ? 'emerald' : 'neutral',
    },
    {
      key: 'rem10m',
      label: '15-Min Arrival Alert & ETA',
      detail: etaLabel
        ? `Client status: ${etaLabel}`
        : booking.reminder10mSentAt
          ? 'Arrival alert sent — awaiting client reply'
          : 'Pending arrival check',
      timestamp: booking.reminder10mSentAt ? formatStamp(booking.reminder10mSentAt) : '—',
      done: Boolean(booking.reminder10mSentAt || booking.clientEtaStatus),
      tone: booking.clientEtaStatus
        ? 'emerald'
        : booking.reminder10mSentAt
          ? 'amber'
          : 'neutral',
    },
  ];

  if (booking.proposedStartAt) {
    entries.push({
      key: 'proposal',
      label: 'Reschedule Proposal Sent',
      detail: `Proposed ${formatStamp(booking.proposedStartAt)}${
        booking.expiresAt ? ` • Expires ${formatStamp(booking.expiresAt)}` : ''
      }`,
      timestamp: formatTime12h(booking.proposedStartAt),
      done: true,
      tone: 'amber',
    });
  }

  if (booking.lateFollowUpSentAt) {
    entries.push({
      key: 'late',
      label: 'Late Follow-Up Alert Sent',
      detail: 'Automated late-arrival nudge dispatched to customer',
      timestamp: formatStamp(booking.lateFollowUpSentAt),
      done: true,
      tone: 'amber',
    });
  }

  if (
    booking.cancelledAt ||
    status === AppointmentStatus.CANCELLED ||
    status === AppointmentStatus.REJECTED
  ) {
    entries.push({
      key: 'cancelled',
      label: `Booking Closed (${formatCancelledByLabel(booking.cancelledBy)})`,
      detail: `${formatCancellationReason(booking.cancellationReason) || 'Booking cancelled'}${
        booking.penaltyApplied ? ' • Strike penalty applied' : ' • No strike applied'
      }`,
      timestamp: formatStamp(booking.cancelledAt || booking.updatedAt),
      done: true,
      tone: 'rose',
    });
  }

  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-3.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400">
            <History size={14} />
          </span>
          <h2 className="text-sm font-extrabold text-ink">
            Activity &amp; WhatsApp Reminders
          </h2>
        </div>
        {booking.updatedAt ? (
          <span className="text-[11px] text-ink-muted">
            Updated {formatTime12h(booking.updatedAt)}
          </span>
        ) : null}
      </div>

      <ol className="space-y-3 border-l border-hairline pl-4">
        {entries.map((entry) => (
          <li key={entry.key} className="relative">
            <span
              className={`absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ${
                DOT_TONE[entry.tone]
              }`}
            />
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
                  {entry.tone === 'rose' ? (
                    <XCircle size={12} className="shrink-0 text-red-500" />
                  ) : entry.tone === 'amber' ? (
                    <CalendarClock size={12} className="shrink-0 text-amber-500" />
                  ) : entry.done ? (
                    <CheckCircle2 size={12} className="shrink-0 text-emerald-500" />
                  ) : (
                    <Bell size={12} className="shrink-0 text-ink-muted" />
                  )}
                  <span>{entry.label}</span>
                </div>
                <p className="mt-0.5 text-[11.5px] text-ink-secondary">{entry.detail}</p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium tabular-nums text-ink-muted">
                <Clock size={10} />
                {entry.timestamp}
              </span>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}
