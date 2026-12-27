import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Clock3, MessageCircle } from 'lucide-react';
import type { ChannelSplitItem, TimeOfDayBucket } from '@/features/analytics/types';
import { Card } from '@/components/ui/Card';

interface ChannelAndPeakInsightsProps {
  channels: ChannelSplitItem[];
  peakHours: TimeOfDayBucket[];
}

const CHANNEL_COLOR: Record<ChannelSplitItem['channel'], string> = {
  WhatsApp: '#10B981',
  'Walk-In': '#6366F1',
  'Quick Book': '#F59E0B',
};

const HOUR_COLORS = ['#0EA5E9', '#6366F1', '#F59E0B'];

export function ChannelAndPeakInsights({
  channels,
  peakHours,
}: ChannelAndPeakInsightsProps) {
  const totalChannelVisits = channels.reduce((sum, c) => sum + c.visits, 0);
  const activePieData =
    totalChannelVisits > 0
      ? channels.filter((c) => c.visits > 0)
      : [{ channel: 'WhatsApp' as const, visits: 1, revenue: 0, sharePct: 0 }];

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {/* Booking Channels Donut Chart */}
      <Card className="p-3.5 sm:p-5">
        <div className="mb-3 flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 sm:h-7 sm:w-7">
            <MessageCircle size={14} />
          </span>
          <h2 className="text-sm font-extrabold text-ink">Where Bookings Came From</h2>
        </div>

        <div className="flex items-center gap-3 sm:gap-4">
          <div className="relative h-28 w-28 shrink-0 sm:h-36 sm:w-36">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={activePieData}
                  dataKey="visits"
                  nameKey="channel"
                  innerRadius="62%"
                  outerRadius="92%"
                  paddingAngle={totalChannelVisits > 0 ? 3 : 0}
                  stroke="none"
                >
                  {activePieData.map((entry) => (
                    <Cell
                      key={entry.channel}
                      fill={
                        totalChannelVisits > 0
                          ? CHANNEL_COLOR[entry.channel]
                          : 'var(--border)'
                      }
                    />
                  ))}
                </Pie>
                {totalChannelVisits > 0 ? (
                  <Tooltip
                    formatter={(value, name) => [`${value ?? 0} visits`, String(name ?? '')]}
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border)',
                      borderRadius: '10px',
                      fontSize: '12px',
                    }}
                  />
                ) : null}
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-lg font-extrabold tabular-nums text-ink sm:text-xl">
                {totalChannelVisits}
              </span>
              <span className="text-[9.5px] font-bold uppercase text-ink-muted sm:text-[10px]">
                Visits
              </span>
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-1.5 sm:space-y-2">
            {channels.map((ch) => (
              <div
                key={ch.channel}
                className="flex items-center justify-between gap-2 rounded-xl border border-hairline bg-canvas px-2.5 py-1.5 text-[11.5px] sm:px-3 sm:py-2 sm:text-xs"
              >
                <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full sm:h-2.5 sm:w-2.5"
                    style={{ backgroundColor: CHANNEL_COLOR[ch.channel] }}
                  />
                  <span className="truncate font-bold text-ink">{ch.channel}</span>
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  <span className="font-extrabold text-ink">{ch.sharePct}%</span>{' '}
                  <span className="hidden text-ink-muted sm:inline">
                    (₹{ch.revenue.toLocaleString('en-IN')})
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </Card>

      {/* Peak Hours Recharts BarChart */}
      <Card className="p-3.5 sm:p-5">
        <div className="mb-2.5 flex items-center justify-between sm:mb-3">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 sm:h-7 sm:w-7">
              <Clock3 size={14} />
            </span>
            <h2 className="text-sm font-extrabold text-ink">Busiest Salon Hours</h2>
          </div>
          <span className="text-[11px] text-ink-muted">Morning • Noon • Eve</span>
        </div>

        <div className="h-36 w-full sm:h-44">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={peakHours}
              margin={{ top: 8, right: 8, left: -22, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="4 4"
                vertical={false}
                stroke="var(--border)"
              />
              <XAxis
                dataKey="shortLabel"
                tick={{ fill: 'var(--text-muted)', fontSize: 11, fontWeight: 700 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                formatter={(value) => [`${value ?? 0} visits`, 'Traffic']}
                contentStyle={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border)',
                  borderRadius: '10px',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="visits" radius={[8, 8, 0, 0]} maxBarSize={52}>
                {peakHours.map((slot, idx) => (
                  <Cell
                    key={slot.shortLabel}
                    fill={HOUR_COLORS[idx % HOUR_COLORS.length]}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
