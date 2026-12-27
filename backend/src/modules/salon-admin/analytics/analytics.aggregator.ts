import { DateTime } from 'luxon';
import type { AnalyticsRangeDto } from './dto/get-analytics-query.dto';

export interface CompletedAppointmentProjection {
  id: string;
  startAt: Date;
  price: unknown;
  source?: string | null;
  bookingType?: string | null;
  serviceNameSnapshot?: string | null;
  stylistId?: string | null;
  salonUserId?: string | null;
  stylist?: { id: string; name: string } | null;
  salonUser?: {
    id: string;
    user?: { name?: string | null } | null;
  } | null;
  services?: Array<{
    serviceNameSnapshot?: string | null;
    price: unknown;
  }>;
}

export interface AnalyticsOverviewResponse {
  snapshot: {
    range: AnalyticsRangeDto;
    allTimeRevenue: number;
    allTimeCompletedVisits: number;
    activePipelineRevenue: number;
    activePipelineCount: number;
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
    chartSeries: Array<{
      key: string;
      label: string;
      fullLabel: string;
      revenue: number;
      visits: number;
    }>;
    topStylists: Array<{
      id: string;
      name: string;
      revenue: number;
      visits: number;
      avgTicket: number;
      sharePct: number;
    }>;
    topServices: Array<{
      name: string;
      revenue: number;
      bookings: number;
      sharePct: number;
    }>;
    channels: Array<{
      channel: 'WhatsApp' | 'Walk-In' | 'Quick Book';
      visits: number;
      revenue: number;
      sharePct: number;
    }>;
    peakHours: Array<{
      label: 'Morning (Open–12 PM)' | 'Afternoon (12–4 PM)' | 'Evening (4 PM–Close)';
      shortLabel: 'Morning' | 'Afternoon' | 'Evening';
      visits: number;
      revenue: number;
      sharePct: number;
    }>;
  };
  loyalty: {
    trendSeries: Array<{
      key: string;
      label: string;
      fullLabel: string;
      repeatVisits: number;
      newVisits: number;
      repeatRevenue: number;
      newRevenue: number;
    }>;
    frequencyBuckets: Array<{
      bucket: '1 Visit' | '2–3 Visits' | '4–6 Visits' | '7+ Visits';
      tierLabel: 'First-Time' | 'Returning' | 'Gold Regular' | 'VIP Loyalist';
      clients: number;
      sharePct: number;
      color: string;
    }>;
    topLoyalClients: Array<{
      id: string;
      name: string;
      visits: number;
      spend: number;
      avgGapDays: number | null;
    }>;
    repeatVisitSharePct: number;
    repeatRevenueSharePct: number;
    avgReturnCycleDays: number | null;
    totalTrackedClients: number;
    isSampleData: boolean;
  };
  timezone: string;
  generatedAt: string;
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function toNum(val: unknown): number {
  const n = Number(val ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function extractAppointmentTotalRevenue(appt: CompletedAppointmentProjection): number {
  const direct = toNum(appt.price);
  if (direct > 0) return direct;
  if (Array.isArray(appt.services) && appt.services.length > 0) {
    return appt.services.reduce((sum, s) => sum + toNum(s.price), 0);
  }
  return 0;
}

export function classifyBookingChannel(
  source?: string | null,
  bookingType?: string | null,
): 'WhatsApp' | 'Walk-In' | 'Quick Book' {
  const bt = String(bookingType || '').toUpperCase();
  const src = String(source || '').toUpperCase();
  if (bt === 'QUICK' || src === 'QUICK_BOOK') return 'Quick Book';
  if (src === 'WALK_IN' || src === 'MANUAL' || src === 'PHONE') return 'Walk-In';
  return 'WhatsApp';
}

export function resolveRangeStartDateTime(
  range: AnalyticsRangeDto,
  nowInZone: DateTime,
): DateTime | null {
  if (range === '7d') {
    return nowInZone.minus({ days: 6 }).startOf('day');
  }
  if (range === '30d') {
    return nowInZone.minus({ days: 29 }).startOf('day');
  }
  if (range === '6m') {
    return nowInZone.minus({ months: 5 }).startOf('month');
  }
  if (range === '12m') {
    return nowInZone.minus({ months: 11 }).startOf('month');
  }
  return null;
}

function makeDayBuckets(
  days: number,
  nowInZone: DateTime,
): Array<{ key: string; label: string; fullLabel: string }> {
  const start = nowInZone.minus({ days: days - 1 }).startOf('day');
  const out: Array<{ key: string; label: string; fullLabel: string }> = [];

  for (let i = 0; i < days; i++) {
    const dt = start.plus({ days: i });
    const key = dt.toISODate()!;
    const shortLabel =
      days <= 7 ? dt.toFormat('ccc') : `${dt.day}/${dt.month}`;
    out.push({
      key,
      label: days <= 7 || i % 5 === 0 || i === days - 1 ? shortLabel : '',
      fullLabel: dt.toFormat('d LLL yyyy'),
    });
  }
  return out;
}

function makeMonthBuckets(
  earliestCompleted: DateTime | null,
  range: '6m' | '12m' | 'all',
  nowInZone: DateTime,
): Array<{ key: string; label: string; fullLabel: string }> {
  const endMonth = nowInZone.startOf('month');
  let cursor =
    range === '6m'
      ? endMonth.minus({ months: 5 })
      : range === '12m'
        ? endMonth.minus({ months: 11 })
        : earliestCompleted
          ? earliestCompleted.startOf('month')
          : endMonth.minus({ months: 5 });

  if (range === 'all') {
    const minBaseline = endMonth.minus({ months: 5 });
    if (cursor > minBaseline) {
      cursor = minBaseline;
    }
  }

  const totalMonths =
    (endMonth.year - cursor.year) * 12 + (endMonth.month - cursor.month) + 1;
  const out: Array<{ key: string; label: string; fullLabel: string }> = [];

  for (let i = 0; i < totalMonths; i++) {
    const dt = cursor.plus({ months: i });
    const mon = SHORT_MONTHS[dt.month - 1];
    const yr = String(dt.year).slice(-2);
    out.push({
      key: dt.toFormat('yyyy-MM'),
      label: range === '12m' || totalMonths >= 8 ? `${mon} '${yr}` : mon,
      fullLabel: `${mon} ${dt.year}`,
    });
  }

  return out;
}

/**
 * Pure domain aggregator for Earnings & Insights in exact salon timezone.
 */
export function aggregateSalonAnalytics(params: {
  completedAppointments: CompletedAppointmentProjection[];
  periodCancelledCount: number;
  activePipelineRevenue: number;
  activePipelineCount: number;
  range: AnalyticsRangeDto;
  timezone: string;
  now?: Date;
}): AnalyticsOverviewResponse {
  const {
    completedAppointments,
    periodCancelledCount,
    activePipelineRevenue,
    activePipelineCount,
    range,
    timezone,
  } = params;

  const nowInZone = DateTime.fromJSDate(params.now ?? new Date()).setZone(timezone);
  const rangeStart = resolveRangeStartDateTime(range, nowInZone);
  const rangeEnd = nowInZone.endOf('day');

  // Parse once chronologically in salon timezone for lifetime client classification
  const parsedCompleted = completedAppointments
    .map((appt) => {
      const dt = DateTime.fromJSDate(new Date(appt.startAt)).setZone(timezone);
      if (!dt.isValid) return null;
      return {
        appt,
        dt,
        rev: extractAppointmentTotalRevenue(appt),
        clientId: appt.salonUserId || appt.salonUser?.id || null,
        clientName: appt.salonUser?.user?.name?.trim() || 'Salon Client',
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .sort((a, b) => a.dt.toMillis() - b.dt.toMillis());

  const allTimeRevenue = parsedCompleted.reduce((sum, x) => sum + x.rev, 0);
  const allTimeCompletedVisits = parsedCompleted.length;

  // Month-over-Month Growth in salon timezone
  const curMonthKey = nowInZone.toFormat('yyyy-MM');
  const prevMonthKey = nowInZone.minus({ months: 1 }).toFormat('yyyy-MM');
  let currentMonthRevenue = 0;
  let previousMonthRevenue = 0;

  for (const row of parsedCompleted) {
    const mk = row.dt.toFormat('yyyy-MM');
    if (mk === curMonthKey) currentMonthRevenue += row.rev;
    else if (mk === prevMonthKey) previousMonthRevenue += row.rev;
  }

  const momGrowthPct =
    previousMonthRevenue > 0
      ? Math.round(
          ((currentMonthRevenue - previousMonthRevenue) / previousMonthRevenue) * 100,
        )
      : null;

  // Track cumulative lifetime visits per client so top KPI & Loyalty graph match 100%
  const clientAccum = new Map<
    string,
    { id: string; name: string; visits: DateTime[]; spend: number }
  >();
  const annotatedCompleted = parsedCompleted.map((row) => {
    let isRepeatVisit = false;
    if (row.clientId) {
      const cur = clientAccum.get(row.clientId) || {
        id: row.clientId,
        name: row.clientName,
        visits: [],
        spend: 0,
      };
      isRepeatVisit = cur.visits.length >= 1;
      cur.visits.push(row.dt);
      cur.spend += row.rev;
      if (row.clientName && row.clientName !== 'Salon Client') {
        cur.name = row.clientName;
      }
      clientAccum.set(row.clientId, cur);
    }
    return { ...row, isRepeatVisit };
  });

  const periodCompleted = rangeStart
    ? annotatedCompleted.filter((x) => x.dt >= rangeStart && x.dt <= rangeEnd)
    : annotatedCompleted;

  const periodRevenue = periodCompleted.reduce((sum, x) => sum + x.rev, 0);
  const periodCompletedVisits = periodCompleted.length;
  const denom = periodCompletedVisits + periodCancelledCount;
  const cancellationRatePct =
    denom > 0 ? Math.round((periodCancelledCount / denom) * 100) : 0;
  const avgBillValue =
    periodCompletedVisits > 0 ? Math.round(periodRevenue / periodCompletedVisits) : 0;

  // Lifetime-consistent Repeat Clients inside the selected period
  const uniquePeriodClients = new Set<string>();
  const returningPeriodClients = new Set<string>();
  for (const row of periodCompleted) {
    if (!row.clientId) continue;
    uniquePeriodClients.add(row.clientId);
    const totalClientVisits = clientAccum.get(row.clientId)?.visits.length ?? 0;
    if (totalClientVisits >= 2) {
      returningPeriodClients.add(row.clientId);
    }
  }
  const uniqueCustomerCount = uniquePeriodClients.size;
  const repeatCustomerCount = returningPeriodClients.size;
  const repeatCustomerPct =
    uniqueCustomerCount > 0
      ? Math.round((repeatCustomerCount / uniqueCustomerCount) * 100)
      : 0;

  // Daily or Monthly buckets for both Revenue & Loyalty Trend
  const earliestCompleted =
    annotatedCompleted.length > 0 ? annotatedCompleted[0].dt : null;
  const isDaily = range === '7d' || range === '30d';
  const bucketHeaders = isDaily
    ? makeDayBuckets(range === '7d' ? 7 : 30, nowInZone)
    : makeMonthBuckets(earliestCompleted, range, nowInZone);

  const chartMap = new Map(
    bucketHeaders.map((b) => [
      b.key,
      { ...b, revenue: 0, visits: 0 },
    ]),
  );
  const loyaltyTrendMap = new Map(
    bucketHeaders.map((b) => [
      b.key,
      { ...b, repeatVisits: 0, newVisits: 0, repeatRevenue: 0, newRevenue: 0 },
    ]),
  );

  for (const row of periodCompleted) {
    const key = isDaily ? row.dt.toISODate()! : row.dt.toFormat('yyyy-MM');
    const revEntry = chartMap.get(key);
    if (revEntry) {
      revEntry.revenue += row.rev;
      revEntry.visits += 1;
    }

    const loyEntry = loyaltyTrendMap.get(key);
    if (loyEntry) {
      if (row.isRepeatVisit) {
        loyEntry.repeatVisits += 1;
        loyEntry.repeatRevenue += row.rev;
      } else {
        loyEntry.newVisits += 1;
        loyEntry.newRevenue += row.rev;
      }
    }
  }

  const chartTitle =
    range === '7d'
      ? 'Daily Earnings (Last 7 Days)'
      : range === '30d'
        ? 'Daily Earnings (Last 30 Days)'
        : range === '6m'
          ? 'Month-Wise Earnings (Last 6 Months)'
          : range === '12m'
            ? 'Month-Wise Earnings (Last 12 Months)'
            : 'All-Time Month-Wise Earnings';

  // Top Stylists
  const stylistAcc = new Map<
    string,
    { id: string; name: string; revenue: number; visits: number }
  >();
  for (const row of periodCompleted) {
    const stId = row.appt.stylist?.id || row.appt.stylistId || 'unassigned';
    const stName = row.appt.stylist?.name || 'Salon Team';
    const cur = stylistAcc.get(stId) || { id: stId, name: stName, revenue: 0, visits: 0 };
    cur.revenue += row.rev;
    cur.visits += 1;
    stylistAcc.set(stId, cur);
  }
  const topStylists = Array.from(stylistAcc.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 6)
    .map((s) => ({
      ...s,
      avgTicket: s.visits > 0 ? Math.round(s.revenue / s.visits) : 0,
      sharePct: periodRevenue > 0 ? Math.round((s.revenue / periodRevenue) * 100) : 0,
    }));

  // Top Services (preserves serviceNameSnapshot for deleted/renamed services)
  const serviceAcc = new Map<string, { name: string; revenue: number; bookings: number }>();
  for (const row of periodCompleted) {
    const childServices = Array.isArray(row.appt.services) ? row.appt.services : [];
    if (childServices.length > 0) {
      const explicitSum = childServices.reduce((sum, s) => sum + toNum(s.price), 0);
      for (const s of childServices) {
        const sName = String(s.serviceNameSnapshot || row.appt.serviceNameSnapshot || 'Salon Service').trim();
        const rawItemPrice = toNum(s.price);
        const attributedRev =
          explicitSum > 0
            ? Math.round((rawItemPrice / explicitSum) * row.rev)
            : Math.round(row.rev / childServices.length);
        const cur = serviceAcc.get(sName) || { name: sName, revenue: 0, bookings: 0 };
        cur.revenue += attributedRev;
        cur.bookings += 1;
        serviceAcc.set(sName, cur);
      }
    } else {
      const sName = String(row.appt.serviceNameSnapshot || 'Salon Service').trim();
      const cur = serviceAcc.get(sName) || { name: sName, revenue: 0, bookings: 0 };
      cur.revenue += row.rev;
      cur.bookings += 1;
      serviceAcc.set(sName, cur);
    }
  }
  const topServices = Array.from(serviceAcc.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5)
    .map((s) => ({
      ...s,
      sharePct: periodRevenue > 0 ? Math.round((s.revenue / periodRevenue) * 100) : 0,
    }));

  // Booking Channel Split (accurately separates Quick Book, Walk-In/Desk, WhatsApp/Online)
  const channelAcc: Record<
    'WhatsApp' | 'Walk-In' | 'Quick Book',
    { visits: number; revenue: number }
  > = {
    WhatsApp: { visits: 0, revenue: 0 },
    'Walk-In': { visits: 0, revenue: 0 },
    'Quick Book': { visits: 0, revenue: 0 },
  };
  for (const row of periodCompleted) {
    const channel = classifyBookingChannel(row.appt.source, row.appt.bookingType);
    channelAcc[channel].visits += 1;
    channelAcc[channel].revenue += row.rev;
  }
  const channels = (['WhatsApp', 'Walk-In', 'Quick Book'] as const).map((channel) => ({
    channel,
    visits: channelAcc[channel].visits,
    revenue: channelAcc[channel].revenue,
    sharePct:
      periodCompletedVisits > 0
        ? Math.round((channelAcc[channel].visits / periodCompletedVisits) * 100)
        : 0,
  }));

  // Busiest Salon Hours in exact salon timezone
  const timeBuckets: Array<{
    label: 'Morning (Open–12 PM)' | 'Afternoon (12–4 PM)' | 'Evening (4 PM–Close)';
    shortLabel: 'Morning' | 'Afternoon' | 'Evening';
    visits: number;
    revenue: number;
  }> = [
    { label: 'Morning (Open–12 PM)', shortLabel: 'Morning', visits: 0, revenue: 0 },
    { label: 'Afternoon (12–4 PM)', shortLabel: 'Afternoon', visits: 0, revenue: 0 },
    { label: 'Evening (4 PM–Close)', shortLabel: 'Evening', visits: 0, revenue: 0 },
  ];
  for (const row of periodCompleted) {
    const h = row.dt.hour;
    const idx = h < 12 ? 0 : h < 16 ? 1 : 2;
    timeBuckets[idx].visits += 1;
    timeBuckets[idx].revenue += row.rev;
  }
  const peakHours = timeBuckets.map((b) => ({
    ...b,
    sharePct:
      periodCompletedVisits > 0
        ? Math.round((b.visits / periodCompletedVisits) * 100)
        : 0,
  }));

  // Loyalty summary metrics
  let repeatVisitsTotal = 0;
  let newVisitsTotal = 0;
  let repeatRevTotal = 0;
  let newRevTotal = 0;
  for (const row of periodCompleted) {
    if (row.isRepeatVisit) {
      repeatVisitsTotal += 1;
      repeatRevTotal += row.rev;
    } else {
      newVisitsTotal += 1;
      newRevTotal += row.rev;
    }
  }
  const totalPeriodVisits = repeatVisitsTotal + newVisitsTotal;
  const totalPeriodRev = repeatRevTotal + newRevTotal;

  const totalClients = clientAccum.size;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  const repeatGaps: number[] = [];
  const leaderboard: Array<{
    id: string;
    name: string;
    visits: number;
    spend: number;
    avgGapDays: number | null;
  }> = [];

  for (const c of clientAccum.values()) {
    const count = c.visits.length;
    if (count >= 7) b4 += 1;
    else if (count >= 4) b3 += 1;
    else if (count >= 2) b2 += 1;
    else b1 += 1;

    let avgGapDays: number | null = null;
    if (count >= 2) {
      const spanDays = Math.max(
        1,
        c.visits[count - 1].diff(c.visits[0], 'days').days,
      );
      avgGapDays = Math.max(7, Math.round(spanDays / (count - 1)));
      repeatGaps.push(avgGapDays);
    }

    if (count >= 2) {
      leaderboard.push({
        id: c.id,
        name: c.name,
        visits: count,
        spend: c.spend,
        avgGapDays,
      });
    }
  }

  const pct = (n: number) =>
    totalClients > 0 ? Math.round((n / totalClients) * 100) : 0;

  leaderboard.sort((a, b) => b.visits - a.visits || b.spend - a.spend);

  return {
    snapshot: {
      range,
      allTimeRevenue,
      allTimeCompletedVisits,
      activePipelineRevenue,
      activePipelineCount,
      periodRevenue,
      periodCompletedVisits,
      periodCancelledCount,
      cancellationRatePct,
      avgBillValue,
      momGrowthPct,
      currentMonthRevenue,
      previousMonthRevenue,
      repeatCustomerPct,
      repeatCustomerCount,
      uniqueCustomerCount,
      chartTitle,
      chartSeries: Array.from(chartMap.values()),
      topStylists,
      topServices,
      channels,
      peakHours,
    },
    loyalty: {
      trendSeries: Array.from(loyaltyTrendMap.values()),
      frequencyBuckets: [
        {
          bucket: '7+ Visits',
          tierLabel: 'VIP Loyalist',
          clients: b4,
          sharePct: pct(b4),
          color: 'bg-emerald-500',
        },
        {
          bucket: '4–6 Visits',
          tierLabel: 'Gold Regular',
          clients: b3,
          sharePct: pct(b3),
          color: 'bg-amber-500',
        },
        {
          bucket: '2–3 Visits',
          tierLabel: 'Returning',
          clients: b2,
          sharePct: pct(b2),
          color: 'bg-sky-500',
        },
        {
          bucket: '1 Visit',
          tierLabel: 'First-Time',
          clients: b1,
          sharePct: pct(b1),
          color: 'bg-slate-400',
        },
      ],
      topLoyalClients: leaderboard.slice(0, 5),
      repeatVisitSharePct:
        totalPeriodVisits > 0
          ? Math.round((repeatVisitsTotal / totalPeriodVisits) * 100)
          : 0,
      repeatRevenueSharePct:
        totalPeriodRev > 0 ? Math.round((repeatRevTotal / totalPeriodRev) * 100) : 0,
      avgReturnCycleDays:
        repeatGaps.length > 0
          ? Math.round(repeatGaps.reduce((s, d) => s + d, 0) / repeatGaps.length)
          : null,
      totalTrackedClients: totalClients,
      isSampleData: false,
    },
    timezone,
    generatedAt: new Date().toISOString(),
  };
}
