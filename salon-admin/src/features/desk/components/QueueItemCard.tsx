import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  BellOff,
  CalendarDays,
  Check,
  CheckCircle2,
  Loader2,
  Phone,
  Plus,
  Scissors,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  AppointmentActionType,
  AppointmentStatus,
  formatCancellationReason,
  isTerminalAppointmentStatus,
  normalizeAppointmentStatus,
} from '@/config/booking-enums';
import type { QueueItem } from '@/features/desk/types';
import {
  getCutoffBypassAction,
  getQueueActionsForStatus,
  type DeskNextStatus,
} from '@/features/desk/utils/appointment-actions';
import {
  getBookingDateBadgeMeta,
  resolveNextActionClock,
} from '@/features/bookings/utils/booking-filters';
import { formatTime12h } from '@/lib/utils/date-time';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { NextActionBanner } from '@/features/bookings/components/NextActionBanner';

interface QueueItemCardProps {
  item: QueueItem;
  salonSlug?: string;
  busy: boolean;
  onAdvanceStatus: (id: string, nextStatus: DeskNextStatus, reason?: string) => void;
  onAcceptQuick?: (id: string) => void;
  onDeclineQuick?: (id: string, reason?: string) => void;
  onOpenAddons: (item: QueueItem) => void;
  onOpenCancel: (item: QueueItem) => void;
}

const ACCENT_BY_STATUS: Record<string, string> = {
  SEATED_IN_CHAIR: 'border-l-violet-600',
  CHECKED_IN: 'border-l-teal-500',
  ON_THE_WAY: 'border-l-teal-500',
  CONFIRMED: 'border-l-sky-500',
  BOOKED: 'border-l-sky-500',
  PENDING_ACCEPTANCE: 'border-l-amber-500',
  PENDING_RESCHEDULE: 'border-l-amber-500',
  COMPLETED: 'border-l-emerald-500',
  CANCELLED: 'border-l-rose-400',
  REJECTED: 'border-l-rose-400',
};

export function QueueItemCard({
  item,
  salonSlug,
  busy,
  onAdvanceStatus,
  onAcceptQuick,
  onDeclineQuick,
  onOpenAddons,
  onOpenCancel,
}: QueueItemCardProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const status = normalizeAppointmentStatus(item.status);
  const actions = getQueueActionsForStatus(status);
  const clock = resolveNextActionClock(item, nowMs);
  const cutoffBypass = getCutoffBypassAction(status, clock.actionType);
  const isTerminal = isTerminalAppointmentStatus(status);
  const isCompleted = status === AppointmentStatus.COMPLETED;
  const isClosed =
    status === AppointmentStatus.CANCELLED || status === AppointmentStatus.REJECTED;
  const isSeated = status === AppointmentStatus.SEATED_IN_CHAIR;
  const isPendingQuick = status === AppointmentStatus.PENDING_ACCEPTANCE;
  const isReschedule = status === AppointmentStatus.PENDING_RESCHEDULE;
  const dateBadge = getBookingDateBadgeMeta(item.startAt);
  const isSkipReminderAction =
    cutoffBypass?.label === 'Skip Reminder' ||
    clock.actionType === AppointmentActionType.REMINDER_2H ||
    clock.actionType === AppointmentActionType.ARRIVAL_15M;

  useEffect(() => {
    if (!clock.targetMs || isTerminal) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [clock.targetMs, isTerminal]);

  const primaryServiceName = item.services[0]?.name || 'Salon Service';
  const extraServiceCount = Math.max(0, item.services.length - 1);
  const detailPath = salonSlug ? `/admin/${salonSlug}/bookings/${item.id}` : null;

  const leftBorder = clock.urgent
    ? 'border-l-rose-600'
    : isSeated
      ? 'border-l-violet-600'
      : isPendingQuick || isReschedule
        ? 'border-l-amber-500'
        : !isTerminal && dateBadge?.isToday
          ? 'border-l-emerald-500'
          : !isTerminal && dateBadge
            ? 'border-l-amber-500'
            : ACCENT_BY_STATUS[status] || 'border-l-brand';

  const cardSurfaceClass = clock.urgent
    ? 'border-rose-500/60 bg-gradient-to-br from-rose-500/[0.07] via-surface to-surface ring-1 ring-rose-500/20 shadow-[0_3px_14px_-4px_rgba(244,63,94,0.24)] hover:border-rose-500'
    : isSeated
      ? 'border-violet-500/45 bg-gradient-to-br from-violet-500/[0.07] via-surface to-surface ring-1 ring-violet-500/20 shadow-[0_3px_14px_-4px_rgba(139,92,246,0.22)]'
      : isPendingQuick || isReschedule
        ? 'border-amber-400/60 bg-gradient-to-br from-amber-500/[0.08] via-surface to-surface ring-1 ring-amber-400/25 shadow-[0_3px_14px_-4px_rgba(245,158,11,0.24)] hover:border-amber-500'
        : isCompleted
          ? 'border-emerald-500/35 bg-gradient-to-br from-emerald-500/[0.05] via-surface to-surface shadow-xs hover:border-emerald-500/55'
          : isClosed
            ? 'border-rose-400/40 bg-gradient-to-br from-rose-500/[0.05] via-surface to-surface shadow-xs hover:border-rose-400/60'
            : !isTerminal && dateBadge?.isToday
              ? 'border-emerald-500/50 bg-gradient-to-br from-emerald-500/[0.07] via-surface to-surface ring-1 ring-emerald-500/20 shadow-[0_3px_14px_-4px_rgba(16,150,72,0.22)] hover:border-emerald-500/80'
              : !isTerminal && dateBadge
                ? 'border-amber-400/60 bg-gradient-to-br from-amber-500/[0.08] via-surface to-emerald-500/[0.02] ring-1 ring-amber-400/20 shadow-[0_3px_14px_-4px_rgba(245,158,11,0.24)] hover:border-amber-500'
                : 'border-hairline bg-surface hover:border-mintborder';

  const hasFooterActions =
    isCompleted ||
    isClosed ||
    (isPendingQuick && onAcceptQuick && onDeclineQuick) ||
    actions.primaryAction ||
    cutoffBypass ||
    actions.canAddAddon ||
    actions.canCancel ||
    Boolean(item.customer?.phone);

  return (
    <div
      className={`flex h-full min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-l-4 p-3 shadow-xs transition sm:p-3.5 ${leftBorder} ${cardSurfaceClass}`}
    >
      <div>
      {/* Top Meta Row: Time · Semantic Date Pill | Status Badge */}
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
            {formatTime12h(item.startAt)}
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

        <StatusBadge status={item.status} className="shrink-0" />
      </div>

      {/* Main Content: Client + Price & Service + Stylist */}
      <div className="mt-2 min-w-0">
        <div className="flex items-baseline justify-between gap-2">
          {detailPath ? (
            <Link
              to={detailPath}
              state={{ booking: item }}
              className="min-w-0 truncate text-[15px] font-extrabold text-ink transition hover:text-brand-text"
            >
              {item.customer?.name || 'Customer'}
            </Link>
          ) : (
            <h3 className="min-w-0 truncate text-[15px] font-extrabold text-ink">
              {item.customer?.name || 'Customer'}
            </h3>
          )}
          <span className="shrink-0 text-[15px] font-extrabold tabular-nums text-ink">
            ₹{Number(item.totalPrice || 0).toLocaleString('en-IN')}
          </span>
        </div>

        <div className="mt-1 space-y-0.5 text-xs text-ink-secondary">
          <div className="flex min-w-0 items-center gap-1.5 font-medium">
            <Scissors size={12} className="shrink-0 text-brand" />
            <span className="min-w-0 truncate text-ink">{primaryServiceName}</span>
            {extraServiceCount > 0 ? (
              <span className="shrink-0 whitespace-nowrap rounded-md border border-mintborder bg-tint px-1.5 py-0 text-[10px] font-extrabold leading-4 text-brand-text">
                +{extraServiceCount} more
              </span>
            ) : null}
            <span className="shrink-0 whitespace-nowrap text-[11px] font-medium text-ink-muted">
              · {item.totalDurationMinutes || 30}m
            </span>
          </div>
          <div className="flex items-center gap-1 text-[11px] font-semibold text-ink-muted">
            <User size={11} className="shrink-0 text-ink-muted" />
            <span className="truncate text-ink-secondary">
              {item.stylist?.name || 'Assigned'}
            </span>
          </div>
        </div>
      </div>

      {/* Compact Single-Line Countdown Strip */}
      {!isTerminal ? (
        <NextActionBanner clock={clock} compact className="mt-2" />
      ) : null}

      {/* Cancellation / Reject Note for History Items */}
      {isTerminal && formatCancellationReason(item.cancellationReason) ? (
        <p className="mt-1.5 truncate text-[11px] text-ink-muted">
          {formatCancellationReason(item.cancellationReason)}
        </p>
      ) : null}
      </div>

      {/* Single Clean Footer Action Strip */}
      {hasFooterActions ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 border-t border-hairline/70 pt-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {isPendingQuick && onAcceptQuick && onDeclineQuick ? (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onAcceptQuick(item.id)}
                  className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-brand px-2.5 text-[11px] font-bold text-white shadow-2xs transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-55 sm:h-8 sm:rounded-xl sm:px-3 sm:text-xs"
                >
                  {busy ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />}
                  Accept
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onDeclineQuick(item.id, 'Salon chair busy')}
                  className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 text-[11px] font-bold text-rose-600 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-55 dark:text-rose-400 sm:h-8 sm:rounded-xl sm:px-3 sm:text-xs"
                >
                  <X size={11} /> Decline
                </button>
              </>
            ) : isCompleted ? (
              <span className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-lg border border-emerald-500/30 bg-tint px-2.5 text-[11px] font-bold text-brand-text sm:h-8 sm:rounded-xl sm:text-xs">
                <CheckCircle2 size={12} className="shrink-0" />
                Visit Done
              </span>
            ) : isClosed ? (
              <span className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 text-[11px] font-bold text-rose-600 dark:text-rose-400 sm:h-8 sm:rounded-xl sm:text-xs">
                <XCircle size={12} className="shrink-0" />
                {status === AppointmentStatus.REJECTED ? 'Declined' : 'Cancelled'}
              </span>
            ) : (
              <>
                {actions.primaryAction ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      onAdvanceStatus(item.id, actions.primaryAction!.nextStatus)
                    }
                    className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-brand px-2.5 text-[11px] font-bold text-white shadow-2xs transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-55 sm:h-8 sm:rounded-xl sm:px-3 sm:text-xs"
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
                        item.id,
                        cutoffBypass.nextStatus,
                        cutoffBypass.reason,
                      )
                    }
                    title={
                      isSkipReminderAction
                        ? 'Skip reminder & mark ready for visit'
                        : 'Confirm slot directly'
                    }
                    className={`inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 text-[11px] font-bold shadow-2xs transition disabled:cursor-not-allowed disabled:opacity-55 sm:h-8 sm:gap-1.5 sm:rounded-xl sm:px-3 sm:text-xs ${
                      isSkipReminderAction
                        ? 'border-sky-500/45 bg-sky-500/14 text-sky-800 hover:bg-sky-500/22 dark:border-sky-400/40 dark:bg-sky-500/18 dark:text-sky-200'
                        : 'border-amber-500/50 bg-amber-500/16 text-amber-900 hover:bg-amber-500/24 dark:border-amber-400/45 dark:bg-amber-500/18 dark:text-amber-200'
                    }`}
                  >
                    {isSkipReminderAction ? (
                      <BellOff size={11} className="shrink-0 sm:h-3 sm:w-3" />
                    ) : (
                      <CheckCircle2 size={11} className="shrink-0 sm:h-3 sm:w-3" />
                    )}
                    {cutoffBypass.label}
                  </button>
                ) : actions.secondarySeatAction ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      onAdvanceStatus(item.id, actions.secondarySeatAction!.nextStatus)
                    }
                    className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-hairline bg-surface px-2.5 text-[11px] font-bold text-ink transition hover:border-mintborder hover:text-brand-text disabled:cursor-not-allowed disabled:opacity-55 sm:h-8 sm:rounded-xl sm:px-3 sm:text-xs"
                  >
                    {actions.secondarySeatAction.label}
                  </button>
                ) : isReschedule && detailPath ? (
                  <Link
                    to={detailPath}
                    state={{ booking: item }}
                    className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 text-[11px] font-bold text-amber-800 transition hover:bg-amber-500/20 dark:text-amber-300 sm:h-8 sm:rounded-xl sm:text-xs"
                  >
                    View Slot <ArrowUpRight size={12} />
                  </Link>
                ) : null}
              </>
            )}
          </div>

          {/* Utility Icon Buttons on Right: Call · Add Service · Cancel / Details */}
          <div className="flex shrink-0 items-center gap-1.5">
            {item.customer?.phone ? (
              <a
                href={`tel:${item.customer.phone}`}
                title={`Call ${item.customer.phone}`}
                aria-label={`Call ${item.customer.name || 'client'}`}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-hairline bg-canvas text-ink-secondary transition hover:border-mintborder hover:bg-tint hover:text-brand-text sm:h-8 sm:w-8 sm:rounded-xl 2xl:w-auto 2xl:gap-1 2xl:px-2.5"
              >
                <Phone size={12} className="text-brand" />
                <span className="hidden text-[11px] font-bold 2xl:inline">Call</span>
              </a>
            ) : null}

            {actions.canAddAddon ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => onOpenAddons(item)}
                title="Add service to this visit"
                aria-label="Add service"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-hairline bg-surface text-ink-secondary transition hover:border-mintborder hover:text-ink disabled:opacity-50 sm:h-8 sm:w-8 sm:rounded-xl 2xl:w-auto 2xl:gap-1 2xl:px-2.5"
              >
                <Plus size={13} />
                <span className="hidden text-[11px] font-bold 2xl:inline">Service</span>
              </button>
            ) : null}

            {actions.canCancel ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => onOpenCancel(item)}
                title="Cancel booking"
                aria-label="Cancel booking"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/[0.06] text-rose-600 transition hover:border-rose-500/50 hover:bg-rose-500/15 disabled:opacity-50 dark:text-rose-400 sm:h-8 sm:w-8 sm:rounded-xl 2xl:w-auto 2xl:gap-1 2xl:px-2"
              >
                <XCircle size={13} />
                <span className="hidden text-[11px] font-bold 2xl:inline">Cancel</span>
              </button>
            ) : isTerminal && detailPath ? (
              <Link
                to={detailPath}
                state={{ booking: item }}
                className="inline-flex h-7 items-center gap-0.5 whitespace-nowrap rounded-lg border border-hairline bg-canvas px-2.5 text-[11px] font-bold text-ink-secondary transition hover:border-mintborder hover:bg-tint hover:text-brand-text sm:h-8 sm:rounded-xl sm:text-xs"
              >
                Details →
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
