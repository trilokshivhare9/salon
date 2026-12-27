import { z } from 'zod';

const analyticsRangeSchema = z.enum(['7d', '30d', '6m', '12m', 'all']);

const revenuePointSchema = z.object({
  key: z.string(),
  label: z.string(),
  fullLabel: z.string(),
  revenue: z.number(),
  visits: z.number(),
});

const stylistRevenueSchema = z.object({
  id: z.string(),
  name: z.string(),
  revenue: z.number(),
  visits: z.number(),
  avgTicket: z.number(),
  sharePct: z.number(),
});

const serviceRevenueSchema = z.object({
  name: z.string(),
  revenue: z.number(),
  bookings: z.number(),
  sharePct: z.number(),
});

const channelSplitSchema = z.object({
  channel: z.enum(['WhatsApp', 'Walk-In', 'Quick Book']),
  visits: z.number(),
  revenue: z.number(),
  sharePct: z.number(),
});

const timeOfDayBucketSchema = z.object({
  label: z.enum([
    'Morning (Open–12 PM)',
    'Afternoon (12–4 PM)',
    'Evening (4 PM–Close)',
  ]),
  shortLabel: z.enum(['Morning', 'Afternoon', 'Evening']),
  visits: z.number(),
  revenue: z.number(),
  sharePct: z.number(),
});

const loyaltyTrendPointSchema = z.object({
  key: z.string(),
  label: z.string(),
  fullLabel: z.string(),
  repeatVisits: z.number(),
  newVisits: z.number(),
  repeatRevenue: z.number(),
  newRevenue: z.number(),
});

const frequencyBucketSchema = z.object({
  bucket: z.enum(['1 Visit', '2–3 Visits', '4–6 Visits', '7+ Visits']),
  tierLabel: z.enum(['First-Time', 'Returning', 'Gold Regular', 'VIP Loyalist']),
  clients: z.number(),
  sharePct: z.number(),
  color: z.string(),
});

const loyalClientSchema = z.object({
  id: z.string(),
  name: z.string(),
  visits: z.number(),
  spend: z.number(),
  avgGapDays: z.number().nullable(),
});

export const analyticsOverviewResponseSchema = z.object({
  snapshot: z.object({
    range: analyticsRangeSchema,
    allTimeRevenue: z.number(),
    allTimeCompletedVisits: z.number(),
    activePipelineRevenue: z.number().optional(),
    activePipelineCount: z.number().optional(),
    periodRevenue: z.number(),
    periodCompletedVisits: z.number(),
    periodCancelledCount: z.number(),
    cancellationRatePct: z.number(),
    avgBillValue: z.number(),
    momGrowthPct: z.number().nullable(),
    currentMonthRevenue: z.number(),
    previousMonthRevenue: z.number(),
    repeatCustomerPct: z.number(),
    repeatCustomerCount: z.number(),
    uniqueCustomerCount: z.number(),
    chartTitle: z.string(),
    chartSeries: z.array(revenuePointSchema),
    topStylists: z.array(stylistRevenueSchema),
    topServices: z.array(serviceRevenueSchema),
    channels: z.array(channelSplitSchema),
    peakHours: z.array(timeOfDayBucketSchema),
  }),
  loyalty: z.object({
    trendSeries: z.array(loyaltyTrendPointSchema),
    frequencyBuckets: z.array(frequencyBucketSchema),
    topLoyalClients: z.array(loyalClientSchema),
    repeatVisitSharePct: z.number(),
    repeatRevenueSharePct: z.number(),
    avgReturnCycleDays: z.number().nullable(),
    totalTrackedClients: z.number(),
    isSampleData: z.boolean(),
  }),
  timezone: z.string().optional(),
  generatedAt: z.string().optional(),
});
