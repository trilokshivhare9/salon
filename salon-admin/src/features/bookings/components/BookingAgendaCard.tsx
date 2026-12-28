import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BellOff,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  Phone,
  Scissors,
  User,
  X,
  XCircle,
} from 'lucide-react';
import {
  AppointmentActionType,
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
import { formatTime12h, getLocalIsoDate } from '@/lib/utils/date-time';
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

function getBookingDateBadgeMeta(iso: string): {
  label: string;
  isToday: boolean;
  badgeClass: string;
} | null {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;

  const dateIso = getLocalIsoDate(dt);
  const todayIso = getLocalIsoDate();

  if (dateIso === todayIso) {
    return {
      label: 'Today',
      isToday: true,
      badgeClass:
        'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-300',
    };
  }

  const shortDate = dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });

  if (dateIso > todayIso) {
    return {
      label: shortDate,
      isToday: false,
      badgeClass:
        'border-amber-500/45 bg-amber-500/14 text-amber-800 dark:border-amber-400/40 dark:bg-amber-500/15 dark:text-amber-200',
    };
  }

  return {
    label: shortDate,
    isToday: false,
    badgeClass: 'border-hairline bg-canvas text-ink-muted',
  };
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
  const dateBadge = getBookingDateBadgeMeta(booking.startAt);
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
    ? 'border-rose-500/60 border-l-4 border-l-rose-600 bg-gradient-to-br from-rose-500/[0.07] via-surface to-surface ring-1 ring-rose-500/20 shadow-[0_3px_14px_-4px_rgba(244,63,94,0.24)] hover:border-rose-500'
    : isPendingQuick || isPendingProposal
      ? 'border-amber-400/60 border-l-4 border-l-amber-500 bg-gradient-to-br from-amber-500/[0.08] via-surface to-surface ring-1 ring-amber-400/25 shadow-[0_3px_14px_-4px_rgba(245,158,11,0.24)] hover:border-amber-500 hover:shadow-[0_4px_16px_-3px_rgba(245,158,11,0.30)]'
      : isClosed
        ? 'border-rose-400/50 border-l-4 border-l-rose-500 bg-gradient-to-br from-rose-500/[0.05] via-surface to-surface ring-1 ring-rose-400/15 shadow-[0_3px_12px_-4px_rgba(244,63,94,0.16)]'
        : !isTerminal && dateBadge?.isToday
          ? 'border-emerald-500/50 border-l-4 border-l-emerald-500 bg-gradient-to-br from-emerald-500/[0.07] via-surface to-surface ring-1 ring-emerald-500/20 shadow-[0_3px_14px_-4px_rgba(16,150,72,0.24)] hover:border-emerald-500/80 hover:shadow-[0_4px_16px_-3px_rgba(16,150,72,0.32)]'
          : !isTerminal && dateBadge
            ? 'border-amber-400/60 border-l-4 border-l-amber-500 bg-gradient-to-br from-amber-500/[0.08] via-surface to-emerald-500/[0.02] ring-1 ring-amber-400/20 shadow-[0_3px_14px_-4px_rgba(245,158,11,0.24)] hover:border-amber-500 hover:shadow-[0_4px_16px_-3px_rgba(245,158,11,0.32)]'
            : `border-hairline border-l-4 bg-surface shadow-xs hover:border-mintborder ${statusMeta.stripeClass}`;

  const isSkipReminderAction =
    cutoffBypass?.label === 'Skip Reminder' ||
    clock.actionType === AppointmentActionType.REMINDER_2H;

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
              <span className="shrink-0 rounded-lg border border-hairline bg-canvas px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-ink">
                {formatTime12h(booking.startAt)}
              </span>
              {dateBadge ? (
                <span
                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border px-2 py-0.5 text-[11px] font-extrabold ${dateBadge.badgeClass}`}
                >
                  {dateBadge.isToday ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                  ) : (
                    <CalendarDays size={11} className="shrink-0" aria-hidden="true" />
                  )}
                  {dateBadge.label}
                </span>
              ) : null}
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
              <button
                type="button"
                disabled={busy}
                onClick={() => onAcceptQuick(booking.id)}
                className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-lg bg-brand px-2.5 text-[11px] font-bold text-white shadow-xs transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-55"
              >
                {busy ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />}
                Accept
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onDeclineQuick(booking.id)}
                className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-lg border border-red-500/40 bg-red-500/10 px-2 text-[11px] font-bold text-red-600 transition hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-55 dark:text-red-400"
              >
                <X size={11} /> Decline
              </button>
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
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    onAdvanceStatus(booking.id, actions.primaryAction!.nextStatus)
                  }
                  className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-lg bg-brand px-2.5 text-[11px] font-bold text-white shadow-xs transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {busy ? <Loader2 size={11} className="animate-spin" /> : null}
                  {actions.primaryAction.label}
                </button>
              ) : null}

              {cutoffBypass ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    onAdvanceStatus(
                      booking.id,
                      cutoffBypass.nextStatus,
                      cutoffBypass.reason,
                    )
                  }
                  title={
                    isSkipReminderAction
                      ? 'Confirm booking now & skip sending reminder'
                      : 'Confirm slot directly'
                  }
                  className={`inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-lg border px-2 text-[11px] font-bold shadow-2xs transition disabled:cursor-not-allowed disabled:opacity-55 ${
                    isSkipReminderAction
                      ? 'border-sky-500/45 bg-sky-500/14 text-sky-800 hover:bg-sky-500/22 dark:border-sky-400/40 dark:bg-sky-500/18 dark:text-sky-200'
                      : 'border-amber-500/50 bg-amber-500/16 text-amber-900 hover:bg-amber-500/24 dark:border-amber-400/45 dark:bg-amber-500/18 dark:text-amber-200'
                  }`}
                >
                  {isSkipReminderAction ? (
                    <BellOff size={11} className="shrink-0" />
                  ) : (
                    <CheckCircle2 size={11} className="shrink-0" />
                  )}
                  <span className="sm:hidden">{shortBypassLabel}</span>
                  <span className="hidden sm:inline">{cutoffBypass.label}</span>
                </button>
              ) : reschedSpec.canProposeWhatsApp ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onOpenReschedule(booking)}
                  title="Reschedule slot"
                  aria-label="Reschedule booking"
                  className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-lg border border-hairline bg-surface px-2 text-[11px] font-bold text-ink-secondary transition hover:border-mintborder hover:text-ink disabled:opacity-50"
                >
                  <CalendarClock size={11} />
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
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-hairline bg-canvas text-brand transition hover:border-mintborder hover:bg-tint"
            >
              <Phone size={11} />
            </a>
          ) : null}

          <button
            type="button"
            onClick={() => onOpenDetail(booking)}
            className="inline-flex h-7 items-center gap-0.5 whitespace-nowrap rounded-lg px-1.5 text-[11px] font-bold text-brand-text transition hover:bg-tint"
          >
            <span>Details</span>
            <ArrowRight size={11} />
          </button>
        </div>
      </div>
    </div>
  );
}
