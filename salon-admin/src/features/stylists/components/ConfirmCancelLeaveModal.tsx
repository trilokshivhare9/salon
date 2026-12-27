import { AlertTriangle, Clock } from 'lucide-react';
import type { StylistLeaveRecord } from '@/features/stylists/types';
import {
  computeLeaveDayCount,
  formatShortDateLabel,
  LEAVE_TYPE_META,
} from '@/features/stylists/utils/break-and-leave-helpers';
import { formatTimeCompact12h } from '@/features/stylists/utils/schedule-summary';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

interface ConfirmCancelLeaveModalProps {
  leave: StylistLeaveRecord | null;
  stylistName: string;
  busy?: boolean;
  onClose: () => void;
  onConfirm: (leave: StylistLeaveRecord) => Promise<void>;
}

export function ConfirmCancelLeaveModal({
  leave,
  stylistName,
  busy = false,
  onClose,
  onConfirm,
}: ConfirmCancelLeaveModalProps) {
  if (!leave) return null;

  const meta = LEAVE_TYPE_META[leave.leaveType] || LEAVE_TYPE_META.OTHER;
  const days = computeLeaveDayCount(leave.startDate, leave.endDate);
  const dateText =
    leave.startDate === leave.endDate
      ? formatShortDateLabel(leave.startDate)
      : `${formatShortDateLabel(leave.startDate)} → ${formatShortDateLabel(leave.endDate)}`;

  return (
    <Modal
      open={Boolean(leave)}
      onClose={onClose}
      title="Cancel Scheduled Leave?"
      subtitle={`${stylistName} · ${dateText}`}
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-hairline bg-canvas p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
            >
              {meta.label}
            </span>
            <span className="text-[11px] font-bold text-ink-muted">
              {leave.isPartialDay && leave.startTime && leave.endTime ? (
                <span className="inline-flex items-center gap-1">
                  <Clock size={10} /> {formatTimeCompact12h(leave.startTime)} –{' '}
                  {formatTimeCompact12h(leave.endTime)}
                </span>
              ) : (
                `${days} ${days === 1 ? 'Day' : 'Days'}`
              )}
            </span>
          </div>
          {leave.reason ? (
            <p className="mt-1.5 text-xs font-semibold text-ink">{leave.reason}</p>
          ) : null}
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs font-medium text-amber-900 dark:text-amber-200">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600" />
          <span>
            Cancelling will immediately reopen {stylistName}&apos;s time slots for
            new WhatsApp &amp; online bookings on these dates.
          </span>
        </div>

        <div className="flex justify-end gap-2 border-t border-hairline pt-3">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Keep Leave
          </Button>
          <Button
            variant="danger"
            size="sm"
            loading={busy}
            onClick={() => void onConfirm(leave)}
          >
            Yes, Cancel Leave
          </Button>
        </div>
      </div>
    </Modal>
  );
}
