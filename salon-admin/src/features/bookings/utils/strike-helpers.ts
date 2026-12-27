import type {
  CustomerHistoryBooking,
  CustomerRecord,
  StrikeTier,
} from '@/features/bookings/types';

export function classifyCustomerStrike(
  yearlyNoShowCount: number,
  isBookingBlocked: boolean,
): StrikeTier {
  if (isBookingBlocked || yearlyNoShowCount >= 3) return 'BLOCKED';
  if (yearlyNoShowCount > 0) return 'WARNING';
  return 'CLEAN';
}

export function getStrikeSummaryCounts(customers: CustomerRecord[]): {
  total: number;
  clean: number;
  warning: number;
  blocked: number;
} {
  let clean = 0;
  let warning = 0;
  let blocked = 0;

  for (const c of customers) {
    const tier = classifyCustomerStrike(
      Number(c.yearlyNoShowCount || 0),
      Boolean(c.isBookingBlocked),
    );
    if (tier === 'BLOCKED') blocked++;
    else if (tier === 'WARNING') warning++;
    else clean++;
  }

  return {
    total: customers.length,
    clean,
    warning,
    blocked,
  };
}

export function filterAndSortCustomers(
  customers: CustomerRecord[],
  tierFilter: 'ALL' | StrikeTier,
): CustomerRecord[] {
  const filtered =
    tierFilter === 'ALL'
      ? [...customers]
      : customers.filter(
          (c) =>
            classifyCustomerStrike(
              Number(c.yearlyNoShowCount || 0),
              Boolean(c.isBookingBlocked),
            ) === tierFilter,
        );

  return filtered.sort((a, b) => {
    const scoreA = a.isBookingBlocked ? 99 : Number(a.yearlyNoShowCount || 0);
    const scoreB = b.isBookingBlocked ? 99 : Number(b.yearlyNoShowCount || 0);
    if (scoreB !== scoreA) return scoreB - scoreA;
    return (a.name || '').localeCompare(b.name || '');
  });
}

export function computeCustomerLifetimeSpend(
  appointments: CustomerHistoryBooking[],
): number {
  return appointments
    .filter((a) => a.status !== 'CANCELLED' && a.status !== 'REJECTED')
    .reduce((sum, a) => sum + Number(a.price || 0), 0);
}
