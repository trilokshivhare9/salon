import {
  BellOff,
  CalendarClock,
  Check,
  CheckCircle2,
  Loader2,
  X,
  XCircle,
} from 'lucide-react';
import {
  AppointmentActionType,
  AppointmentStatus,
  normalizeAppointmentStatus,
} from '@/config/booking-enums';
import type {
  CutoffBypassSpec,
  DeskNextStatus,
  QueueCardActionSpec,
} from '@/features/desk/utils/appointment-actions';
import { Card } from '@/components/ui/Card';

interface BookingDetailActionsCardProps {
  status: string;
  actionType?: string | null;
  actions: QueueCardActionSpec;
  cutoffBypass: CutoffBypassSpec | null;
  canProposeReschedule: boolean;
  busy: boolean;
  variant?: 'sidebar' | 'mobile';
  onAdvanceStatus: (nextStatus: DeskNextStatus, reason?: string) => void;
  onAcceptQuick: () => void;
  onDeclineQuick: () => void;
  onOpenReschedule: () => void;
  onOpenCancel: () => void;
}

export function BookingDetailActionsCard({
  status,
  actionType,
  actions,
  cutoffBypass,
  canProposeReschedule,
  busy,
  variant = 'sidebar',
  onAdvanceStatus,
  onAcceptQuick,
  onDeclineQuick,
  onOpenReschedule,
  onOpenCancel,
}: BookingDetailActionsCardProps) {
  const normalized = normalizeAppointmentStatus(status);
  const isPendingQuick = normalized === AppointmentStatus.PENDING_ACCEPTANCE;
  const isBooked = normalized === AppointmentStatus.BOOKED;
  const showSeatNow = Boolean(actions.secondarySeatAction) && !isBooked;
  const canCancel =
    actions.canCancel || normalized === AppointmentStatus.PENDING_RESCHEDULE;
  const isSkipReminder =
    cutoffBypass?.label === 'Skip Reminder' ||
    actionType === AppointmentActionType.REMINDER_2H;

  const hasAnyAction =
    isPendingQuick ||
    Boolean(actions.primaryAction) ||
    showSeatNow ||
    Boolean(cutoffBypass) ||
    canProposeReschedule ||
    canCancel;

  if (!hasAnyAction) return null;

  const primaryClass =
    'inline-flex h-10 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-brand px-3.5 text-xs font-bold text-white shadow-xs transition hover:bg-brand-hover disabled:opacity-55';
  const secondaryActionClass =
    'inline-flex h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-hairline bg-surface px-3 text-xs font-bold text-ink transition hover:border-mintborder hover:bg-tint disabled:opacity-55';
  const bypassClass = isSkipReminder
    ? 'inline-flex h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-sky-500/45 bg-sky-500/12 px-3 text-xs font-bold text-sky-800 transition hover:bg-sky-500/20 disabled:opacity-55 dark:border-sky-400/40 dark:bg-sky-500/18 dark:text-sky-200'
    : 'inline-flex h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-500/50 bg-amber-500/14 px-3 text-xs font-bold text-amber-900 transition hover:bg-amber-500/22 disabled:opacity-55 dark:border-amber-400/45 dark:bg-amber-500/18 dark:text-amber-200';
  const rescheduleClass =
    'inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-500/35 bg-amber-500/[0.07] px-3 text-xs font-bold text-amber-900 transition hover:border-amber-500/60 hover:bg-amber-500/14 disabled:opacity-55 dark:text-amber-200';
  const cancelClass =
    'inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-red-500/30 bg-red-500/[0.07] px-3 text-xs font-bold text-red-600 transition hover:bg-red-500/15 disabled:opacity-55 dark:text-red-400';

  if (variant === 'mobile') {
    const mobileSecondary = cutoffBypass ? (
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          onAdvanceStatus(cutoffBypass.nextStatus, cutoffBypass.reason)
        }
        className={bypassClass}
      >
        {isSkipReminder ? (
          <BellOff size={13} className="shrink-0" />
        ) : (
          <CheckCircle2 size={13} className="shrink-0" />
        )}
        {cutoffBypass.label}
      </button>
    ) : showSeatNow && actions.secondarySeatAction ? (
      <button
        type="button"
        disabled={busy}
        onClick={() => onAdvanceStatus(actions.secondarySeatAction!.nextStatus)}
        className={secondaryActionClass}
      >
        {actions.secondarySeatAction.label}
      </button>
    ) : null;

    return (
      <Card className="space-y-2 border-hairline bg-surface p-3 shadow-sm">
        {isPendingQuick ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={onAcceptQuick}
              className={primaryClass}
            >
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              Accept
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onDeclineQuick}
              className={cancelClass}
            >
              <X size={14} /> Decline
            </button>
          </div>
        ) : null}

        {actions.primaryAction || mobileSecondary ? (
          <div
            className={`grid gap-2 ${
              actions.primaryAction && mobileSecondary ? 'grid-cols-2' : 'grid-cols-1'
            }`}
          >
            {actions.primaryAction ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => onAdvanceStatus(actions.primaryAction!.nextStatus)}
                className={primaryClass.replace('h-10', 'h-9')}
              >
                {busy ? <Loader2 size={13} className="animate-spin" /> : null}
                {actions.primaryAction.label}
              </button>
            ) : null}
            {mobileSecondary}
          </div>
        ) : null}

        {canProposeReschedule || canCancel ? (
          <div
            className={`grid gap-2 ${
              canProposeReschedule && canCancel ? 'grid-cols-2' : 'grid-cols-1'
            }`}
          >
            {canProposeReschedule ? (
              <button
                type="button"
                disabled={busy}
                onClick={onOpenReschedule}
                className={rescheduleClass}
              >
                <CalendarClock size={13} className="shrink-0" />
                Reschedule
              </button>
            ) : null}
            {canCancel ? (
              <button
                type="button"
                disabled={busy}
                onClick={onOpenCancel}
                className={cancelClass}
              >
                <XCircle size={13} className="shrink-0" /> Cancel
              </button>
            ) : null}
          </div>
        ) : null}
      </Card>
    );
  }

  return (
    <Card className="space-y-2.5 border-hairline bg-surface p-4 sm:p-5">
      <h2 className="text-sm font-extrabold text-ink">Booking Actions</h2>

      {isPendingQuick ? (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onAcceptQuick}
            className={primaryClass}
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
            Accept Request
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onDeclineQuick}
            className={cancelClass}
          >
            <X size={14} /> Decline
          </button>
        </div>
      ) : null}

      {actions.primaryAction ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => onAdvanceStatus(actions.primaryAction!.nextStatus)}
          className={primaryClass}
        >
          {busy ? <Loader2 size={14} className="animate-spin" /> : null}
          {actions.primaryAction.label}
        </button>
      ) : null}

      {showSeatNow && actions.secondarySeatAction ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => onAdvanceStatus(actions.secondarySeatAction!.nextStatus)}
          className={secondaryActionClass}
        >
          {actions.secondarySeatAction.label}
        </button>
      ) : null}

      {cutoffBypass ? (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            onAdvanceStatus(cutoffBypass.nextStatus, cutoffBypass.reason)
          }
          title={
            isSkipReminder
              ? 'Confirm booking now & skip WhatsApp reminder'
              : 'Confirm slot directly'
          }
          className={bypassClass}
        >
          {isSkipReminder ? (
            <BellOff size={13} className="shrink-0" />
          ) : (
            <CheckCircle2 size={13} className="shrink-0" />
          )}
          {cutoffBypass.label}
        </button>
      ) : null}

      {canProposeReschedule || canCancel ? (
        <div
          className={`grid gap-2 pt-0.5 ${
            canProposeReschedule && canCancel ? 'grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {canProposeReschedule ? (
            <button
              type="button"
              disabled={busy}
              onClick={onOpenReschedule}
              className={rescheduleClass}
            >
              <CalendarClock size={13} className="shrink-0" />
              Reschedule
            </button>
          ) : null}

          {canCancel ? (
            <button
              type="button"
              disabled={busy}
              onClick={onOpenCancel}
              className={cancelClass}
            >
              <XCircle size={13} className="shrink-0" /> Cancel
            </button>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
