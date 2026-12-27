import { Award } from 'lucide-react';
import type { StylistRevenueItem } from '@/features/analytics/types';
import { Card } from '@/components/ui/Card';

const STYLIST_COLORS = [
  {
    avatar: 'bg-indigo-500/15 text-indigo-700 border-indigo-500/30 dark:text-indigo-300',
    bar: 'bg-indigo-500',
  },
  {
    avatar: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:text-emerald-300',
    bar: 'bg-emerald-500',
  },
  {
    avatar: 'bg-violet-500/15 text-violet-700 border-violet-500/30 dark:text-violet-300',
    bar: 'bg-violet-500',
  },
  {
    avatar: 'bg-amber-500/15 text-amber-700 border-amber-500/30 dark:text-amber-300',
    bar: 'bg-amber-500',
  },
];

export function StylistEarningsCard({ stylists }: { stylists: StylistRevenueItem[] }) {
  return (
    <Card className="p-3.5 sm:p-5">
      <div className="mb-3 flex items-center justify-between sm:mb-3.5">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 sm:h-7 sm:w-7">
            <Award size={14} />
          </span>
          <h2 className="text-sm font-extrabold text-ink">Stylist Earnings</h2>
        </div>
        <span className="text-[11px] text-ink-muted">Revenue &amp; avg bill</span>
      </div>

      {stylists.length === 0 ? (
        <p className="rounded-xl border border-dashed border-hairline bg-canvas py-6 text-center text-xs text-ink-muted">
          No completed visits recorded in this period yet.
        </p>
      ) : (
        <div className="space-y-3">
          {stylists.map((st, idx) => {
            const tone = STYLIST_COLORS[idx % STYLIST_COLORS.length];
            return (
              <div
                key={st.id}
                className="rounded-xl border border-hairline bg-canvas p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-extrabold ${tone.avatar}`}
                    >
                      {st.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-ink">{st.name}</div>
                      <div className="text-[11px] text-ink-muted">
                        {st.visits} visit{st.visits === 1 ? '' : 's'} • Avg bill ₹{st.avgTicket}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-sm font-extrabold text-ink">
                      ₹{st.revenue.toLocaleString('en-IN')}
                    </div>
                    <div className="text-[10.5px] font-semibold text-ink-secondary">
                      {st.sharePct}% share
                    </div>
                  </div>
                </div>

                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface">
                  <div
                    className={`h-full rounded-full ${tone.bar}`}
                    style={{ width: `${Math.max(4, st.sharePct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
