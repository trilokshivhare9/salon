import { Scissors } from 'lucide-react';
import type { ServiceRevenueItem } from '@/features/analytics/types';
import { Card } from '@/components/ui/Card';

const BAR_COLORS = [
  'bg-sky-500',
  'bg-emerald-500',
  'bg-violet-500',
  'bg-amber-500',
  'bg-rose-500',
];

export function TopServicesCard({ services }: { services: ServiceRevenueItem[] }) {
  return (
    <Card className="p-3.5 sm:p-5">
      <div className="mb-3 flex items-center justify-between sm:mb-3.5">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400 sm:h-7 sm:w-7">
            <Scissors size={14} />
          </span>
          <h2 className="text-sm font-extrabold text-ink">Top Earning Services</h2>
        </div>
        <span className="text-[11px] text-ink-muted">Revenue share</span>
      </div>

      {services.length === 0 ? (
        <p className="rounded-xl border border-dashed border-hairline bg-canvas py-6 text-center text-xs text-ink-muted">
          Complete a few salon visits to see which services bring the most earnings.
        </p>
      ) : (
        <div className="space-y-3.5">
          {services.map((svc, idx) => (
            <div key={svc.name} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-bold text-ink">
                  {idx + 1}. {svc.name}
                </span>
                <span className="shrink-0 font-extrabold text-ink">
                  ₹{svc.revenue.toLocaleString('en-IN')}{' '}
                  <span className="font-normal text-ink-muted">({svc.bookings})</span>
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-canvas">
                <div
                  className={`h-full rounded-full ${BAR_COLORS[idx % BAR_COLORS.length]}`}
                  style={{ width: `${Math.max(4, svc.sharePct)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
