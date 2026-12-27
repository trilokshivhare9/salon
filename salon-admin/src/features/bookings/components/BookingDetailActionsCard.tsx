import {
  CalendarClock,
  Check,
  ShieldCheck,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { AppointmentStatus, normalizeAppointmentStatus } from '@/config/booking-enums';
import type {
  CutoffBypassSpec,
  DeskNextStatus,
  QueueCardActionSpec,
} from '@/features/desk/utils/appointment-actions';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

interface BookingDetailActionsCardProps {
  status: string;
  actions: QueueCardActionSpec;
  cutoffBypass: CutoffBypassSpec | null;
  canProposeReschedule: boolean;
  canReassignStylist: boolean;
  busy: boolean;
  onAdvanceStatus: (nextStatus: DeskNextStatus, reason?: string) => void;
  onAcceptQuick: () => void;
  onDeclineQuick: () => void;
  onOpenReschedule: () => void;
  onOpenChangeStylist: () => void;
  onOpenCancel: () => void;
}

export function BookingDetailActionsCard({
  status,
  actions,
  cutoffBypass,
  canProposeReschedule,
  canReassignStylist,
  busy,
  onAdvanceStatus,
  onAcceptQuick,
  onDeclineQuick,
  onOpenReschedule,
  onOpenChangeStylist,
  onOpenCancel,
}: BookingDetailActionsCardProps) {
  const normalized = normalizeAppointmentStatus(status);
  const isPendingQuick = normalized === AppointmentStatus.PENDING_ACCEPTANCE;
  const canCancel =
    actions.canCancel || normalized === AppointmentStatus.PENDING_RESCHEDULE;
  const hasAnyAction =
    isPendingQuick ||
    Boolean(actions.primaryAction) ||
    Boolean(actions.secondarySeatAction) ||
    Boolean(cutoffBypass) ||
    canProposeReschedule ||
    canReassignStylist ||
    canCancel;

  if (!hasAnyAction) return null;

  return (
    <Card className="space-y-2 p-3.5 sm:space-y-2.5 sm:p-4">
      <h2 className="hidden text-xs font-extrabold uppercase tracking-wider text-ink-muted lg:block">
        Desk Controls
      </h2>

      {isPendingQuick ? (
        <div className="grid grid-cols-2 gap-2">
          <Button loading={busy} onClick={onAcceptQuick} className="whitespace-nowrap">
            <Check size={14} /> Accept Slot
          </Button>
          <Button variant="danger" disabled={busy} onClick={onDeclineQuick} className="whitespace-nowrap">
            <X size={14} /> Decline
          </Button>
        </div>
      ) : null}

      {/* Row 1: Primary Action + Compact Cancel side-by-side */}
      {actions.primaryAction || actions.secondarySeatAction || canCancel ? (
        <div className="flex items-center gap-2">
          {actions.primaryAction ? (
            <Button
              className="flex-1 whitespace-nowrap"
              loading={busy}
              onClick={() => onAdvanceStatus(actions.primaryAction!.nextStatus)}
            >
              {actions.primaryAction.label}
            </Button>
          ) : null}

          {actions.secondarySeatAction ? (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() =>
                onAdvanceStatus(actions.secondarySeatAction!.nextStatus)
              }
              className="shrink-0 whitespace-nowrap"
            >
              {actions.secondarySeatAction.label}
            </Button>
          ) : null}

          {canCancel ? (
            <Button
              variant="ghost"
              disabled={busy}
              onClick={onOpenCancel}
              className={`shrink-0 whitespace-nowrap border border-red-500/25 bg-red-500/8 px-3 text-red-600 hover:bg-red-500/15 dark:text-red-400 ${
                !actions.primaryAction && !actions.secondarySeatAction ? 'flex-1' : ''
              }`}
            >
              <XCircle size={14} /> Cancel
            </Button>
          ) : null}
        </div>
      ) : null}

      {/* Row 2: Equal-Width Reschedule & Change Stylist */}
      {canProposeReschedule || canReassignStylist ? (
        <div
          className={`grid gap-2 ${
            canProposeReschedule && canReassignStylist ? 'grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {canProposeReschedule ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={onOpenReschedule}
              className="min-h-[38px] w-full whitespace-nowrap px-2.5 text-xs"
            >
              <CalendarClock size={13} /> Reschedule
            </Button>
          ) : null}

          {canReassignStylist ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={onOpenChangeStylist}
              className="min-h-[38px] w-full whitespace-nowrap px-2.5 text-xs"
            >
              <UserCheck size={13} /> Change Stylist
            </Button>
          ) : null}
        </div>
      ) : null}

      {/* Optional Cutoff Bypass */}
      {cutoffBypass ? (
        <Button
          size="sm"
          variant="secondary"
          disabled={busy}
          onClick={() =>
            onAdvanceStatus(cutoffBypass.nextStatus, cutoffBypass.reason)
          }
          className="w-full whitespace-nowrap border-amber-500/40 bg-amber-500/10 text-amber-800 hover:bg-amber-500/20 dark:text-amber-300"
        >
          <ShieldCheck size={14} /> {cutoffBypass.label} (Skip Auto-Cancel)
        </Button>
      ) : null}
    </Card>
  );
}
