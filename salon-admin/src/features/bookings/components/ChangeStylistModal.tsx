import { useEffect, useMemo, useState } from 'react';
import { Check, UserCheck } from 'lucide-react';
import type { StaffMember } from '@/features/desk/types';
import type { BookingRecord } from '@/features/bookings/types';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

interface ChangeStylistModalProps {
  booking: BookingRecord | null;
  staff: StaffMember[];
  submitting: boolean;
  onClose: () => void;
  onConfirm: (payload: {
    id: string;
    stylistId: string;
    reason?: string;
  }) => Promise<unknown>;
}

export function ChangeStylistModal({
  booking,
  staff,
  submitting,
  onClose,
  onConfirm,
}: ChangeStylistModalProps) {
  const [selectedId, setSelectedId] = useState('');
  const [reason, setReason] = useState('');
  const [errorText, setErrorText] = useState('');

  useEffect(() => {
    if (!booking) return;
    setSelectedId(booking.stylist?.id || '');
    setReason('');
    setErrorText('');
  }, [booking]);

  const activeStaff = useMemo(
    () => staff.filter((s) => !s.status || s.status === 'ACTIVE'),
    [staff],
  );

  const unchanged = Boolean(booking && selectedId === (booking.stylist?.id || ''));

  const handleSave = async () => {
    if (!booking || !selectedId || unchanged) return;
    setErrorText('');
    try {
      await onConfirm({
        id: booking.id,
        stylistId: selectedId,
        reason: reason.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Unable to reassign specialist.',
      );
    }
  };

  return (
    <Modal
      open={Boolean(booking)}
      onClose={onClose}
      title="Change Specialist"
      subtitle={
        booking
          ? `#${booking.appointmentNumber} • ${booking.customer?.name || 'Client'}`
          : ''
      }
    >
      {booking ? (
        <div className="space-y-3.5">
          <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
            {activeStaff.map((st) => {
              const active = selectedId === st.id;
              const isCurrent = booking.stylist?.id === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSelectedId(st.id)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition ${
                    active
                      ? 'border-brand bg-tint shadow-sm'
                      : 'border-hairline bg-canvas hover:border-mintborder'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-sky-500/30 bg-sky-500/12 text-xs font-extrabold text-sky-700 dark:text-sky-300">
                      {st.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-ink">
                          {st.name}
                        </span>
                        {isCurrent ? (
                          <span className="rounded bg-surface px-1.5 py-0.5 text-[10px] font-bold text-ink-muted">
                            Current
                          </span>
                        ) : null}
                      </div>
                      <div className="truncate text-[11px] text-ink-muted">
                        {st.role || st.specialization || 'Salon Specialist'}
                        {st.statusLabel ? ` • ${st.statusLabel}` : ''}
                      </div>
                    </div>
                  </div>

                  {active ? (
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand text-white">
                      <Check size={13} />
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-secondary">
              Reason (optional)
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Chair handover / client requested specialist"
              className="h-9 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs text-ink outline-none focus:border-brand"
            />
          </div>

          {errorText ? (
            <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400">
              {errorText}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              disabled={!selectedId || unchanged}
              loading={submitting}
              onClick={handleSave}
            >
              <UserCheck size={14} /> Assign Specialist
            </Button>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
