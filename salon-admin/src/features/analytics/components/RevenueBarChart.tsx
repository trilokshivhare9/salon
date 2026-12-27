import { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, TrendingUp } from 'lucide-react';
import type { RevenueChartPoint } from '@/features/analytics/types';
import { Card } from '@/components/ui/Card';

interface RevenueBarChartProps {
  title: string;
  series: RevenueChartPoint[];
}

function RevenueTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload?: RevenueChartPoint }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload as RevenueChartPoint | undefined;
  if (!point) return null;

  return (
    <div className="rounded-xl border border-hairline bg-surface/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
      <div className="font-bold text-ink">{point.fullLabel}</div>
      <div className="mt-1 flex items-center gap-2 font-extrabold text-brand-text">
        <span>₹{point.revenue.toLocaleString('en-IN')}</span>
        <span className="font-medium text-ink-muted">
          • {point.visits} visit{point.visits === 1 ? '' : 's'}
        </span>
      </div>
    </div>
  );
}

export function RevenueBarChart({ title, series }: RevenueBarChartProps) {
  const [chartMode, setChartMode] = useState<'area' | 'bar'>('area');

  const latestNonZero = [...series].reverse().find((p) => p.revenue > 0);
  const peakPoint = series.reduce<RevenueChartPoint | null>(
    (best, cur) => (!best || cur.revenue > best.revenue ? cur : best),
    null,
  );

  const formatRupeeAxis = (val: number) => {
    if (val >= 1000) return `₹${(val / 1000).toFixed(val >= 10000 ? 0 : 1)}k`;
    return `₹${val}`;
  };

  return (
    <Card className="p-3.5 sm:p-6">
      <div className="mb-3 flex flex-col gap-2 sm:mb-4 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 sm:h-7 sm:w-7">
                <TrendingUp size={14} />
              </span>
              <h2 className="truncate text-sm font-extrabold text-ink sm:text-base">
                {title}
              </h2>
            </div>
            {peakPoint && peakPoint.revenue > 0 ? (
              <p className="mt-1 text-[11px] text-ink-muted sm:text-xs">
                Peak:{' '}
                <strong className="text-ink">
                  {peakPoint.fullLabel} (₹{peakPoint.revenue.toLocaleString('en-IN')})
                </strong>
                {latestNonZero && latestNonZero.key !== peakPoint.key
                  ? ` • Latest: ${latestNonZero.fullLabel} (₹${latestNonZero.revenue.toLocaleString('en-IN')})`
                  : ''}
              </p>
            ) : null}
          </div>

          {/* Mobile inline toggle */}
          <div className="inline-flex shrink-0 rounded-xl border border-hairline bg-canvas p-0.5 text-[11px] font-bold sm:hidden">
            <button
              type="button"
              onClick={() => setChartMode('area')}
              className={`rounded-lg px-2 py-1 transition ${
                chartMode === 'area' ? 'bg-brand text-white shadow-sm' : 'text-ink-secondary'
              }`}
            >
              Curve
            </button>
            <button
              type="button"
              onClick={() => setChartMode('bar')}
              className={`rounded-lg px-2 py-1 transition ${
                chartMode === 'bar'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-ink-secondary'
              }`}
            >
              Bars
            </button>
          </div>
        </div>

        {/* Tablet/Desktop toggle */}
        <div className="hidden shrink-0 rounded-xl border border-hairline bg-canvas p-1 text-xs font-bold sm:inline-flex">
          <button
            type="button"
            onClick={() => setChartMode('area')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
              chartMode === 'area'
                ? 'bg-brand text-white shadow-sm'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            <TrendingUp size={13} /> Curve
          </button>
          <button
            type="button"
            onClick={() => setChartMode('bar')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
              chartMode === 'bar'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            <BarChart3 size={13} /> Bars
          </button>
        </div>
      </div>

      <div className="h-[205px] w-full sm:h-[265px]">
        <ResponsiveContainer width="100%" height="100%">
          {chartMode === 'area' ? (
            <AreaChart data={series} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="salonRevenueAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10B981" stopOpacity={0.38} />
                  <stop offset="65%" stopColor="#6366F1" stopOpacity={0.12} />
                  <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="4 4"
                vertical={false}
                stroke="var(--border)"
                opacity={0.85}
              />
              <XAxis
                dataKey="label"
                interval="preserveStartEnd"
                minTickGap={16}
                tick={{ fill: 'var(--text-muted)', fontSize: 10.5, fontWeight: 600 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                tickFormatter={formatRupeeAxis}
                tick={{ fill: 'var(--text-muted)', fontSize: 11, fontWeight: 600 }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip content={<RevenueTooltip />} />
              <Area
                type="monotone"
                dataKey="revenue"
                stroke="#10B981"
                strokeWidth={2.75}
                fillOpacity={1}
                fill="url(#salonRevenueAreaGrad)"
                activeDot={{ r: 5, stroke: '#4F46E5', strokeWidth: 2, fill: '#FFFFFF' }}
              />
            </AreaChart>
          ) : (
            <BarChart data={series} margin={{ top: 12, right: 12, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="salonRevenueBarGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#4F46E5" stopOpacity={0.95} />
                  <stop offset="100%" stopColor="#10B981" stopOpacity={0.85} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="4 4"
                vertical={false}
                stroke="var(--border)"
                opacity={0.85}
              />
              <XAxis
                dataKey="label"
                interval="preserveStartEnd"
                minTickGap={16}
                tick={{ fill: 'var(--text-muted)', fontSize: 10.5, fontWeight: 600 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                tickFormatter={formatRupeeAxis}
                tick={{ fill: 'var(--text-muted)', fontSize: 11, fontWeight: 600 }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip content={<RevenueTooltip />} />
              <Bar
                dataKey="revenue"
                fill="url(#salonRevenueBarGrad)"
                radius={[8, 8, 0, 0]}
                maxBarSize={42}
              />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
