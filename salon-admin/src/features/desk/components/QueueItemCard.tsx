import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Phone,
  Plus,
  Scissors,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  AppointmentStatus,
  formatBookingSourceLabel,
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
import { resolveNextActionClock } from '@/features/bookings/utils/booking-filters';
import { formatTime12h } from '@/lib/utils/date-time';
import { Button } from '@/components/ui/Button';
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
  const isPendingQuick = status === AppointmentStatus.PENDING_ACCEPTANCE;
  const isReschedule = status === AppointmentStatus.PENDING_RESCHEDULE;

  useEffect(() => {
    if (!clock.targetMs || isTerminal) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [clock.targetMs, isTerminal]);

  const serviceLabel =
    item.services.map((s) => s.name).join(' + ') || 'Salon Service';
  const sourceLabel = formatBookingSourceLabel(item.source);
  const detailPath = salonSlug ? `/admin/${salonSlug}/bookings/${item.id}` : null;

  const leftBorder = clock.urgent
    ? 'border-l-red-600'
    : ACCENT_BY_STATUS[status] || 'border-l-brand';

  const cardSurfaceClass = clock.urgent
    ? 'border-red-500/45 bg-gradient-to-r from-red-500/[0.05] via-surface to-surface'
    : isPendingQuick || isReschedule
      ? 'border-amber-500/45 bg-gradient-to-r from-amber-500/[0.04] via-surface to-surface'
      : status === AppointmentStatus.SEATED_IN_CHAIR
        ? 'border-violet-500/35 bg-gradient-to-r from-violet-500/[0.04] via-surface to-surface'
        : 'border-hairline bg-surface hover:border-mintborder';

  const hasFooterActions =
    (isPendingQuick && onAcceptQuick && onDeclineQuick) ||
    actions.primaryAction ||
    cutoffBypass ||
    actions.canAddAddon ||
    actions.canCancel ||
    Boolean(item.customer?.phone);

  return (
    <div
      className={`min-w-0 overflow-hidden rounded-2xl border border-l-4 p-3 shadow-xs transition sm:p-3.5 ${leftBorder} ${cardSurfaceClass}`}
    >
      {/* Top Meta Row: Time pill · #Code · Source | Status Badge */}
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
            {formatTime12h(item.startAt)}
          </span>
          <span className="truncate font-mono text-[10.5px] font-semibold text-ink-muted">
            #{item.appointmentNumber}
          </span>
          <span className="hidden rounded-md bg-canvas px-1.5 py-0.5 text-[10px] font-semibold text-ink-muted sm:inline-block">
            {sourceLabel}
          </span>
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

        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-xs text-ink-secondary">
          <div className="flex min-w-0 items-center gap-1.5 font-medium">
            <Scissors size={12} className="shrink-0 text-brand" />
            <span className="truncate">{serviceLabel}</span>
            <span className="shrink-0 text-[11px] text-ink-muted">
              · {item.totalDurationMinutes || 30}m
            </span>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-ink-muted">
            <User size={11} className="text-ink-muted" />
            <span className="text-ink-secondary">{item.stylist?.name || 'Assigned'}</span>
          </span>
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

      {/* Single Clean Footer Action Strip */}
      {hasFooterActions ? (
        <div className="mt-2.5 flex items-center gap-1.5 border-t border-hairline/70 pt-2">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            {isPendingQuick && onAcceptQuick && onDeclineQuick ? (
              <>
                <Button
                  size="sm"
                  loading={busy}
                  onClick={() => onAcceptQuick(item.id)}
                  className="h-8 flex-1 px-2.5 text-xs sm:flex-none"
                >
                  <Check size={13} /> Accept
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => onDeclineQuick(item.id, 'Salon chair busy')}
                  className="h-8 shrink-0 border-red-500/30 px-2.5 text-xs text-red-600 hover:bg-red-500/10 dark:text-red-400"
                >
                  <X size={13} /> Decline
                </Button>
              </>
            ) : (
              <>
                {actions.primaryAction ? (
                  <Button
                    size="sm"
                    loading={busy}
                    onClick={() =>
                      onAdvanceStatus(item.id, actions.primaryAction!.nextStatus)
                    }
                    className="h-8 flex-1 whitespace-nowrap px-2.5 text-xs sm:flex-none"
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
                        item.id,
                        cutoffBypass.nextStatus,
                        cutoffBypass.reason,
                      )
                    }
                    className="h-8 shrink-0 whitespace-nowrap border-amber-500/35 bg-amber-500/10 px-2.5 text-[11px] font-bold text-amber-800 hover:bg-amber-500/20 dark:text-amber-300"
                  >
                    <CheckCircle2 size={12} />
                    {cutoffBypass.label}
                  </Button>
                ) : actions.secondarySeatAction ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() =>
                      onAdvanceStatus(item.id, actions.secondarySeatAction!.nextStatus)
                    }
                    className="h-8 shrink-0 whitespace-nowrap px-2.5 text-xs"
                  >
                    {actions.secondarySeatAction.label}
                  </Button>
                ) : isReschedule && detailPath ? (
                  <Link
                    to={detailPath}
                    state={{ booking: item }}
                    className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-xl border border-amber-500/35 bg-amber-500/10 px-2.5 text-xs font-bold text-amber-800 transition hover:bg-amber-500/20 dark:text-amber-300"
                  >
                    View Slot <ArrowUpRight size={13} />
                  </Link>
                ) : null}
              </>
            )}
          </div>

          {/* Utility Icon Buttons on Right: Call · Add Service · Cancel */}
          <div className="flex shrink-0 items-center gap-1">
            {item.customer?.phone ? (
              <a
                href={`tel:${item.customer.phone}`}
                title={`Call ${item.customer.phone}`}
                aria-label={`Call ${item.customer.name || 'client'}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-hairline bg-canvas text-ink-secondary transition hover:border-mintborder hover:bg-tint hover:text-brand-text sm:w-auto sm:gap-1 sm:px-2.5"
              >
                <Phone size={13} className="text-brand" />
                <span className="hidden text-[11px] font-bold sm:inline">Call</span>
              </a>
            ) : null}

            {actions.canAddAddon ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => onOpenAddons(item)}
                title="Add service to this visit"
                aria-label="Add service"
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-hairline bg-surface text-ink-secondary transition hover:border-mintborder hover:text-ink disabled:opacity-50 sm:w-auto sm:gap-1 sm:px-2.5"
              >
                <Plus size={14} />
                <span className="hidden text-[11px] font-bold sm:inline">Service</span>
              </button>
            ) : null}

            {actions.canCancel ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => onOpenCancel(item)}
                title="Cancel booking"
                aria-label="Cancel booking"
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-transparent text-red-600 transition hover:bg-red-500/10 disabled:opacity-50 dark:text-red-400 sm:w-auto sm:gap-1 sm:px-2"
              >
                <XCircle size={14} />
                <span className="hidden text-[11px] font-bold sm:inline">Cancel</span>
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
