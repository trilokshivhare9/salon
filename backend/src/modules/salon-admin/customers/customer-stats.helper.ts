import type {
  CustomerSegmentFilter,
  CustomerSortOption,
} from './dto/customers.dto';

const DAY_MS = 24 * 60 * 60 * 1000;
const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;

const UPCOMING_ACTIVE_STATUSES = new Set([
  'PENDING_ACCEPTANCE',
  'BOOKED',
  'CONFIRMED',
  'ON_THE_WAY',
  'CHECKED_IN',
  'SEATED_IN_CHAIR',
  'PENDING_RESCHEDULE',
]);

export interface ClientSalonStats {
  completedVisits: number;
  upcomingVisits: number;
  cancelledCount: number;
  totalSpend: number;
  avgTicket: number;
  lastVisitAt: string | null;
  avgVisitGapDays: number | null;
  topService: string | null;
  topStylist: string | null;
}

export interface ClientTopServiceItem {
  name: string;
  count: number;
  spend: number;
}

export interface CustomerStatsAggregationResult {
  stats: ClientSalonStats;
  topServices: ClientTopServiceItem[];
}

export interface DirectorySummaryCounts {
  allCount: number;
  vipCount: number;
  repeatCount: number;
  attentionCount: number;
  blockedCount: number;
}

export interface RawCustomerAppointmentForStats {
  salonUserId?: string;
  status: string;
  startAt: Date | string;
  price?: unknown;
  serviceNameSnapshot?: string | null;
  service?: { name?: string | null } | null;
  stylist?: { name?: string | null } | null;
  services?: Array<{
    serviceNameSnapshot?: string | null;
    price?: unknown;
    service?: { name?: string | null } | null;
  }>;
}

export function emptyClientSalonStats(): ClientSalonStats {
  return {
    completedVisits: 0,
    upcomingVisits: 0,
    cancelledCount: 0,
    totalSpend: 0,
    avgTicket: 0,
    lastVisitAt: null,
    avgVisitGapDays: null,
    topService: null,
    topStylist: null,
  };
}

function extractServiceLines(
  appt: RawCustomerAppointmentForStats,
): Array<{ name: string; price: number }> {
  if (Array.isArray(appt.services) && appt.services.length > 0) {
    return appt.services
      .map((line) => ({
        name:
          (line.serviceNameSnapshot || line.service?.name || 'Salon Service').trim(),
        price: Number(line.price ?? 0) || 0,
      }))
      .filter((line) => line.name.length > 0);
  }

  const rawName =
    appt.serviceNameSnapshot || appt.service?.name || 'Salon Service';
  const parts = rawName
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean);
  const totalPrice = Number(appt.price ?? 0) || 0;
  const share = parts.length > 0 ? totalPrice / parts.length : totalPrice;
  return parts.map((name) => ({ name, price: share }));
}

export function aggregateAppointmentsForCustomer(
  appointments: RawCustomerAppointmentForStats[],
  nowMs = Date.now(),
): CustomerStatsAggregationResult {
  if (!appointments || appointments.length === 0) {
    return { stats: emptyClientSalonStats(), topServices: [] };
  }

  const completed: Array<{ startMs: number; startIso: string; price: number }> = [];
  let upcomingVisits = 0;
  let cancelledCount = 0;
  const serviceMap = new Map<string, { name: string; count: number; spend: number }>();
  const stylistCounts = new Map<string, number>();

  for (const appt of appointments) {
    const status = String(appt.status || '').toUpperCase();
    const startMs = new Date(appt.startAt).getTime();
    if (Number.isNaN(startMs)) continue;

    if (status === 'COMPLETED') {
      const apptPrice = Number(appt.price ?? 0) || 0;
      completed.push({
        startMs,
        startIso: new Date(startMs).toISOString(),
        price: apptPrice,
      });

      const lines = extractServiceLines(appt);
      for (const line of lines) {
        const prev = serviceMap.get(line.name) ?? {
          name: line.name,
          count: 0,
          spend: 0,
        };
        prev.count += 1;
        prev.spend += Math.round(line.price);
        serviceMap.set(line.name, prev);
      }

      const stylistName = appt.stylist?.name?.trim();
      if (stylistName) {
        stylistCounts.set(stylistName, (stylistCounts.get(stylistName) ?? 0) + 1);
      }
    } else if (status === 'CANCELLED' || status === 'REJECTED') {
      cancelledCount += 1;
    } else if (
      UPCOMING_ACTIVE_STATUSES.has(status) &&
      (status === 'CHECKED_IN' ||
        status === 'SEATED_IN_CHAIR' ||
        startMs >= nowMs - FOUR_HOURS_MS)
    ) {
      upcomingVisits += 1;
    }
  }

  completed.sort((a, b) => b.startMs - a.startMs);

  const totalSpend = Math.round(
    completed.reduce((sum, item) => sum + item.price, 0),
  );
  const completedVisits = completed.length;
  const avgTicket =
    completedVisits > 0 ? Math.round(totalSpend / completedVisits) : 0;
  const lastVisitAt = completed[0]?.startIso ?? null;

  let avgVisitGapDays: number | null = null;
  if (completedVisits >= 2) {
    const spanDays = Math.max(
      1,
      (completed[0].startMs - completed[completedVisits - 1].startMs) / DAY_MS,
    );
    avgVisitGapDays = Math.max(
      7,
      Math.round(spanDays / (completedVisits - 1)),
    );
  }

  const rankedServices = Array.from(serviceMap.values()).sort(
    (a, b) => b.count - a.count || b.spend - a.spend,
  );
  const topService = rankedServices[0]?.name ?? null;
  const topStylist =
    Array.from(stylistCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ??
    null;

  return {
    stats: {
      completedVisits,
      upcomingVisits,
      cancelledCount,
      totalSpend,
      avgTicket,
      lastVisitAt,
      avgVisitGapDays,
      topService,
      topStylist,
    },
    topServices: rankedServices.slice(0, 5),
  };
}

export function buildStatsMapBySalonUser(
  appointments: RawCustomerAppointmentForStats[],
  nowMs = Date.now(),
): Map<string, ClientSalonStats> {
  const grouped = new Map<string, RawCustomerAppointmentForStats[]>();
  for (const appt of appointments) {
    if (!appt.salonUserId) continue;
    const list = grouped.get(appt.salonUserId);
    if (list) list.push(appt);
    else grouped.set(appt.salonUserId, [appt]);
  }

  const statsMap = new Map<string, ClientSalonStats>();
  for (const [salonUserId, rows] of grouped.entries()) {
    statsMap.set(
      salonUserId,
      aggregateAppointmentsForCustomer(rows, nowMs).stats,
    );
  }
  return statsMap;
}

export function isCustomerBlockedRecord(customer: {
  yearlyNoShowCount: number;
  isBookingBlocked: boolean;
}): boolean {
  return (
    Boolean(customer.isBookingBlocked) ||
    Number(customer.yearlyNoShowCount || 0) >= 3
  );
}

export function classifyRetentionHealthStatus(
  stats: ClientSalonStats,
  strikeBlocked: boolean,
  nowMs = Date.now(),
): 'BLOCKED' | 'NEW' | 'ON_TRACK' | 'DUE_SOON' | 'OVERDUE' {
  if (strikeBlocked) return 'BLOCKED';
  if (stats.completedVisits < 1 || !stats.lastVisitAt) return 'NEW';

  const lastMs = new Date(stats.lastVisitAt).getTime();
  if (Number.isNaN(lastMs)) return 'NEW';
  const daysSinceLast = Math.max(0, Math.floor((nowMs - lastMs) / DAY_MS));
  const expectedGap = stats.avgVisitGapDays ?? 30;

  if (daysSinceLast <= expectedGap * 0.95) return 'ON_TRACK';
  if (daysSinceLast <= expectedGap * 1.35) return 'DUE_SOON';
  return 'OVERDUE';
}

export function needsAttentionFollowUp(
  customer: {
    yearlyNoShowCount: number;
    isBookingBlocked: boolean;
    stats: ClientSalonStats;
  },
  nowMs = Date.now(),
): boolean {
  const blocked = isCustomerBlockedRecord(customer);
  if (blocked) return false;
  if (Number(customer.yearlyNoShowCount || 0) > 0) return true;
  const health = classifyRetentionHealthStatus(customer.stats, false, nowMs);
  return health === 'OVERDUE' || health === 'DUE_SOON';
}

export function computeDirectorySummary<
  T extends {
    yearlyNoShowCount: number;
    isBookingBlocked: boolean;
    stats: ClientSalonStats;
  },
>(customers: T[], nowMs = Date.now()): DirectorySummaryCounts {
  const summary: DirectorySummaryCounts = {
    allCount: customers.length,
    vipCount: 0,
    repeatCount: 0,
    attentionCount: 0,
    blockedCount: 0,
  };

  for (const customer of customers) {
    if (customer.stats.completedVisits >= 4) summary.vipCount += 1;
    if (customer.stats.completedVisits >= 2) summary.repeatCount += 1;
    if (isCustomerBlockedRecord(customer)) {
      summary.blockedCount += 1;
    } else if (needsAttentionFollowUp(customer, nowMs)) {
      summary.attentionCount += 1;
    }
  }

  return summary;
}

export function matchesCustomerSegment(
  customer: {
    yearlyNoShowCount: number;
    isBookingBlocked: boolean;
    stats: ClientSalonStats;
  },
  segment: CustomerSegmentFilter | undefined,
  nowMs = Date.now(),
): boolean {
  if (!segment || segment === 'ALL') return true;
  if (segment === 'VIP') return customer.stats.completedVisits >= 4;
  if (segment === 'REPEAT') return customer.stats.completedVisits >= 2;
  if (segment === 'BLOCKED') return isCustomerBlockedRecord(customer);
  if (segment === 'ATTENTION') return needsAttentionFollowUp(customer, nowMs);
  return true;
}

function getHighlightedPriorityScore(
  customer: {
    yearlyNoShowCount: number;
    isBookingBlocked: boolean;
    stats: ClientSalonStats;
  },
  nowMs: number,
): number {
  const blocked = isCustomerBlockedRecord(customer);
  const strikes = Number(customer.yearlyNoShowCount || 0);
  const completedVisits = customer.stats.completedVisits;
  const health = classifyRetentionHealthStatus(customer.stats, blocked, nowMs);

  if (blocked) return 500;
  if (strikes >= 2) return 420;
  if (health === 'OVERDUE') return 380;
  if (completedVisits >= 7) return 320 + Math.min(50, completedVisits);
  if (strikes > 0) return 260;
  if (completedVisits >= 4) return 200 + Math.min(40, completedVisits);
  if (completedVisits >= 2) return 120 + completedVisits;
  return 10;
}

export function sortSalonCustomers<
  T extends {
    yearlyNoShowCount: number;
    isBookingBlocked: boolean;
    createdAt?: Date | string;
    stats: ClientSalonStats;
  },
>(customers: T[], sortBy: CustomerSortOption = 'HIGHLIGHTED', nowMs = Date.now()): T[] {
  const resolvedSort = sortBy === 'PRIORITY' ? 'HIGHLIGHTED' : sortBy;
  return [...customers].sort((a, b) => {
    switch (resolvedSort) {
      case 'SPEND': {
        const diff = b.stats.totalSpend - a.stats.totalSpend;
        if (diff !== 0) return diff;
        return b.stats.completedVisits - a.stats.completedVisits;
      }
      case 'RECENT': {
        const aMs = a.stats.lastVisitAt
          ? new Date(a.stats.lastVisitAt).getTime()
          : 0;
        const bMs = b.stats.lastVisitAt
          ? new Date(b.stats.lastVisitAt).getTime()
          : 0;
        if (bMs !== aMs) return bMs - aMs;
        return b.stats.completedVisits - a.stats.completedVisits;
      }
      case 'STRIKES': {
        const scoreA = a.isBookingBlocked ? 99 : Number(a.yearlyNoShowCount || 0);
        const scoreB = b.isBookingBlocked ? 99 : Number(b.yearlyNoShowCount || 0);
        if (scoreB !== scoreA) return scoreB - scoreA;
        return b.stats.completedVisits - a.stats.completedVisits;
      }
      case 'FREQUENT': {
        const diff = b.stats.completedVisits - a.stats.completedVisits;
        if (diff !== 0) return diff;
        return b.stats.totalSpend - a.stats.totalSpend;
      }
      case 'HIGHLIGHTED':
      default: {
        const diff =
          getHighlightedPriorityScore(b, nowMs) -
          getHighlightedPriorityScore(a, nowMs);
        if (diff !== 0) return diff;
        const spendDiff = b.stats.totalSpend - a.stats.totalSpend;
        if (spendDiff !== 0) return spendDiff;
        const aCreated = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const bCreated = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return bCreated - aCreated;
      }
    }
  });
}
