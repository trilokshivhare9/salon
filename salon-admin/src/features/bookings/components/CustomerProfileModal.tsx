import { useEffect, useState } from 'react';
import { Loader2, Phone, ShieldAlert, Unlock } from 'lucide-react';
import {
  useCustomerDetail,
  useCustomerMutations,
} from '@/features/bookings/hooks/useCustomersData';
import { prepareSalonCustomerDetail } from '@/features/bookings/data/client-crm-showcase';
import { computeCustomerLifetimeSpend } from '@/features/bookings/utils/strike-helpers';
import { formatTime12h } from '@/lib/utils/date-time';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { FeedbackBadge } from '@/features/reviews/components/FeedbackBadge';

interface CustomerProfileModalProps {
  customerId: string | null;
  onClose: () => void;
}

export function CustomerProfileModal({
  customerId,
  onClose,
}: CustomerProfileModalProps) {
  const detailQuery = useCustomerDetail(customerId);
  const mutations = useCustomerMutations();
  const customer = detailQuery.data
    ? prepareSalonCustomerDetail(detailQuery.data)
    : undefined;

  const [strikes, setStrikes] = useState(0);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    if (!customer) return;
    setStrikes(Number(customer.yearlyNoShowCount || 0));
    setBlocked(Boolean(customer.isBookingBlocked));
  }, [customer]);

  const dirty = Boolean(
    customer &&
      (strikes !== Number(customer.yearlyNoShowCount || 0) ||
        blocked !== Boolean(customer.isBookingBlocked)),
  );

  const lifetimeSpend = customer
    ? customer.stats?.totalSpend ??
      computeCustomerLifetimeSpend(customer.appointments || [])
    : 0;
  const completedCount = customer
    ? customer.stats?.completedVisits ??
      (customer.appointments || []).filter(
        (a) => String(a.status).toUpperCase() === 'COMPLETED',
      ).length
    : 0;

  const handleSaveStrikes = async () => {
    if (!customer) return;
    await mutations.strikesMutation.mutateAsync({
      id: customer.id,
      yearlyNoShowCount: strikes,
      isBookingBlocked: blocked,
    });
  };

  const handleUnblock = async () => {
    if (!customer) return;
    await mutations.unblockMutation.mutateAsync(customer.id);
    setStrikes(0);
    setBlocked(false);
  };

  return (
    <Modal
      open={Boolean(customerId)}
      onClose={onClose}
      title={customer?.name || 'Client Profile & Strikes'}
      subtitle={customer?.phone || 'Loading client details...'}
    >
      {detailQuery.isLoading || !customer ? (
        <div className="flex items-center justify-center gap-2 py-12 text-xs text-ink-muted">
          <Loader2 size={18} className="animate-spin text-brand" />
          Loading client booking history...
        </div>
      ) : (
        <div className="space-y-4">
          {/* Identity & Spend Summary */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3">
              <div className="text-[10.5px] font-bold uppercase text-ink-muted">
                Lifetime Spend
              </div>
              <div className="mt-1 text-xl font-extrabold tabular-nums text-ink">
                ₹{lifetimeSpend.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="rounded-2xl border border-sky-500/30 bg-sky-500/10 p-3">
              <div className="text-[10.5px] font-bold uppercase text-ink-muted">
                Completed Visits
              </div>
              <div className="mt-1 text-xl font-extrabold tabular-nums text-ink">
                {completedCount}
              </div>
            </div>
          </div>

          {customer.phone ? (
            <a
              href={`tel:${customer.phone}`}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-brand hover:underline"
            >
              <Phone size={13} /> Call {customer.phone}
            </a>
          ) : null}

          {/* Interactive Strike Control */}
          <div className="space-y-3 rounded-2xl border border-hairline bg-canvas p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-brand-text">
                <ShieldAlert size={14} /> No-Show Strike Protection
              </span>
              <span className="text-xs font-bold tabular-nums text-ink">
                {strikes} / 3 Strikes
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {[0, 1, 2, 3].map((val) => {
                const active = strikes === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      setStrikes(val);
                      setBlocked(val >= 3);
                    }}
                    className={`rounded-xl border py-2 text-xs font-bold transition ${
                      active
                        ? val >= 3
                          ? 'border-red-500 bg-red-600 text-white'
                          : val > 0
                            ? 'border-amber-500 bg-amber-600 text-white'
                            : 'border-brand bg-brand text-white'
                        : 'border-hairline bg-surface text-ink-secondary hover:text-ink'
                    }`}
                  >
                    {val === 3 ? '3 (Block)' : `${val} Strike${val === 1 ? '' : 's'}`}
                  </button>
                );
              })}
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-hairline bg-surface px-3 py-2 text-xs font-semibold text-ink">
              <span>Block WhatsApp booking for this number</span>
              <input
                type="checkbox"
                checked={blocked}
                onChange={(e) => setBlocked(e.target.checked)}
                className="h-4 w-4 accent-red-600"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {(customer.isBookingBlocked || customer.yearlyNoShowCount > 0) ? (
                <Button
                  size="sm"
                  variant="secondary"
                  loading={mutations.unblockMutation.isPending}
                  onClick={handleUnblock}
                >
                  <Unlock size={13} /> Clear &amp; Unblock
                </Button>
              ) : (
                <span className="text-[11px] text-ink-muted">Clean booking record</span>
              )}

              <Button
                size="sm"
                disabled={!dirty}
                loading={mutations.strikesMutation.isPending}
                onClick={handleSaveStrikes}
              >
                Save Strike Status
              </Button>
            </div>
          </div>

          {/* Recent Booking History */}
          <div>
            <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-ink-muted">
              Recent Booking History
            </h3>
            {(!customer.appointments || customer.appointments.length === 0) ? (
              <p className="rounded-xl border border-dashed border-hairline bg-canvas p-4 text-center text-xs text-ink-muted">
                No appointment history recorded yet.
              </p>
            ) : (
              <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {customer.appointments.map((appt) => (
                  <div
                    key={appt.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-bold text-ink">
                        {Array.isArray(appt.services) && appt.services.length > 0
                          ? appt.services
                              .map((s) => s.serviceNameSnapshot || s.service?.name)
                              .filter(Boolean)
                              .join(', ')
                          : appt.service?.name ||
                            appt.serviceNameSnapshot ||
                            'Salon Service'}
                      </div>
                      <div className="text-[11px] text-ink-muted">
                        {new Date(appt.startAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                        })}{' '}
                        • {formatTime12h(appt.startAt)}
                        {appt.stylist?.name ? ` • ${appt.stylist.name}` : ''}
                      </div>
                      <FeedbackBadge feedback={appt.feedback} compact />
                    </div>
                    <div className="shrink-0 text-right">
                      <StatusBadge status={appt.status} />
                      <div className="mt-1 font-extrabold tabular-nums text-ink">
                        ₹{Number(appt.price || 0).toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
