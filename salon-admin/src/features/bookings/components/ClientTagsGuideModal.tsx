import type { LoyaltyTier } from '@/features/bookings/types';
import { Modal } from '@/components/ui/Modal';
import { LoyaltyTierBadge } from '@/features/bookings/components/LoyaltyTierBadge';

interface ClientTagsGuideModalProps {
  open: boolean;
  onClose: () => void;
}

const LOYALTY_ROWS: Array<{
  tier: LoyaltyTier;
  rule: string;
  meaning: string;
}> = [
  {
    tier: 'VIP',
    rule: '7+ completed visits',
    meaning:
      'Your top regular guests driving the highest repeat visits & spend. Cards get an emerald highlight.',
  },
  {
    tier: 'GOLD',
    rule: '4–6 completed visits',
    meaning:
      'Consistent regulars building strong loyalty and close to unlocking VIP status.',
  },
  {
    tier: 'RETURNING',
    rule: '2–3 completed visits',
    meaning: 'Repeat customers coming back after their first visit.',
  },
  {
    tier: 'NEW',
    rule: '0–1 completed visit',
    meaning: 'New or first-time guests to convert into long-term regulars.',
  },
];

export function ClientTagsGuideModal({
  open,
  onClose,
}: ClientTagsGuideModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Client Tags & Loyalty Guide"
      subtitle="All tiers and safety tags reflect activity at your salon only"
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-4 text-xs">
        <div>
          <h3 className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
            Loyalty Tier Tags
          </h3>
          <div className="space-y-2">
            {LOYALTY_ROWS.map((row) => (
              <div
                key={row.tier}
                className="flex items-start justify-between gap-3 rounded-xl border border-hairline bg-canvas/80 p-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <LoyaltyTierBadge tier={row.tier} verbose />
                    <span className="font-bold text-ink">{row.rule}</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-ink-secondary">
                    {row.meaning}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <h3 className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
            Follow-Up &amp; Strike Safety Tags
          </h3>
          <div className="space-y-2">
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/[0.07] p-2.5">
              <div className="flex items-center gap-2">
                <span className="inline-flex rounded-full border border-amber-500/45 bg-amber-500/15 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 dark:text-amber-300">
                  Due Back
                </span>
                <span className="font-bold text-ink">
                  Overdue vs. usual visit gap
                </span>
              </div>
              <p className="mt-1 text-[11px] text-ink-secondary">
                Clean client has gone past their normal return window — ideal time for a friendly WhatsApp reminder.
              </p>
            </div>

            <div className="rounded-xl border border-amber-500/35 bg-amber-500/[0.07] p-2.5">
              <div className="flex items-center gap-2">
                <span className="inline-flex rounded-full border border-amber-500/45 bg-amber-500/15 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 dark:text-amber-300">
                  Warning 1/3 • 2/3
                </span>
                <span className="font-bold text-ink">
                  Missed reply or late cancellation strikes
                </span>
              </div>
              <p className="mt-1 text-[11px] text-ink-secondary">
                Triggered after unresponsive WhatsApp confirmations or no-shows. At 3/3 the client auto-blocks.
              </p>
            </div>

            <div className="rounded-xl border border-red-500/40 bg-red-500/[0.07] p-2.5">
              <div className="flex items-center gap-2">
                <span className="inline-flex rounded-full border border-red-500/50 bg-red-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                  Blocked 3/3
                </span>
                <span className="font-bold text-ink">
                  WhatsApp self-booking paused
                </span>
              </div>
              <p className="mt-1 text-[11px] text-ink-secondary">
                Client cannot self-book at your salon until you review and tap <strong>Unblock</strong>.
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-hairline bg-canvas p-2.5">
          <div className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
            Last Visit Status Dot
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-semibold text-ink-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              On track
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              Due soon
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-red-500" />
              Overdue / Blocked
            </span>
          </div>
        </div>
      </div>
    </Modal>
  );
}
