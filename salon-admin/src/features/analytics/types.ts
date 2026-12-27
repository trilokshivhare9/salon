export type AnalyticsRange = '7d' | '30d' | '6m' | '12m' | 'all';

export interface RawAnalyticsAppointment {
  id: string;
  status: string;
  source?: string;
  bookingType?: string;
  startAt?: string;
  appointmentDate?: string;
  price?: number | string | null;
  totalPrice?: number | string | null;
  serviceId?: string | null;
  serviceNameSnapshot?: string | null;
  salonUserId?: string | null;
  user?: { id?: string; name?: string | null } | null;
  customer?: { id?: string; name?: string | null } | null;
  stylist?: { id?: string; name?: string | null } | null;
  service?: { id?: string; name?: string | null; price?: number | string | null } | null;
  services?: Array<{
    serviceId?: string | null;
    serviceNameSnapshot?: string | null;
    name?: string | null;
    price?: number | string | null;
    service?: { id?: string; name?: string | null; price?: number | string | null } | null;
  }>;
}

export interface RevenueChartPoint {
  key: string;
  label: string;
  fullLabel: string;
  revenue: number;
  visits: number;
}

export interface StylistRevenueItem {
  id: string;
  name: string;
  revenue: number;
  visits: number;
  avgTicket: number;
  sharePct: number;
}

export interface ServiceRevenueItem {
  name: string;
  revenue: number;
  bookings: number;
  sharePct: number;
}

export interface ChannelSplitItem {
  channel: 'WhatsApp' | 'Walk-In' | 'Quick Book';
  visits: number;
  revenue: number;
  sharePct: number;
}

export interface TimeOfDayBucket {
  label: 'Morning (Open–12 PM)' | 'Afternoon (12–4 PM)' | 'Evening (4 PM–Close)';
  shortLabel: 'Morning' | 'Afternoon' | 'Evening';
  visits: number;
  revenue: number;
  sharePct: number;
}

export interface LoyaltyTrendPoint {
  key: string;
  label: string;
  fullLabel: string;
  repeatVisits: number;
  newVisits: number;
  repeatRevenue: number;
  newRevenue: number;
}

export interface FrequencyBucketItem {
  bucket: '1 Visit' | '2–3 Visits' | '4–6 Visits' | '7+ Visits';
  tierLabel: 'First-Time' | 'Returning' | 'Gold Regular' | 'VIP Loyalist';
  clients: number;
  sharePct: number;
  color: string;
}

export interface LoyalClientLeaderboardItem {
  id: string;
  name: string;
  visits: number;
  spend: number;
  avgGapDays: number | null;
}

export interface LoyaltyAnalyticsSummary {
  trendSeries: LoyaltyTrendPoint[];
  frequencyBuckets: FrequencyBucketItem[];
  topLoyalClients: LoyalClientLeaderboardItem[];
  repeatVisitSharePct: number;
  repeatRevenueSharePct: number;
  avgReturnCycleDays: number | null;
  totalTrackedClients: number;
  isSampleData: boolean;
}

export interface SalonAnalyticsSnapshot {
  range: AnalyticsRange;
  allTimeRevenue: number;
  allTimeCompletedVisits: number;
  activePipelineRevenue?: number;
  activePipelineCount?: number;
  periodRevenue: number;
  periodCompletedVisits: number;
  periodCancelledCount: number;
  cancellationRatePct: number;
  avgBillValue: number;
  momGrowthPct: number | null;
  currentMonthRevenue: number;
  previousMonthRevenue: number;
  repeatCustomerPct: number;
  repeatCustomerCount: number;
  uniqueCustomerCount: number;
  chartTitle: string;
  chartSeries: RevenueChartPoint[];
  topStylists: StylistRevenueItem[];
  topServices: ServiceRevenueItem[];
  channels: ChannelSplitItem[];
  peakHours: TimeOfDayBucket[];
}

export interface AnalyticsOverviewResponse {
  snapshot: SalonAnalyticsSnapshot;
  loyalty: LoyaltyAnalyticsSummary;
  timezone?: string;
  generatedAt?: string;
}
