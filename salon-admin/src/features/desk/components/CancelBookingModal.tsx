import { useState } from 'react';
import type { QueueItem } from '@/features/desk/types';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

interface CancelBookingModalProps {
  appointment: QueueItem | null;
  submitting: boolean;
  onClose: () => void;
  onConfirmCancel: (params: {
    id: string;
    fault: 'CLIENT' | 'SALON';
    reasonCategory: string;
    reason?: string;
    noPenalty: boolean;
  }) => Promise<unknown>;
}

const REASON_OPTIONS = [
  { value: 'CLIENT_UNRESPONSIVE', label: 'Customer did not arrive / unreachable', fault: 'CLIENT' as const },
  { value: 'CLIENT_MISTAKE', label: 'Customer asked to cancel', fault: 'CLIENT' as const },
  { value: 'SALON_EMERGENCY', label: 'Stylist / salon emergency', fault: 'SALON' as const },
  { value: 'OTHER', label: 'Other reason', fault: 'SALON' as const },
];

export function CancelBookingModal({
  appointment,
  submitting,
  onClose,
  onConfirmCancel,
}: CancelBookingModalProps) {
  const [reasonCategory, setReasonCategory] = useState('CLIENT_UNRESPONSIVE');
  const [fault, setFault] = useState<'CLIENT' | 'SALON'>('CLIENT');
  const [noPenalty, setNoPenalty] = useState(true);
  const [reason, setReason] = useState('');

  if (!appointment) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onConfirmCancel({
      id: appointment.id,
      fault,
      reasonCategory,
      reason: reason.trim() || undefined,
      noPenalty: fault === 'SALON' ? true : noPenalty,
    });
    setReason('');
    onClose();
  };

  return (
    <Modal
      open={Boolean(appointment)}
      onClose={onClose}
      title="Cancel Booking"
      subtitle={`${appointment.customer?.name || 'Customer'} • #${appointment.appointmentNumber}`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
            Reason Category
          </label>
          <select
            value={reasonCategory}
            onChange={(e) => {
              const val = e.target.value;
              setReasonCategory(val);
              const found = REASON_OPTIONS.find((r) => r.value === val);
              if (found) {
                setFault(found.fault);
                if (found.fault === 'SALON') setNoPenalty(true);
              }
            }}
            className="h-11 w-full rounded-xl border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-brand"
          >
            {REASON_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
            Note (Optional)
          </label>
          <input
            type="text"
            maxLength={200}
            placeholder="e.g. Client rescheduled by phone"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="h-11 w-full rounded-xl border border-hairline bg-canvas px-3.5 text-sm text-ink outline-none focus:border-brand"
          />
        </div>

        {fault === 'CLIENT' ? (
          <label className="flex items-start gap-2.5 rounded-xl border border-hairline bg-canvas p-3 text-xs text-ink-secondary">
            <input
              type="checkbox"
              checked={!noPenalty}
              onChange={(e) => setNoPenalty(!e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-brand"
            />
            <span>
              <strong className="text-ink">Record no-show strike</strong> on this customer’s WhatsApp profile
            </span>
          </label>
        ) : null}

        <div className="flex gap-2.5 pt-1">
          <Button variant="secondary" onClick={onClose} className="flex-1">
            Keep Booking
          </Button>
          <Button type="submit" variant="danger" loading={submitting} className="flex-1">
            Confirm Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}
