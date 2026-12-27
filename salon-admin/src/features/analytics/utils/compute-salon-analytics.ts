import type {
  AnalyticsRange,
  ChannelSplitItem,
  FrequencyBucketItem,
  LoyalClientLeaderboardItem,
  LoyaltyAnalyticsSummary,
  LoyaltyTrendPoint,
  RawAnalyticsAppointment,
  RevenueChartPoint,
  SalonAnalyticsSnapshot,
  ServiceRevenueItem,
  StylistRevenueItem,
  TimeOfDayBucket,
} from '@/features/analytics/types';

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

function extractAppointmentDate(appt: RawAnalyticsAppointment): Date | null {
  const raw = appt.startAt || appt.appointmentDate;
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function extractAppointmentRevenue(appt: RawAnalyticsAppointment): number {
  const total = Number(appt.totalPrice ?? appt.price ?? 0);
  if (Number.isFinite(total) && total > 0) return total;

  if (Array.isArray(appt.services) && appt.services.length > 0) {
    const svcSum = appt.services.reduce(
      (sum, s) => sum + Number(s.price ?? s.service?.price ?? 0),
      0,
    );
    if (Number.isFinite(svcSum) && svcSum > 0) return svcSum;
  }

  const single = Number(appt.service?.price ?? 0);
  return Number.isFinite(single) && single > 0 ? single : 0;
}

function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

function getRangeStartDate(range: AnalyticsRange, now: Date): Date | null {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  if (range === '7d') {
    start.setDate(start.getDate() - 6);
    return start;
  }
  if (range === '30d') {
    start.setDate(start.getDate() - 29);
    return start;
  }
  if (range === '6m') {
    return new Date(now.getFullYear(), now.getMonth() - 5, 1, 0, 0, 0, 0);
  }
  if (range === '12m') {
    return new Date(now.getFullYear(), now.getMonth() - 11, 1, 0, 0, 0, 0);
  }
  return null;
}

function buildDailySeries(
  completedWithDates: Array<{ appt: RawAnalyticsAppointment; date: Date; rev: number }>,
  days: number,
  now: Date,
): RevenueChartPoint[] {
  const buckets = new Map<string, RevenueChartPoint>();
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  cursor.setDate(cursor.getDate() - (days - 1));

  for (let i = 0; i < days; i++) {
    const key = dayKey(cursor);
    const shortLabel =
      days <= 7
        ? cursor.toLocaleDateString('en-IN', { weekday: 'short' })
        : `${cursor.getDate()}/${cursor.getMonth() + 1}`;
    buckets.set(key, {
      key,
      label: days <= 7 || i % 5 === 0 || i === days - 1 ? shortLabel : '',
      fullLabel: cursor.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
      revenue: 0,
      visits: 0,
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  for (const row of completedWithDates) {
    const entry = buckets.get(dayKey(row.date));
    if (entry) {
      entry.revenue += row.rev;
      entry.visits += 1;
    }
  }

  return Array.from(buckets.values());
}

function buildMonthlySeries(
  completedWithDates: Array<{ appt: RawAnalyticsAppointment; date: Date; rev: number }>,
  range: '6m' | '12m' | 'all',
  now: Date,
): RevenueChartPoint[] {
  let startYear = now.getFullYear();
  let startMonth = now.getMonth() - (range === '6m' ? 5 : 11);

  if (range === 'all') {
    if (completedWithDates.length > 0) {
      const earliest = completedWithDates.reduce(
        (min, cur) => (cur.date < min ? cur.date : min),
        completedWithDates[0].date,
      );
      startYear = earliest.getFullYear();
      startMonth = earliest.getMonth();
      // Keep at least 6 clean months on chart even for brand-new salons
      const totalMonths =
        (now.getFullYear() - startYear) * 12 + (now.getMonth() - startMonth) + 1;
      if (totalMonths < 6) {
        startYear = now.getFullYear();
        startMonth = now.getMonth() - 5;
      }
    } else {
      startMonth = now.getMonth() - 5;
    }
  }

  const buckets = new Map<string, RevenueChartPoint>();
  const cursor = new Date(startYear, startMonth, 1);
  const endMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  while (cursor <= endMonth) {
    const key = monthKey(cursor);
    const mon = SHORT_MONTHS[cursor.getMonth()];
    const yr = String(cursor.getFullYear()).slice(-2);
    buckets.set(key, {
      key,
      label: range === '12m' || buckets.size >= 8 ? `${mon} '${yr}` : mon,
      fullLabel: `${mon} ${cursor.getFullYear()}`,
      revenue: 0,
      visits: 0,
    });
    cursor.setMonth(cursor.getMonth() + 1);
  }

  for (const row of completedWithDates) {
    const entry = buckets.get(monthKey(row.date));
    if (entry) {
      entry.revenue += row.rev;
      entry.visits += 1;
    }
  }

  return Array.from(buckets.values());
}

export function computeSalonAnalytics(
  appointments: RawAnalyticsAppointment[],
  range: AnalyticsRange,
  now = new Date(),
): SalonAnalyticsSnapshot {
  const withDates = appointments
    .map((appt) => ({
      appt,
      date: extractAppointmentDate(appt),
      rev: extractAppointmentRevenue(appt),
    }))
    .filter((x): x is { appt: RawAnalyticsAppointment; date: Date; rev: number } =>
      Boolean(x.date),
    );

  const allCompleted = withDates.filter((x) => x.appt.status === 'COMPLETED');
  const allTimeRevenue = allCompleted.reduce((sum, x) => sum + x.rev, 0);
  const allTimeCompletedVisits = allCompleted.length;

  // Month-over-Month Growth calculation (Current Month vs Previous Calendar Month)
  const curMonthKey = monthKey(now);
  const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevMonthKey = monthKey(prevMonthDate);

  let currentMonthRevenue = 0;
  let previousMonthRevenue = 0;
  for (const item of allCompleted) {
    const k = monthKey(item.date);
    if (k === curMonthKey) currentMonthRevenue += item.rev;
    else if (k === prevMonthKey) previousMonthRevenue += item.rev;
  }
  const momGrowthPct =
    previousMonthRevenue > 0
      ? Math.round(((currentMonthRevenue - previousMonthRevenue) / previousMonthRevenue) * 100)
      : null;

  // Period filtering
  const rangeStart = getRangeStartDate(range, now);
  const periodAll = rangeStart
    ? withDates.filter((x) => x.date >= rangeStart && x.date <= now)
    : withDates;
  const periodCompleted = periodAll.filter((x) => x.appt.status === 'COMPLETED');
  const periodCancelled = periodAll.filter(
    (x) => x.appt.status === 'CANCELLED' || x.appt.status === 'REJECTED',
  );

  const periodRevenue = periodCompleted.reduce((sum, x) => sum + x.rev, 0);
  const periodCompletedVisits = periodCompleted.length;
  const periodCancelledCount = periodCancelled.length;
  const denom = periodCompletedVisits + periodCancelledCount;
  const cancellationRatePct = denom > 0 ? Math.round((periodCancelledCount / denom) * 100) : 0;
  const avgBillValue =
    periodCompletedVisits > 0 ? Math.round(periodRevenue / periodCompletedVisits) : 0;

  // Repeat Customer retention across period (or all-time when >= 1 visit)
  const customerVisitCounts = new Map<string, number>();
  for (const row of periodCompleted) {
    const cid = row.appt.salonUserId || row.appt.user?.id || row.appt.customer?.id;
    if (cid) {
      customerVisitCounts.set(cid, (customerVisitCounts.get(cid) || 0) + 1);
    }
  }
  const uniqueCustomerCount = customerVisitCounts.size;
  let repeatCustomerCount = 0;
  customerVisitCounts.forEach((cnt) => {
    if (cnt >= 2) repeatCustomerCount += 1;
  });
  const repeatCustomerPct =
    uniqueCustomerCount > 0
      ? Math.round((repeatCustomerCount / uniqueCustomerCount) * 100)
      : 0;

  // Chart series
  const chartSeries =
    range === '7d'
      ? buildDailySeries(periodCompleted, 7, now)
      : range === '30d'
        ? buildDailySeries(periodCompleted, 30, now)
        : buildMonthlySeries(allCompleted, range, now);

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
  const stylistMap = new Map<string, { id: string; name: string; revenue: number; visits: number }>();
  for (const row of periodCompleted) {
    const stId = row.appt.stylist?.id || 'unassigned';
    const stName = row.appt.stylist?.name || 'Salon Team';
    const cur = stylistMap.get(stId) || { id: stId, name: stName, revenue: 0, visits: 0 };
    cur.revenue += row.rev;
    cur.visits += 1;
    stylistMap.set(stId, cur);
  }
  const topStylists: StylistRevenueItem[] = Array.from(stylistMap.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 6)
    .map((s) => ({
      ...s,
      avgTicket: s.visits > 0 ? Math.round(s.revenue / s.visits) : 0,
      sharePct: periodRevenue > 0 ? Math.round((s.revenue / periodRevenue) * 100) : 0,
    }));

  // Top Services
  const serviceMap = new Map<string, { name: string; revenue: number; bookings: number }>();
  for (const row of periodCompleted) {
    if (Array.isArray(row.appt.services) && row.appt.services.length > 0) {
      for (const s of row.appt.services) {
        const sName = s.name || s.serviceNameSnapshot || s.service?.name || 'Service';
        const sPrice = Number(s.price ?? s.service?.price ?? 0) || Math.round(row.rev / row.appt.services.length);
        const cur = serviceMap.get(sName) || { name: sName, revenue: 0, bookings: 0 };
        cur.revenue += sPrice;
        cur.bookings += 1;
        serviceMap.set(sName, cur);
      }
    } else {
      const sName =
        row.appt.serviceNameSnapshot ||
        row.appt.service?.name ||
        'Salon Service';
      const cur = serviceMap.get(sName) || { name: sName, revenue: 0, bookings: 0 };
      cur.revenue += row.rev;
      cur.bookings += 1;
      serviceMap.set(sName, cur);
    }
  }
  const topServices: ServiceRevenueItem[] = Array.from(serviceMap.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5)
    .map((s) => ({
      ...s,
      sharePct: periodRevenue > 0 ? Math.round((s.revenue / periodRevenue) * 100) : 0,
    }));

  // Channel Split
  const channelAcc: Record<'WhatsApp' | 'Walk-In' | 'Quick Book', { visits: number; revenue: number }> = {
    WhatsApp: { visits: 0, revenue: 0 },
    'Walk-In': { visits: 0, revenue: 0 },
    'Quick Book': { visits: 0, revenue: 0 },
  };
  for (const row of periodCompleted) {
    const bt = String(row.appt.bookingType || '').toUpperCase();
    const src = String(row.appt.source || 'WHATSAPP').toUpperCase();
    const key: 'WhatsApp' | 'Walk-In' | 'Quick Book' =
      bt === 'QUICK' || src === 'QUICK_BOOK'
        ? 'Quick Book'
        : src === 'WALK_IN' || src === 'MANUAL' || src === 'PHONE'
          ? 'Walk-In'
          : 'WhatsApp';
    channelAcc[key].visits += 1;
    channelAcc[key].revenue += row.rev;
  }
  const channels: ChannelSplitItem[] = (['WhatsApp', 'Walk-In', 'Quick Book'] as const).map(
    (channel) => ({
      channel,
      visits: channelAcc[channel].visits,
      revenue: channelAcc[channel].revenue,
      sharePct:
        periodCompletedVisits > 0
          ? Math.round((channelAcc[channel].visits / periodCompletedVisits) * 100)
          : 0,
    }),
  );

  // Peak Hours
  const timeBuckets: Array<{
    label: TimeOfDayBucket['label'];
    shortLabel: TimeOfDayBucket['shortLabel'];
    visits: number;
    revenue: number;
  }> = [
    { label: 'Morning (Open–12 PM)', shortLabel: 'Morning', visits: 0, revenue: 0 },
    { label: 'Afternoon (12–4 PM)', shortLabel: 'Afternoon', visits: 0, revenue: 0 },
    { label: 'Evening (4 PM–Close)', shortLabel: 'Evening', visits: 0, revenue: 0 },
  ];
  for (const row of periodCompleted) {
    const h = row.date.getHours();
    const bucketIdx = h < 12 ? 0 : h < 16 ? 1 : 2;
    timeBuckets[bucketIdx].visits += 1;
    timeBuckets[bucketIdx].revenue += row.rev;
  }
  const peakHours: TimeOfDayBucket[] = timeBuckets.map((b) => ({
    ...b,
    sharePct:
      periodCompletedVisits > 0
        ? Math.round((b.visits / periodCompletedVisits) * 100)
        : 0,
  }));

  return {
    range,
    allTimeRevenue,
    allTimeCompletedVisits,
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
    chartSeries,
    topStylists,
    topServices,
    channels,
    peakHours,
  };
}

export function computeCustomerLoyaltyInsights(
  appointments: RawAnalyticsAppointment[],
  range: AnalyticsRange,
  isSampleData = false,
  now = new Date(),
): LoyaltyAnalyticsSummary {
  const completedRows = appointments
    .filter((a) => String(a.status).toUpperCase() === 'COMPLETED')
    .map((appt) => ({
      appt,
      date: extractAppointmentDate(appt),
      rev: extractAppointmentRevenue(appt),
      clientId: appt.salonUserId || appt.customer?.id || appt.user?.id || null,
      clientName: appt.customer?.name || appt.user?.name || 'Salon Client',
    }))
    .filter(
      (x): x is {
        appt: RawAnalyticsAppointment;
        date: Date;
        rev: number;
        clientId: string;
        clientName: string;
      } => Boolean(x.date && x.clientId),
    )
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  // Track cumulative client visits chronologically to classify First vs Repeat visits
  const clientAccum = new Map<
    string,
    { id: string; name: string; visits: Date[]; spend: number }
  >();
  const annotated = completedRows.map((row) => {
    const cur = clientAccum.get(row.clientId) || {
      id: row.clientId,
      name: row.clientName,
      visits: [],
      spend: 0,
    };
    const isRepeatVisit = cur.visits.length >= 1;
    cur.visits.push(row.date);
    cur.spend += row.rev;
    if (row.clientName && row.clientName !== 'Salon Client') {
      cur.name = row.clientName;
    }
    clientAccum.set(row.clientId, cur);
    return { ...row, isRepeatVisit };
  });

  const rangeStart = getRangeStartDate(range, now);
  const periodRows = rangeStart
    ? annotated.filter((x) => x.date >= rangeStart && x.date <= now)
    : annotated;

  // Build Daily or Monthly trend buckets matching RevenueBarChart cadence
  const trendMap = new Map<string, LoyaltyTrendPoint>();
  if (range === '7d' || range === '30d') {
    const days = range === '7d' ? 7 : 30;
    const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    cursor.setDate(cursor.getDate() - (days - 1));
    for (let i = 0; i < days; i++) {
      const key = dayKey(cursor);
      const shortLabel =
        days <= 7
          ? cursor.toLocaleDateString('en-IN', { weekday: 'short' })
          : `${cursor.getDate()}/${cursor.getMonth() + 1}`;
      trendMap.set(key, {
        key,
        label: days <= 7 || i % 5 === 0 || i === days - 1 ? shortLabel : '',
        fullLabel: cursor.toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }),
        repeatVisits: 0,
        newVisits: 0,
        repeatRevenue: 0,
        newRevenue: 0,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    for (const row of periodRows) {
      const entry = trendMap.get(dayKey(row.date));
      if (!entry) continue;
      if (row.isRepeatVisit) {
        entry.repeatVisits += 1;
        entry.repeatRevenue += row.rev;
      } else {
        entry.newVisits += 1;
        entry.newRevenue += row.rev;
      }
    }
  } else {
    let startYear = now.getFullYear();
    let startMonth = now.getMonth() - (range === '6m' ? 5 : 11);
    if (range === 'all' && annotated.length > 0) {
      const earliest = annotated[0].date;
      startYear = earliest.getFullYear();
      startMonth = earliest.getMonth();
      const totalMonths =
        (now.getFullYear() - startYear) * 12 + (now.getMonth() - startMonth) + 1;
      if (totalMonths < 6) {
        startYear = now.getFullYear();
        startMonth = now.getMonth() - 5;
      }
    }
    const cursor = new Date(startYear, startMonth, 1);
    const endMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    while (cursor <= endMonth) {
      const key = monthKey(cursor);
      const mon = SHORT_MONTHS[cursor.getMonth()];
      const yr = String(cursor.getFullYear()).slice(-2);
      trendMap.set(key, {
        key,
        label: range === '12m' || trendMap.size >= 8 ? `${mon} '${yr}` : mon,
        fullLabel: `${mon} ${cursor.getFullYear()}`,
        repeatVisits: 0,
        newVisits: 0,
        repeatRevenue: 0,
        newRevenue: 0,
      });
      cursor.setMonth(cursor.getMonth() + 1);
    }
    for (const row of periodRows) {
      const entry = trendMap.get(monthKey(row.date));
      if (!entry) continue;
      if (row.isRepeatVisit) {
        entry.repeatVisits += 1;
        entry.repeatRevenue += row.rev;
      } else {
        entry.newVisits += 1;
        entry.newRevenue += row.rev;
      }
    }
  }

  let repeatVisitsTotal = 0;
  let newVisitsTotal = 0;
  let repeatRevTotal = 0;
  let newRevTotal = 0;
  for (const row of periodRows) {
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
  const repeatVisitSharePct =
    totalPeriodVisits > 0
      ? Math.round((repeatVisitsTotal / totalPeriodVisits) * 100)
      : 0;
  const repeatRevenueSharePct =
    totalPeriodRev > 0 ? Math.round((repeatRevTotal / totalPeriodRev) * 100) : 0;

  // Build frequency distribution across unique clients in full history
  const totalClients = clientAccum.size;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  const repeatGaps: number[] = [];
  const leaderboard: LoyalClientLeaderboardItem[] = [];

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
        (c.visits[count - 1].getTime() - c.visits[0].getTime()) / (24 * 60 * 60 * 1000),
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

  const frequencyBuckets: FrequencyBucketItem[] = [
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
  ];

  const avgReturnCycleDays =
    repeatGaps.length > 0
      ? Math.round(repeatGaps.reduce((s, d) => s + d, 0) / repeatGaps.length)
      : null;

  leaderboard.sort((a, b) => b.visits - a.visits || b.spend - a.spend);

  return {
    trendSeries: Array.from(trendMap.values()),
    frequencyBuckets,
    topLoyalClients: leaderboard.slice(0, 5),
    repeatVisitSharePct,
    repeatRevenueSharePct,
    avgReturnCycleDays,
    totalTrackedClients: totalClients,
    isSampleData,
  };
}
