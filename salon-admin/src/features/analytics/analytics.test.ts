import { describe, expect, it } from 'vitest';
import { analyticsOverviewResponseSchema } from '@/features/analytics/schemas';
import {
  computeCustomerLoyaltyInsights,
  computeSalonAnalytics,
} from '@/features/analytics/utils/compute-salon-analytics';
import type { RawAnalyticsAppointment } from '@/features/analytics/types';

describe('computeSalonAnalytics frontend aggregator', () => {
  const now = new Date(2026, 11, 25, 18, 0, 0); // Dec 25, 2026
  const sampleAppointments: RawAnalyticsAppointment[] = [
    {
      id: '1',
      status: 'COMPLETED',
      source: 'WHATSAPP',
      startAt: '2026-12-10T10:30:00',
      totalPrice: 450,
      salonUserId: 'c1',
      stylist: { id: 's1', name: 'Kishan' },
      services: [
        { name: 'Haircut', price: 300 },
        { name: 'Beard Trim', price: 150 },
      ],
    },
    {
      id: '2',
      status: 'COMPLETED',
      source: 'WALK_IN',
      startAt: '2026-12-15T18:00:00',
      totalPrice: 300,
      salonUserId: 'c1', // Repeat client!
      stylist: { id: 's1', name: 'Kishan' },
      services: [{ name: 'Haircut', price: 300 }],
    },
    {
      id: '3',
      status: 'COMPLETED',
      source: 'QUICK_BOOK',
      startAt: '2026-11-20T14:00:00',
      totalPrice: 500,
      salonUserId: 'c2',
      stylist: { id: 's2', name: 'Vishnu' },
      services: [{ name: 'Hair Spa', price: 500 }],
    },
    {
      id: '4',
      status: 'CANCELLED',
      source: 'WHATSAPP',
      startAt: '2026-12-20T11:00:00',
      totalPrice: 200,
      salonUserId: 'c3',
    },
  ];

  it('calculates all-time revenue, MoM growth, retention & channels across 6m range', () => {
    const res = computeSalonAnalytics(sampleAppointments, '6m', now);

    expect(res.allTimeRevenue).toBe(1250);
    expect(res.allTimeCompletedVisits).toBe(3);
    expect(res.currentMonthRevenue).toBe(750);
    expect(res.previousMonthRevenue).toBe(500);
    expect(res.momGrowthPct).toBe(50); // 750 vs 500 -> +50%
    expect(res.avgBillValue).toBe(417); // Math.round(1250/3)
    expect(res.cancellationRatePct).toBe(25); // 1 cancelled out of 4
    expect(res.repeatCustomerPct).toBe(50); // c1 repeated (1 out of 2 unique)

    expect(res.chartSeries).toHaveLength(6);
    expect(res.chartSeries[5].revenue).toBe(750);
    expect(res.chartSeries[4].revenue).toBe(500);

    expect(res.topStylists[0].name).toBe('Kishan');
    expect(res.topStylists[0].revenue).toBe(750);
    expect(res.topServices[0].name).toBe('Haircut');
    expect(res.topServices[0].revenue).toBe(600);
  });

  it('builds month-wise series across earliest to current month on all-time view', () => {
    const multiYear: RawAnalyticsAppointment[] = [
      ...sampleAppointments,
      {
        id: '5',
        status: 'COMPLETED',
        source: 'WHATSAPP',
        startAt: '2026-02-05T11:00:00',
        totalPrice: 800,
      },
    ];
    const res = computeSalonAnalytics(multiYear, 'all', now);
    expect(res.allTimeRevenue).toBe(2050);
    expect(res.chartSeries.length).toBe(11); // Feb -> Dec 2026
    expect(res.chartSeries[0].revenue).toBe(800);
  });

  it('computes repeat vs new visits, frequency buckets, and repeat cycle accurately', () => {
    const loyalty = computeCustomerLoyaltyInsights(sampleAppointments, '6m', false, now);
    expect(loyalty.totalTrackedClients).toBe(2);
    expect(loyalty.repeatVisitSharePct).toBe(33); // 1 repeat visit out of 3 completed
    expect(loyalty.repeatRevenueSharePct).toBe(24); // 300 / 1250 = 24%
    expect(loyalty.avgReturnCycleDays).toBe(7); // clamped min 7d for 5d gap
    expect(loyalty.topLoyalClients[0]?.id).toBe('c1');
    expect(loyalty.topLoyalClients[0]?.visits).toBe(2);
    expect(loyalty.frequencyBuckets.find((b) => b.bucket === '2–3 Visits')?.clients).toBe(1);
    expect(loyalty.frequencyBuckets.find((b) => b.bucket === '1 Visit')?.clients).toBe(1);
  });

  it('validates backend AnalyticsOverviewResponse payload cleanly with Zod', () => {
    const parsed = analyticsOverviewResponseSchema.safeParse({
      snapshot: {
        range: '6m',
        allTimeRevenue: 1200,
        allTimeCompletedVisits: 3,
        activePipelineRevenue: 400,
        activePipelineCount: 1,
        periodRevenue: 1200,
        periodCompletedVisits: 3,
        periodCancelledCount: 0,
        cancellationRatePct: 0,
        avgBillValue: 400,
        momGrowthPct: 25,
        currentMonthRevenue: 1200,
        previousMonthRevenue: 960,
        repeatCustomerPct: 50,
        repeatCustomerCount: 1,
        uniqueCustomerCount: 2,
        chartTitle: 'Month-Wise Earnings (Last 6 Months)',
        chartSeries: [
          { key: '2026-12', label: 'Dec', fullLabel: 'Dec 2026', revenue: 1200, visits: 3 },
        ],
        topStylists: [
          { id: 'st-1', name: 'Trilok', revenue: 1200, visits: 3, avgTicket: 400, sharePct: 100 },
        ],
        topServices: [
          { name: 'Hair Cut', revenue: 1200, bookings: 3, sharePct: 100 },
        ],
        channels: [
          { channel: 'WhatsApp', visits: 2, revenue: 800, sharePct: 67 },
          { channel: 'Walk-In', visits: 1, revenue: 400, sharePct: 33 },
          { channel: 'Quick Book', visits: 0, revenue: 0, sharePct: 0 },
        ],
        peakHours: [
          { label: 'Morning (Open–12 PM)', shortLabel: 'Morning', visits: 1, revenue: 400, sharePct: 33 },
          { label: 'Afternoon (12–4 PM)', shortLabel: 'Afternoon', visits: 1, revenue: 400, sharePct: 33 },
          { label: 'Evening (4 PM–Close)', shortLabel: 'Evening', visits: 1, revenue: 400, sharePct: 34 },
        ],
      },
      loyalty: {
        trendSeries: [
          {
            key: '2026-12',
            label: 'Dec',
            fullLabel: 'Dec 2026',
            repeatVisits: 1,
            newVisits: 2,
            repeatRevenue: 400,
            newRevenue: 800,
          },
        ],
        frequencyBuckets: [
          { bucket: '7+ Visits', tierLabel: 'VIP Loyalist', clients: 0, sharePct: 0, color: 'bg-emerald-500' },
          { bucket: '4–6 Visits', tierLabel: 'Gold Regular', clients: 0, sharePct: 0, color: 'bg-amber-500' },
          { bucket: '2–3 Visits', tierLabel: 'Returning', clients: 1, sharePct: 50, color: 'bg-sky-500' },
          { bucket: '1 Visit', tierLabel: 'First-Time', clients: 1, sharePct: 50, color: 'bg-slate-400' },
        ],
        topLoyalClients: [
          { id: 'su-1', name: 'Rohan', visits: 2, spend: 800, avgGapDays: 14 },
        ],
        repeatVisitSharePct: 33,
        repeatRevenueSharePct: 33,
        avgReturnCycleDays: 14,
        totalTrackedClients: 2,
        isSampleData: false,
      },
    });
    expect(parsed.success).toBe(true);
  });
});
