import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight, Award, Repeat, Sparkles } from 'lucide-react';
import type {
  LoyaltyAnalyticsSummary,
  LoyaltyTrendPoint,
} from '@/features/analytics/types';
import { Card } from '@/components/ui/Card';

interface CustomerLoyaltySectionProps {
  salonSlug: string;
  loyalty: LoyaltyAnalyticsSummary;
}

function LoyaltyTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload?: LoyaltyTrendPoint }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;
  const total = pt.repeatVisits + pt.newVisits;
  const repeatPct = total > 0 ? Math.round((pt.repeatVisits / total) * 100) : 0;

  return (
    <div className="rounded-xl border border-hairline bg-surface/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
      <div className="font-bold text-ink">{pt.fullLabel}</div>
      <div className="mt-1.5 space-y-1">
        <div className="flex items-center justify-between gap-4 font-bold text-emerald-600 dark:text-emerald-400">
          <span>Repeat Visits</span>
          <span className="tabular-nums">
            {pt.repeatVisits} (₹{pt.repeatRevenue.toLocaleString('en-IN')})
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 font-bold text-sky-600 dark:text-sky-400">
          <span>New Clients</span>
          <span className="tabular-nums">
            {pt.newVisits} (₹{pt.newRevenue.toLocaleString('en-IN')})
          </span>
        </div>
        <div className="border-t border-hairline/70 pt-1 text-[11px] font-semibold text-ink-muted">
          Repeat Share: <strong className="text-ink">{repeatPct}%</strong>
        </div>
      </div>
    </div>
  );
}

export function CustomerLoyaltySection({
  salonSlug,
  loyalty,
}: CustomerLoyaltySectionProps) {
  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-12">
      {/* Left 7 Cols: Repeat vs New Visits Trend Graph */}
      <Card className="min-w-0 p-3.5 sm:p-6 lg:col-span-7">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2 sm:mb-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 sm:h-7 sm:w-7">
                <Repeat size={14} />
              </span>
              <h2 className="text-sm font-extrabold text-ink sm:text-base">
                Repeat vs. New Client Frequency
              </h2>
              {loyalty.isSampleData ? (
                <span className="rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                  Demo 6M Mix
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-[11px] text-ink-muted sm:text-xs">
              <strong className="text-emerald-600 dark:text-emerald-400">
                {loyalty.repeatVisitSharePct}% repeat visits
              </strong>{' '}
              contributing{' '}
              <strong className="text-ink">
                {loyalty.repeatRevenueSharePct}% of revenue
              </strong>
              {loyalty.avgReturnCycleDays
                ? ` • Avg return: every ~${loyalty.avgReturnCycleDays}d`
                : ''}
            </p>
          </div>

          <div className="flex items-center gap-3 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1.5 text-ink-secondary">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
              Repeat
            </span>
            <span className="inline-flex items-center gap-1.5 text-ink-secondary">
              <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" />
              New
            </span>
          </div>
        </div>

        <div className="h-52 w-full sm:h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={loyalty.trendSeries}
              margin={{ top: 6, right: 6, left: -22, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="rgba(148, 163, 184, 0.22)"
              />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tick={{ fill: '#64748b', fontSize: 10.5, fontWeight: 600 }}
                interval={0}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
                tick={{ fill: '#64748b', fontSize: 10.5, fontWeight: 600 }}
              />
              <Tooltip
                content={<LoyaltyTooltip />}
                cursor={{ fill: 'rgba(16, 185, 129, 0.08)' }}
              />
              <Bar
                dataKey="repeatVisits"
                stackId="loyalty"
                fill="#10b981"
                radius={[0, 0, 0, 0]}
                maxBarSize={36}
              />
              <Bar
                dataKey="newVisits"
                stackId="loyalty"
                fill="#0ea5e9"
                radius={[6, 6, 0, 0]}
                maxBarSize={36}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Right 5 Cols: Loyalty Frequency Buckets & Top Repeat Clients */}
      <Card className="min-w-0 p-3.5 sm:p-6 lg:col-span-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 sm:h-7 sm:w-7">
              <Award size={14} />
            </span>
            <div>
              <h2 className="text-sm font-extrabold text-ink sm:text-base">
                Client Loyalty Breakdown
              </h2>
              <p className="text-[11px] text-ink-muted">
                {loyalty.totalTrackedClients} salon clients grouped by visit depth
              </p>
            </div>
          </div>

          <Link
            to={`/admin/${salonSlug}/clients`}
            className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-bold text-brand-text hover:underline"
          >
            All Clients <ArrowUpRight size={12} />
          </Link>
        </div>

        <div className="space-y-2.5">
          {loyalty.frequencyBuckets.map((item) => (
            <div key={item.bucket} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-ink">
                  {item.tierLabel}{' '}
                  <span className="font-medium text-ink-muted">({item.bucket})</span>
                </span>
                <span className="font-extrabold tabular-nums text-ink-secondary">
                  {item.clients} ({item.sharePct}%)
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-canvas">
                <div
                  className={`h-full rounded-full transition-all ${item.color}`}
                  style={{ width: `${Math.max(item.clients > 0 ? 6 : 0, item.sharePct)}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        {loyalty.topLoyalClients.length > 0 ? (
          <div className="mt-4 border-t border-hairline pt-3">
            <div className="mb-2 flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
              <Sparkles size={11} className="text-emerald-500" />
              Top Repeat Regulars
            </div>
            <div className="space-y-1.5">
              {loyalty.topLoyalClients.slice(0, 4).map((client) => (
                <Link
                  key={client.id}
                  to={`/admin/${salonSlug}/clients/${client.id}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-hairline bg-canvas/70 px-2.5 py-1.5 text-xs transition hover:border-mintborder hover:bg-tint/40"
                >
                  <div className="min-w-0">
                    <span className="block truncate font-bold text-ink">
                      {client.name}
                    </span>
                    <span className="text-[10.5px] text-ink-muted">
                      {client.avgGapDays ? `Every ~${client.avgGapDays}d` : 'Regular'}
                    </span>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="block font-extrabold tabular-nums text-brand-text">
                      {client.visits} visits
                    </span>
                    <span className="text-[10.5px] tabular-nums text-ink-muted">
                      ₹{client.spend.toLocaleString('en-IN')}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
