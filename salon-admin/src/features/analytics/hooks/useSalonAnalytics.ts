import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { analyticsApi } from '@/features/analytics/api';
import type {
  AnalyticsRange,
  LoyaltyAnalyticsSummary,
  SalonAnalyticsSnapshot,
} from '@/features/analytics/types';

const EMPTY_SNAPSHOT = (range: AnalyticsRange): SalonAnalyticsSnapshot => ({
  range,
  allTimeRevenue: 0,
  allTimeCompletedVisits: 0,
  activePipelineRevenue: 0,
  activePipelineCount: 0,
  periodRevenue: 0,
  periodCompletedVisits: 0,
  periodCancelledCount: 0,
  cancellationRatePct: 0,
  avgBillValue: 0,
  momGrowthPct: null,
  currentMonthRevenue: 0,
  previousMonthRevenue: 0,
  repeatCustomerPct: 0,
  repeatCustomerCount: 0,
  uniqueCustomerCount: 0,
  chartTitle: 'Month-Wise Earnings',
  chartSeries: [],
  topStylists: [],
  topServices: [],
  channels: [
    { channel: 'WhatsApp', visits: 0, revenue: 0, sharePct: 0 },
    { channel: 'Walk-In', visits: 0, revenue: 0, sharePct: 0 },
    { channel: 'Quick Book', visits: 0, revenue: 0, sharePct: 0 },
  ],
  peakHours: [
    { label: 'Morning (Open–12 PM)', shortLabel: 'Morning', visits: 0, revenue: 0, sharePct: 0 },
    { label: 'Afternoon (12–4 PM)', shortLabel: 'Afternoon', visits: 0, revenue: 0, sharePct: 0 },
    { label: 'Evening (4 PM–Close)', shortLabel: 'Evening', visits: 0, revenue: 0, sharePct: 0 },
  ],
});

const EMPTY_LOYALTY: LoyaltyAnalyticsSummary = {
  trendSeries: [],
  frequencyBuckets: [
    { bucket: '7+ Visits', tierLabel: 'VIP Loyalist', clients: 0, sharePct: 0, color: 'bg-emerald-500' },
    { bucket: '4–6 Visits', tierLabel: 'Gold Regular', clients: 0, sharePct: 0, color: 'bg-amber-500' },
    { bucket: '2–3 Visits', tierLabel: 'Returning', clients: 0, sharePct: 0, color: 'bg-sky-500' },
    { bucket: '1 Visit', tierLabel: 'First-Time', clients: 0, sharePct: 0, color: 'bg-slate-400' },
  ],
  topLoyalClients: [],
  repeatVisitSharePct: 0,
  repeatRevenueSharePct: 0,
  avgReturnCycleDays: null,
  totalTrackedClients: 0,
  isSampleData: false,
};

export function useSalonAnalytics(range: AnalyticsRange) {
  const overviewQuery = useQuery({
    queryKey: ['analytics', 'overview', range],
    queryFn: () => analyticsApi.getOverview(range),
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

  return {
    ...overviewQuery,
    snapshot: overviewQuery.data?.snapshot ?? EMPTY_SNAPSHOT(range),
    loyalty: overviewQuery.data?.loyalty ?? EMPTY_LOYALTY,
  };
}
