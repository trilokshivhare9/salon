import { useState } from 'react';
import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import { useAuth } from '@/features/auth/hooks';
import type { AnalyticsRange } from '@/features/analytics/types';
import { useSalonAnalytics } from '@/features/analytics/hooks/useSalonAnalytics';
import { Button } from '@/components/ui/Button';
import { AnalyticsKpiGrid } from '@/features/analytics/components/AnalyticsKpiGrid';
import { AnalyticsRangeSelector } from '@/features/analytics/components/AnalyticsRangeSelector';
import { ChannelAndPeakInsights } from '@/features/analytics/components/ChannelAndPeakInsights';
import { CustomerLoyaltySection } from '@/features/analytics/components/CustomerLoyaltySection';
import { RevenueBarChart } from '@/features/analytics/components/RevenueBarChart';
import { StylistEarningsCard } from '@/features/analytics/components/StylistEarningsCard';
import { TopServicesCard } from '@/features/analytics/components/TopServicesCard';

export function AnalyticsPage() {
  const { user } = useAuth();
  const [range, setRange] = useState<AnalyticsRange>('6m');
  const { snapshot, loyalty, isLoading, isError, error, isFetching, refetch } =
    useSalonAnalytics(range);
  const salonSlug = user?.salon?.slug || '';

  return (
    <div className="space-y-3.5 sm:space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-extrabold tracking-tight text-ink sm:text-2xl">
            Earnings &amp; Insights
          </h1>
          <p className="mt-0.5 truncate text-[11.5px] text-ink-secondary sm:text-sm">
            Revenue trends, top services &amp; stylist performance
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          loading={isFetching}
          onClick={() => refetch()}
          className="shrink-0"
        >
          <RefreshCw size={14} />
          <span className="hidden sm:inline">Refresh</span>
        </Button>
      </div>

      <AnalyticsRangeSelector value={range} onChange={setRange} />

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-hairline bg-surface py-16 text-xs font-semibold text-ink-muted">
          <Loader2 size={18} className="animate-spin text-brand" />
          Calculating salon earnings &amp; insights...
        </div>
      ) : isError ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-rose-500/35 bg-rose-500/8 px-4 py-12 text-center">
          <AlertTriangle size={20} className="text-rose-600" />
          <div>
            <p className="text-sm font-bold text-ink">
              Unable to load salon earnings right now
            </p>
            <p className="mt-0.5 text-xs text-ink-secondary">
              {error instanceof Error ? error.message : 'Please try refreshing.'}
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : (
        <>
          <AnalyticsKpiGrid snapshot={snapshot} />

          <RevenueBarChart
            title={snapshot.chartTitle}
            series={snapshot.chartSeries}
          />

          <div className="grid gap-4 lg:grid-cols-2">
            <StylistEarningsCard stylists={snapshot.topStylists} />
            <TopServicesCard services={snapshot.topServices} />
          </div>

          <ChannelAndPeakInsights
            channels={snapshot.channels}
            peakHours={snapshot.peakHours}
          />

          <CustomerLoyaltySection salonSlug={salonSlug} loyalty={loyalty} />
        </>
      )}
    </div>
  );
}
