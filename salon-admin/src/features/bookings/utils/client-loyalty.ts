import type {
  ClientSalonStats,
  CustomerDirectoryFilter,
  CustomerDirectorySort,
  CustomerHistoryBooking,
  CustomerRecord,
  LoyaltyTier,
  RetentionHealth,
} from '@/features/bookings/types';
import { classifyCustomerStrike } from '@/features/bookings/utils/strike-helpers';

const DAY_MS = 24 * 60 * 60 * 1000;

export function classifyLoyaltyTier(completedVisits: number): LoyaltyTier {
  if (completedVisits >= 7) return 'VIP';
  if (completedVisits >= 4) return 'GOLD';
  if (completedVisits >= 2) return 'RETURNING';
  return 'NEW';
}

export function getLoyaltyTierMeta(tier: LoyaltyTier): {
  label: string;
  shortLabel: string;
  badgeClass: string;
  dotClass: string;
  minVisits: number;
} {
  switch (tier) {
    case 'VIP':
      return {
        label: 'VIP Loyalist',
        shortLabel: 'VIP',
        badgeClass:
          'border-emerald-600/30 bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm',
        dotClass: 'bg-emerald-500',
        minVisits: 7,
      };
    case 'GOLD':
      return {
        label: 'Gold Regular',
        shortLabel: 'Gold',
        badgeClass:
          'border-amber-500/40 bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-sm',
        dotClass: 'bg-amber-500',
        minVisits: 4,
      };
    case 'RETURNING':
      return {
        label: 'Returning',
        shortLabel: 'Repeat',
        badgeClass:
          'border-sky-500/40 bg-gradient-to-r from-sky-500 to-indigo-500 text-white shadow-sm',
        dotClass: 'bg-sky-500',
        minVisits: 2,
      };
    default:
      return {
        label: 'First-Time',
        shortLabel: 'New',
        badgeClass:
          'border-slate-400/40 bg-slate-500/15 text-slate-700 dark:text-slate-200',
        dotClass: 'bg-slate-400',
        minVisits: 0,
      };
  }
}

export function getNextLoyaltyMilestone(completedVisits: number): {
  currentTier: LoyaltyTier;
  nextTierLabel: string | null;
  remainingVisits: number;
  progressPct: number;
} {
  const currentTier = classifyLoyaltyTier(completedVisits);
  if (currentTier === 'VIP') {
    return {
      currentTier,
      nextTierLabel: null,
      remainingVisits: 0,
      progressPct: 100,
    };
  }

  const nextTarget =
    currentTier === 'GOLD' ? 7 : currentTier === 'RETURNING' ? 4 : 2;
  const nextTierLabel =
    currentTier === 'GOLD'
      ? 'VIP Loyalist'
      : currentTier === 'RETURNING'
        ? 'Gold Regular'
        : 'Returning';

  return {
    currentTier,
    nextTierLabel,
    remainingVisits: Math.max(1, nextTarget - completedVisits),
    progressPct: Math.min(96, Math.round((completedVisits / 7) * 100)),
  };
}

export function computeDaysSince(
  isoDate: string | null | undefined,
  nowMs = Date.now(),
): number | null {
  if (!isoDate) return null;
  const ms = new Date(isoDate).getTime();
  if (Number.isNaN(ms)) return null;
  return Math.max(0, Math.floor((nowMs - ms) / DAY_MS));
}

export function formatRelativeDaysAgo(
  isoDate: string | null | undefined,
  nowMs = Date.now(),
): string {
  const days = computeDaysSince(isoDate, nowMs);
  if (days === null) return 'No visits';
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 14) return `${days}d ago`;
  if (days < 60) return `${Math.round(days / 7)}w ago`;
  return `${Math.round(days / 30)}mo ago`;
}

export function computeRetentionHealth(
  stats: ClientSalonStats,
  strikeBlocked: boolean,
  nowMs = Date.now(),
): {
  health: RetentionHealth;
  label: string;
  dotClass: string;
  textClass: string;
  daysSinceLast: number | null;
  dueInDays: number | null;
} {
  if (strikeBlocked) {
    return {
      health: 'BLOCKED',
      label: 'Blocked',
      dotClass: 'bg-red-500',
      textClass: 'text-red-600 dark:text-red-400',
      daysSinceLast: computeDaysSince(stats.lastVisitAt, nowMs),
      dueInDays: null,
    };
  }

  const daysSinceLast = computeDaysSince(stats.lastVisitAt, nowMs);
  if (stats.completedVisits < 1 || daysSinceLast === null) {
    return {
      health: 'NEW',
      label: 'New client',
      dotClass: 'bg-sky-500',
      textClass: 'text-sky-600 dark:text-sky-400',
      daysSinceLast: null,
      dueInDays: null,
    };
  }

  const expectedGap = stats.avgVisitGapDays ?? 30;
  const dueInDays = expectedGap - daysSinceLast;

  if (daysSinceLast <= expectedGap * 0.95) {
    return {
      health: 'ON_TRACK',
      label: dueInDays > 0 ? `Due in ~${dueInDays}d` : 'On track',
      dotClass: 'bg-emerald-500',
      textClass: 'text-emerald-700 dark:text-emerald-300',
      daysSinceLast,
      dueInDays,
    };
  }

  if (daysSinceLast <= expectedGap * 1.35) {
    return {
      health: 'DUE_SOON',
      label:
        dueInDays >= 0 ? `Due in ${dueInDays}d` : `Due ${Math.abs(dueInDays)}d ago`,
      dotClass: 'bg-amber-500',
      textClass: 'text-amber-700 dark:text-amber-300',
      daysSinceLast,
      dueInDays,
    };
  }

  const overdueDays = Math.max(1, daysSinceLast - expectedGap);
  return {
    health: 'OVERDUE',
    label: `${overdueDays}d overdue`,
    dotClass: 'bg-red-500',
    textClass: 'text-red-600 dark:text-red-400',
    daysSinceLast,
    dueInDays,
  };
}

export function formatVisitCadence(stats: ClientSalonStats): string {
  if (stats.avgVisitGapDays && stats.completedVisits >= 2) {
    return `Every ~${stats.avgVisitGapDays}d`;
  }
  if (stats.completedVisits === 1) return '1st visit';
  if (stats.upcomingVisits > 0) return '1st booked';
  return 'No visits';
}

export function computeSalonStatsFromHistory(
  appointments: CustomerHistoryBooking[],
  nowMs = Date.now(),
): ClientSalonStats {
  const completed: CustomerHistoryBooking[] = [];
  let upcomingVisits = 0;
  let cancelledCount = 0;
  const serviceCounts = new Map<string, number>();
  const stylistCounts = new Map<string, number>();

  for (const appt of appointments) {
    const status = String(appt.status || '').toUpperCase();
    if (status === 'COMPLETED') {
      completed.push(appt);
      if (Array.isArray(appt.services) && appt.services.length > 0) {
        for (const item of appt.services) {
          const itemName = item.serviceNameSnapshot || item.service?.name;
          if (itemName) {
            serviceCounts.set(itemName, (serviceCounts.get(itemName) || 0) + 1);
          }
        }
      } else {
        const svc = appt.serviceNameSnapshot || appt.service?.name;
        if (svc) serviceCounts.set(svc, (serviceCounts.get(svc) || 0) + 1);
      }
      const sty = appt.stylist?.name;
      if (sty) stylistCounts.set(sty, (stylistCounts.get(sty) || 0) + 1);
    } else if (status === 'CANCELLED' || status === 'REJECTED') {
      cancelledCount += 1;
    } else if (
      status === 'CHECKED_IN' ||
      status === 'SEATED_IN_CHAIR' ||
      new Date(appt.startAt).getTime() >= nowMs - 4 * 60 * 60 * 1000
    ) {
      upcomingVisits += 1;
    }
  }

  completed.sort(
    (a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime(),
  );

  const totalSpend = completed.reduce((s, a) => s + Number(a.price || 0), 0);
  const avgTicket =
    completed.length > 0 ? Math.round(totalSpend / completed.length) : 0;
  const lastVisitAt = completed[0]?.startAt ?? null;

  let avgVisitGapDays: number | null = null;
  if (completed.length >= 2) {
    const newestMs = new Date(completed[0].startAt).getTime();
    const oldestMs = new Date(completed[completed.length - 1].startAt).getTime();
    const spanDays = Math.max(1, (newestMs - oldestMs) / DAY_MS);
    avgVisitGapDays = Math.max(7, Math.round(spanDays / (completed.length - 1)));
  }

  const topService =
    Array.from(serviceCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ??
    null;
  const topStylist =
    Array.from(stylistCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ??
    null;

  return {
    completedVisits: completed.length,
    upcomingVisits,
    cancelledCount,
    totalSpend,
    avgTicket,
    lastVisitAt,
    avgVisitGapDays,
    topService,
    topStylist,
  };
}

export function computeTopServiceBreakdown(
  appointments: CustomerHistoryBooking[],
): Array<{ name: string; count: number; spend: number }> {
  const map = new Map<string, { name: string; count: number; spend: number }>();
  for (const appt of appointments) {
    if (String(appt.status).toUpperCase() !== 'COMPLETED') continue;
    if (Array.isArray(appt.services) && appt.services.length > 0) {
      for (const item of appt.services) {
        const name = (
          item.serviceNameSnapshot ||
          item.service?.name ||
          'Salon Service'
        ).trim();
        if (!name) continue;
        const prev = map.get(name) || { name, count: 0, spend: 0 };
        prev.count += 1;
        prev.spend += Math.round(Number(item.price || 0));
        map.set(name, prev);
      }
      continue;
    }

    const raw = appt.serviceNameSnapshot || appt.service?.name || 'Salon Service';
    const parts = raw
      .split('+')
      .map((s) => s.trim())
      .filter(Boolean);
    const share = Number(appt.price || 0) / Math.max(1, parts.length);
    for (const part of parts) {
      const prev = map.get(part) || { name: part, count: 0, spend: 0 };
      prev.count += 1;
      prev.spend += Math.round(share);
      map.set(part, prev);
    }
  }
  return Array.from(map.values())
    .sort((a, b) => b.count - a.count || b.spend - a.spend)
    .slice(0, 5);
}

export function computeDirectorySegmentCounts(
  customers: CustomerRecord[],
  nowMs = Date.now(),
): Record<CustomerDirectoryFilter, number> {
  const counts: Record<CustomerDirectoryFilter, number> = {
    ALL: customers.length,
    VIP: 0,
    REPEAT: 0,
    ATTENTION: 0,
    BLOCKED: 0,
  };

  for (const c of customers) {
    const stats = c.stats || {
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
    const tier = classifyLoyaltyTier(stats.completedVisits);
    const strike = classifyCustomerStrike(
      Number(c.yearlyNoShowCount || 0),
      Boolean(c.isBookingBlocked),
    );
    const retention = computeRetentionHealth(stats, strike === 'BLOCKED', nowMs);

    if (tier === 'VIP' || tier === 'GOLD') counts.VIP += 1;
    if (stats.completedVisits >= 2) counts.REPEAT += 1;
    if (strike === 'BLOCKED') {
      counts.BLOCKED += 1;
    } else if (
      strike === 'WARNING' ||
      retention.health === 'OVERDUE' ||
      retention.health === 'DUE_SOON'
    ) {
      counts.ATTENTION += 1;
    }
  }

  return counts;
}

function getHighlightedPriorityScore(
  customer: CustomerRecord,
  nowMs: number,
): number {
  const stats = customer.stats || {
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
  const strikeTier = classifyCustomerStrike(
    Number(customer.yearlyNoShowCount || 0),
    Boolean(customer.isBookingBlocked),
  );
  const retention = computeRetentionHealth(stats, strikeTier === 'BLOCKED', nowMs);
  const loyaltyTier = classifyLoyaltyTier(stats.completedVisits);

  if (strikeTier === 'BLOCKED') return 500;
  if (strikeTier === 'WARNING' && Number(customer.yearlyNoShowCount || 0) >= 2) {
    return 420;
  }
  if (retention.health === 'OVERDUE') return 380;
  if (loyaltyTier === 'VIP') return 320 + Math.min(50, stats.completedVisits);
  if (strikeTier === 'WARNING') return 260;
  if (loyaltyTier === 'GOLD') return 200 + Math.min(40, stats.completedVisits);
  if (loyaltyTier === 'RETURNING') return 120 + stats.completedVisits;
  return 10;
}

export function filterAndSortClientDirectory(
  customers: CustomerRecord[],
  options: {
    segment: CustomerDirectoryFilter;
    sortBy: CustomerDirectorySort;
    searchQuery?: string;
    nowMs?: number;
  },
): CustomerRecord[] {
  const nowMs = options.nowMs ?? Date.now();
  const q = (options.searchQuery || '').trim().toLowerCase();

  const filtered = customers.filter((c) => {
    const stats = c.stats || {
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
    const tier = classifyLoyaltyTier(stats.completedVisits);
    const strike = classifyCustomerStrike(
      Number(c.yearlyNoShowCount || 0),
      Boolean(c.isBookingBlocked),
    );
    const retention = computeRetentionHealth(stats, strike === 'BLOCKED', nowMs);

    if (options.segment === 'VIP' && tier !== 'VIP' && tier !== 'GOLD') {
      return false;
    }
    if (options.segment === 'REPEAT' && stats.completedVisits < 2) {
      return false;
    }
    if (
      options.segment === 'ATTENTION' &&
      strike !== 'WARNING' &&
      retention.health !== 'OVERDUE' &&
      retention.health !== 'DUE_SOON'
    ) {
      return false;
    }
    if (options.segment === 'BLOCKED' && strike !== 'BLOCKED') {
      return false;
    }

    if (!q) return true;
    return (
      (c.name || '').toLowerCase().includes(q) ||
      (c.phone || '').toLowerCase().includes(q) ||
      (c.notes || '').toLowerCase().includes(q) ||
      (stats.topService || '').toLowerCase().includes(q) ||
      (stats.topStylist || '').toLowerCase().includes(q)
    );
  });

  return [...filtered].sort((a, b) => {
    const sa = a.stats;
    const sb = b.stats;
    switch (options.sortBy) {
      case 'HIGHLIGHTED': {
        const diff =
          getHighlightedPriorityScore(b, nowMs) -
          getHighlightedPriorityScore(a, nowMs);
        if (diff !== 0) return diff;
        return (sb?.totalSpend ?? 0) - (sa?.totalSpend ?? 0);
      }
      case 'SPEND':
        return (sb?.totalSpend ?? 0) - (sa?.totalSpend ?? 0);
      case 'RECENT': {
        const am = sa?.lastVisitAt ? new Date(sa.lastVisitAt).getTime() : 0;
        const bm = sb?.lastVisitAt ? new Date(sb.lastVisitAt).getTime() : 0;
        return bm - am;
      }
      case 'STRIKES': {
        const scoreA = a.isBookingBlocked ? 99 : Number(a.yearlyNoShowCount || 0);
        const scoreB = b.isBookingBlocked ? 99 : Number(b.yearlyNoShowCount || 0);
        if (scoreB !== scoreA) return scoreB - scoreA;
        return (sb?.completedVisits ?? 0) - (sa?.completedVisits ?? 0);
      }
      case 'FREQUENT':
      default: {
        const diff = (sb?.completedVisits ?? 0) - (sa?.completedVisits ?? 0);
        if (diff !== 0) return diff;
        return (sb?.totalSpend ?? 0) - (sa?.totalSpend ?? 0);
      }
    }
  });
}
