import {
  CalendarCheck2,
  CheckCircle2,
  Clock,
  MessageSquare,
  XCircle,
} from 'lucide-react';
import type { LeaveMutationResult } from '@/features/stylists/types';
import {
  computeLeaveDayCount,
  formatShortDateLabel,
} from '@/features/stylists/utils/break-and-leave-helpers';
import { formatTimeCompact12h } from '@/features/stylists/utils/schedule-summary';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

interface LeaveOutcomeModalProps {
  open: boolean;
  result: LeaveMutationResult | null;
  stylistName: string;
  mode: 'apply' | 'extend';
  onClose: () => void;
}

export function LeaveOutcomeModal({
  open,
  result,
  stylistName,
  mode,
  onClose,
}: LeaveOutcomeModalProps) {
  if (!result) return null;

  const absence = result.absence;
  const bookings = result.rescheduledBookings ?? [];
  const daysCount = absence
    ? computeLeaveDayCount(absence.startDate, absence.endDate)
    : 1;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === 'extend' ? 'Leave Extended' : 'Leave Confirmed'}
      subtitle={`${stylistName} · Booking calendar updated`}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        {/* Leave Summary Strip */}
        <div className="rounded-2xl border border-hairline bg-canvas p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-300">
                <CalendarCheck2 size={16} />
              </span>
              <div>
                <div className="text-xs font-extrabold text-ink">
                  {absence
                    ? absence.startDate === absence.endDate
                      ? formatShortDateLabel(absence.startDate)
                      : `${formatShortDateLabel(absence.startDate)} → ${formatShortDateLabel(absence.endDate)}`
                    : 'Schedule Updated'}
                </div>
                <div className="text-[11px] font-medium text-ink-muted">
                  {absence?.isPartialDay && absence.startTime && absence.endTime ? (
                    <span className="inline-flex items-center gap-1">
                      <Clock size={10} /> Partial Day ·{' '}
                      {formatTimeCompact12h(absence.startTime)} –{' '}
                      {formatTimeCompact12h(absence.endTime)}
                    </span>
                  ) : (
                    `${daysCount} ${daysCount === 1 ? 'Day' : 'Days'} · WhatsApp booking slots blocked`
                  )}
                </div>
              </div>
            </div>

            <span className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[10.5px] font-extrabold text-rose-800 dark:text-rose-200">
              Leave Active
            </span>
          </div>
        </div>

        {/* Client Impact & WhatsApp Notifications */}
        {bookings.length > 0 ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2.5">
              <div className="flex items-center gap-2">
                <MessageSquare
                  size={16}
                  className="shrink-0 text-emerald-600 dark:text-emerald-400"
                />
                <div>
                  <div className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
                    {bookings.length} Customer{' '}
                    {bookings.length === 1 ? 'Booking' : 'Bookings'} Handled
                  </div>
                  <div className="text-[11px] text-emerald-800/85 dark:text-emerald-300/85">
                    Clients were automatically notified via WhatsApp
                  </div>
                </div>
              </div>
            </div>

            <div className="max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
              {bookings.map((b, idx) => {
                const isCancelledFallback =
                  b.action === 'CANCELLED_ZERO_PENALTY';
                return (
                  <div
                    key={b.appointmentId || `${b.appointmentNumber || idx}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-hairline bg-canvas px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-extrabold text-ink">
                        {b.appointmentNumber ? `#${b.appointmentNumber} · ` : ''}
                        {b.customerName || 'Client'}
                      </div>
                      <div className="truncate text-[10.5px] font-medium text-ink-muted">
                        {b.proposedSlot
                          ? `Proposed: ${b.proposedSlot}`
                          : b.reason || b.customerPhone || 'WhatsApp notified'}
                      </div>
                    </div>

                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        isCancelledFallback
                          ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
                          : 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                      }`}
                    >
                      {isCancelledFallback ? (
                        <>
                          <XCircle size={10} /> Cancelled (0 Fee)
                        </>
                      ) : (
                        <>
                          <CheckCircle2 size={10} /> Slot Proposed
                        </>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 size={15} className="shrink-0 text-emerald-600" />
            <span>
              Zero existing customer bookings were affected by this update.
            </span>
          </div>
        )}

        <div className="flex justify-end border-t border-hairline pt-3">
          <Button size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </Modal>
  );
}
