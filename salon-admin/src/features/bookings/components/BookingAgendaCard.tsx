import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Phone,
  Scissors,
  User,
  X,
  XCircle,
} from 'lucide-react';
import {
  AppointmentStatus,
  formatClientEtaLabel,
  getStatusMeta,
  isTerminalAppointmentStatus,
  normalizeAppointmentStatus,
} from '@/config/booking-enums';
import type { BookingRecord } from '@/features/bookings/types';
import {
  canRescheduleBooking,
  resolveNextActionClock,
} from '@/features/bookings/utils/booking-filters';
import {
  getCutoffBypassAction,
  getQueueActionsForStatus,
  type DeskNextStatus,
} from '@/features/desk/utils/appointment-actions';
import { formatTime12h } from '@/lib/utils/date-time';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { BookingProgressBar } from '@/features/bookings/components/BookingProgressBar';
import { NextActionBanner } from '@/features/bookings/components/NextActionBanner';

interface BookingAgendaCardProps {
  booking: BookingRecord;
  busy: boolean;
  onOpenDetail: (booking: BookingRecord) => void;
  onOpenReschedule: (booking: BookingRecord) => void;
  onAdvanceStatus: (id: string, nextStatus: DeskNextStatus, reason?: string) => void;
  onAcceptQuick?: (id: string) => void;
  onDeclineQuick?: (id: string) => void;
}

function formatDayShort(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

export function BookingAgendaCard({
  booking,
  busy,
  onOpenDetail,
  onOpenReschedule,
  onAdvanceStatus,
  onAcceptQuick,
  onDeclineQuick,
}: BookingAgendaCardProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const status = normalizeAppointmentStatus(booking.status);
  const statusMeta = getStatusMeta(status);
  const isPendingProposal = status === AppointmentStatus.PENDING_RESCHEDULE;
  const isPendingQuick = status === AppointmentStatus.PENDING_ACCEPTANCE;
  const isCompleted = status === AppointmentStatus.COMPLETED;
  const isClosed =
    status === AppointmentStatus.CANCELLED || status === AppointmentStatus.REJECTED;
  const isTerminal = isTerminalAppointmentStatus(status);

  const clock = resolveNextActionClock(booking, nowMs);
  const cutoffBypass = getCutoffBypassAction(status, clock.actionType);
  const etaLabel = formatClientEtaLabel(booking.clientEtaStatus);

  useEffect(() => {
    if (!clock.targetMs || isTerminal) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [clock.targetMs, isTerminal]);

  const actions = getQueueActionsForStatus(status);
  const reschedSpec = canRescheduleBooking(status);
  const serviceSummary =
    booking.services.map((s) => s.name).join(' + ') || 'Salon Service';

  const shortBypassLabel =
    cutoffBypass?.nextStatus === AppointmentStatus.ON_THE_WAY
      ? 'On The Way'
      : cutoffBypass?.label;

  const cardHighlightClass = clock.urgent
    ? 'border-red-500/45 border-l-4 border-l-red-600 bg-gradient-to-r from-red-500/[0.05] via-surface to-surface'
    : isPendingQuick || isPendingProposal
      ? 'border-amber-500/45 border-l-4 border-l-amber-500 bg-gradient-to-r from-amber-500/[0.04] via-surface to-surface'
      : `border-hairline border-l-4 bg-surface hover:border-mintborder ${statusMeta.stripeClass}`;

  return (
    <div
      className={`flex h-full min-w-0 flex-col justify-between overflow-hidden rounded-2xl border p-3 shadow-xs transition sm:p-3.5 ${cardHighlightClass}`}
    >
      <div className="min-w-0">
        <button
          type="button"
          onClick={() => onOpenDetail(booking)}
          className="block w-full min-w-0 text-left"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              {clock.urgent || isPendingQuick ? (
                <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                  <span
                    className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                      clock.urgent ? 'bg-red-500' : 'bg-amber-500'
                    }`}
                  />
                  <span
                    className={`relative inline-flex h-2 w-2 rounded-full ${
                      clock.urgent ? 'bg-red-600' : 'bg-amber-500'
                    }`}
                  />
                </span>
              ) : null}
              <span className="shrink-0 rounded-lg border border-mintborder bg-tint px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-brand-text">
                {formatTime12h(booking.startAt)}
              </span>
              <span className="truncate font-mono text-[10.5px] font-semibold text-ink-muted">
                {formatDayShort(booking.startAt)} · #{booking.appointmentNumber}
              </span>
            </div>

            <StatusBadge status={status} className="shrink-0" />
          </div>

          <div className="mt-2 flex items-baseline justify-between gap-2">
            <h3 className="min-w-0 truncate text-[15px] font-extrabold text-ink">
              {booking.customer?.name || 'Customer'}
            </h3>
            <span className="shrink-0 text-[15px] font-extrabold tabular-nums text-ink">
              ₹{Number(booking.totalPrice || 0).toLocaleString('en-IN')}
            </span>
          </div>

          <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-xs text-ink-secondary">
            <div className="flex min-w-0 items-center gap-1.5 font-medium">
              <Scissors size={12} className="shrink-0 text-brand" />
              <span className="truncate">{serviceSummary}</span>
              <span className="shrink-0 text-[11px] text-ink-muted">
                · {booking.totalDurationMinutes}m
              </span>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-ink-muted">
              <User size={11} />
              <span className="text-ink-secondary">
                {booking.stylist?.name || 'Assigned'}
              </span>
            </span>
          </div>

          {statusMeta.happyStepIndex >= 0 || isTerminal ? (
            <div className="mt-2">
              <BookingProgressBar status={status} size="compact" />
            </div>
          ) : null}
        </button>

        {/* Clean Single-Line Timer Strip (No double nested button box) */}
        {!isTerminal ? (
          <NextActionBanner clock={clock} compact className="mt-2" />
        ) : null}

        {etaLabel ? (
          <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-amber-500/10 px-2.5 py-1 text-[11px] font-bold text-amber-700 dark:text-amber-300">
            <Clock size={11} />
            Client ETA: {etaLabel}
          </div>
        ) : null}
      </div>

      {/* Clean Single Unified Footer */}
      <div className="mt-2.5 flex items-center justify-between gap-1.5 border-t border-hairline/70 pt-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {isPendingQuick && onAcceptQuick && onDeclineQuick ? (
            <>
              <Button
                size="sm"
                loading={busy}
                onClick={() => onAcceptQuick(booking.id)}
                className="h-8 whitespace-nowrap px-2.5 text-xs"
              >
                <Check size={12} /> Accept
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => onDeclineQuick(booking.id)}
                className="h-8 whitespace-nowrap border-red-500/35 px-2.5 text-xs text-red-600 hover:bg-red-500/10 dark:text-red-400"
              >
                <X size={12} /> Decline
              </Button>
            </>
          ) : isPendingProposal ? (
            <span className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-lg bg-amber-500/12 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
              <Clock size={11} /> Awaiting Reply
            </span>
          ) : isCompleted ? (
            <span className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-lg bg-tint px-2 py-0.5 text-[11px] font-bold text-brand-text">
              <CheckCircle2 size={11} /> Visit Done
            </span>
          ) : isClosed ? (
            <span className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-lg bg-rose-500/12 px-2 py-0.5 text-[11px] font-bold text-rose-600 dark:text-rose-400">
              <XCircle size={11} /> {statusMeta.label}
            </span>
          ) : (
            <>
              {actions.primaryAction ? (
                <Button
                  size="sm"
                  loading={busy}
                  onClick={() =>
                    onAdvanceStatus(booking.id, actions.primaryAction!.nextStatus)
                  }
                  className="h-8 whitespace-nowrap px-2.5 text-xs"
                >
                  {actions.primaryAction.label}
                </Button>
              ) : null}

              {cutoffBypass ? (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() =>
                    onAdvanceStatus(
                      booking.id,
                      cutoffBypass.nextStatus,
                      cutoffBypass.reason,
                    )
                  }
                  className="h-8 whitespace-nowrap border-amber-500/35 bg-amber-500/10 px-2.5 text-[11px] font-bold text-amber-800 hover:bg-amber-500/20 dark:text-amber-300"
                >
                  <CheckCircle2 size={12} />
                  <span className="sm:hidden">{shortBypassLabel}</span>
                  <span className="hidden sm:inline">{cutoffBypass.label}</span>
                </Button>
              ) : reschedSpec.canProposeWhatsApp ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onOpenReschedule(booking)}
                  title="Reschedule slot"
                  aria-label="Reschedule booking"
                  className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-xl border border-hairline bg-surface px-2.5 text-[11px] font-bold text-ink-secondary transition hover:border-mintborder hover:text-ink disabled:opacity-50"
                >
                  <CalendarClock size={12} />
                  <span className="hidden sm:inline">Reschedule</span>
                </button>
              ) : null}
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {!isTerminal && booking.customer?.phone ? (
            <a
              href={`tel:${booking.customer.phone}`}
              title={`Call ${booking.customer.phone}`}
              aria-label={`Call ${booking.customer.name || 'client'}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-hairline bg-canvas text-brand transition hover:border-mintborder hover:bg-tint"
            >
              <Phone size={12} />
            </a>
          ) : null}

          <button
            type="button"
            onClick={() => onOpenDetail(booking)}
            className="inline-flex h-8 items-center gap-0.5 whitespace-nowrap rounded-xl px-2 text-xs font-bold text-brand-text transition hover:bg-tint"
          >
            <span>Details</span>
            <ArrowRight size={12} />
          </button>
        </div>
      </div>
    </div>
  );
}
