import type { RawAnalyticsAppointment } from '@/features/analytics/types';
import { extractAppointmentRevenue } from '@/features/analytics/utils/compute-salon-analytics';
import type { StaffMember } from '@/features/desk/types';
import type { ServiceRecord } from '@/features/services/types';

export interface ServiceTrendPoint {
  key: string;
  label: string;
  fullLabel: string;
  bookings: number;
  revenue: number;
}

export interface ServiceStylistPerformance {
  id: string;
  name: string;
  bookings: number;
  revenue: number;
  sharePct: number;
  isAssigned: boolean;
}

export interface ServiceChannelMetric {
  channel: 'WhatsApp' | 'Walk-In' | 'Quick Book';
  bookings: number;
  sharePct: number;
  colorClass: string;
}

export interface ServiceRecentBooking {
  id: string;
  clientName: string;
  stylistName: string;
  startAt: string;
  status: string;
  source: string;
  price: number;
}

export interface ServiceDetailInsights {
  totalBookings: number;
  completedBookings: number;
  upcomingBookings: number;
  cancelledBookings: number;
  totalRevenue: number;
  completionRatePct: number;
  assignedStylistsCount: number;
  totalActiveStylists: number;
  floorCoveragePct: number;
  trendSeries: ServiceTrendPoint[];
  stylistPerformance: ServiceStylistPerformance[];
  channelSplit: ServiceChannelMetric[];
  recentBookings: ServiceRecentBooking[];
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

function appointmentMatchesService(
  appt: RawAnalyticsAppointment,
  service: ServiceRecord,
): boolean {
  if (appt.serviceId && appt.serviceId === service.id) return true;
  if (appt.service?.id && appt.service.id === service.id) return true;

  if (Array.isArray(appt.services)) {
    for (const s of appt.services) {
      if (s.serviceId === service.id || s.service?.id === service.id) return true;
      const itemName = (s.name || s.serviceNameSnapshot || s.service?.name || '').toLowerCase();
      if (itemName && itemName === service.name.toLowerCase()) return true;
    }
  }

  const snap = (
    appt.serviceNameSnapshot ||
    appt.service?.name ||
    ''
  ).toLowerCase();
  if (snap && snap.includes(service.name.toLowerCase())) return true;
  return false;
}

function monthKey(dt: Date): string {
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function computeServiceDetailInsights(
  service: ServiceRecord,
  allAppointments: RawAnalyticsAppointment[],
  staffList: StaffMember[],
  now = new Date(),
): ServiceDetailInsights {
  const matched = allAppointments.filter((a) =>
    appointmentMatchesService(a, service),
  );

  let completedBookings = 0;
  let upcomingBookings = 0;
  let cancelledBookings = 0;
  let totalRevenue = 0;

  const assignedIds = new Set(service.stylists.map((s) => s.id));
  const activeStaff = staffList.filter(
    (st) => !st.status || String(st.status).toUpperCase() === 'ACTIVE',
  );

  const stylistAcc = new Map<
    string,
    { id: string; name: string; bookings: number; revenue: number; isAssigned: boolean }
  >();
  for (const st of activeStaff) {
    stylistAcc.set(st.id, {
      id: st.id,
      name: st.name,
      bookings: 0,
      revenue: 0,
      isAssigned: assignedIds.has(st.id),
    });
  }

  // Last 6 months trend chart
  const trendMap = new Map<string, ServiceTrendPoint>();
  for (let i = 5; i >= 0; i--) {
    const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = monthKey(dt);
    trendMap.set(key, {
      key,
      label: SHORT_MONTHS[dt.getMonth()],
      fullLabel: `${SHORT_MONTHS[dt.getMonth()]} ${dt.getFullYear()}`,
      bookings: 0,
      revenue: 0,
    });
  }

  const channelCounts: Record<'WhatsApp' | 'Walk-In' | 'Quick Book', number> = {
    WhatsApp: 0,
    'Walk-In': 0,
    'Quick Book': 0,
  };

  const recentBookings: ServiceRecentBooking[] = [];

  for (const appt of matched) {
    const status = String(appt.status || '').toUpperCase();
    const rev = extractAppointmentRevenue(appt);
    const isCancelled = status === 'CANCELLED' || status === 'REJECTED';
    const isCompleted = status === 'COMPLETED';

    if (isCompleted) {
      completedBookings += 1;
      totalRevenue += rev;
    } else if (isCancelled) {
      cancelledBookings += 1;
    } else {
      upcomingBookings += 1;
    }

    const rawSrc = String(appt.source || 'WHATSAPP').toUpperCase();
    const channel: 'WhatsApp' | 'Walk-In' | 'Quick Book' =
      rawSrc === 'WALK_IN'
        ? 'Walk-In'
        : rawSrc === 'QUICK_BOOK'
          ? 'Quick Book'
          : 'WhatsApp';
    channelCounts[channel] += 1;

    const dt = appt.startAt ? new Date(appt.startAt) : null;
    if (dt && !Number.isNaN(dt.getTime()) && !isCancelled) {
      const bucket = trendMap.get(monthKey(dt));
      if (bucket) {
        bucket.bookings += 1;
        bucket.revenue += isCompleted ? rev : Number(service.price || 0);
      }
    }

    if (!isCancelled && appt.stylist?.id) {
      const cur = stylistAcc.get(appt.stylist.id) || {
        id: appt.stylist.id,
        name: appt.stylist.name || 'Stylist',
        bookings: 0,
        revenue: 0,
        isAssigned: assignedIds.has(appt.stylist.id),
      };
      cur.bookings += 1;
      cur.revenue += isCompleted ? rev : Number(service.price || 0);
      stylistAcc.set(appt.stylist.id, cur);
    }

    if (appt.startAt) {
      recentBookings.push({
        id: appt.id,
        clientName: appt.customer?.name || appt.user?.name || 'Guest',
        stylistName: appt.stylist?.name || 'Assigned Stylist',
        startAt: appt.startAt,
        status,
        source: rawSrc,
        price: rev || service.price,
      });
    }
  }

  recentBookings.sort(
    (a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime(),
  );

  const totalBookings = matched.length;
  const closedDenom = completedBookings + cancelledBookings;
  const completionRatePct =
    closedDenom > 0 ? Math.round((completedBookings / closedDenom) * 100) : 100;

  const totalStylistBookings = Array.from(stylistAcc.values()).reduce(
    (sum, s) => sum + s.bookings,
    0,
  );

  const stylistPerformance: ServiceStylistPerformance[] = Array.from(
    stylistAcc.values(),
  )
    .sort((a, b) => b.bookings - a.bookings || Number(b.isAssigned) - Number(a.isAssigned))
    .map((s) => ({
      ...s,
      sharePct:
        totalStylistBookings > 0
          ? Math.round((s.bookings / totalStylistBookings) * 100)
          : 0,
    }));

  const channelSplit: ServiceChannelMetric[] = [
    {
      channel: 'WhatsApp',
      bookings: channelCounts.WhatsApp,
      sharePct:
        totalBookings > 0
          ? Math.round((channelCounts.WhatsApp / totalBookings) * 100)
          : 0,
      colorClass: 'bg-emerald-500',
    },
    {
      channel: 'Walk-In',
      bookings: channelCounts['Walk-In'],
      sharePct:
        totalBookings > 0
          ? Math.round((channelCounts['Walk-In'] / totalBookings) * 100)
          : 0,
      colorClass: 'bg-sky-500',
    },
    {
      channel: 'Quick Book',
      bookings: channelCounts['Quick Book'],
      sharePct:
        totalBookings > 0
          ? Math.round((channelCounts['Quick Book'] / totalBookings) * 100)
          : 0,
      colorClass: 'bg-amber-500',
    },
  ];

  const totalActiveStylists = activeStaff.length;
  const assignedStylistsCount = service.stylistsCount;
  const floorCoveragePct =
    totalActiveStylists > 0
      ? Math.min(100, Math.round((assignedStylistsCount / totalActiveStylists) * 100))
      : 0;

  return {
    totalBookings,
    completedBookings,
    upcomingBookings,
    cancelledBookings,
    totalRevenue,
    completionRatePct,
    assignedStylistsCount,
    totalActiveStylists,
    floorCoveragePct,
    trendSeries: Array.from(trendMap.values()),
    stylistPerformance,
    channelSplit,
    recentBookings: recentBookings.slice(0, 5),
  };
}

export interface ServiceMenuBookingStats {
  countsByServiceId: Record<string, { bookings: number; completedRevenue: number }>;
  topServiceIds: Set<string>;
}

/**
 * Computes per-service booking volume across the menu and marks up to `topLimit`
 * non-zero hero services for "Top Booked" badges on Services & Menu cards.
 */
export function computeServiceBookingStatsMap(
  services: ServiceRecord[],
  allAppointments: RawAnalyticsAppointment[],
  topLimit = 3,
): ServiceMenuBookingStats {
  const countsByServiceId: Record<
    string,
    { bookings: number; completedRevenue: number }
  > = {};

  for (const svc of services) {
    let bookings = 0;
    let completedRevenue = 0;
    for (const appt of allAppointments) {
      const status = String(appt.status || '').toUpperCase();
      if (status === 'CANCELLED' || status === 'REJECTED') continue;
      if (!appointmentMatchesService(appt, svc)) continue;
      bookings += 1;
      if (status === 'COMPLETED') {
        completedRevenue += extractAppointmentRevenue(appt);
      }
    }
    countsByServiceId[svc.id] = { bookings, completedRevenue };
  }

  const ranked = services
    .map((svc) => ({
      id: svc.id,
      ...(countsByServiceId[svc.id] ?? { bookings: 0, completedRevenue: 0 }),
    }))
    .filter((row) => row.bookings > 0)
    .sort(
      (a, b) =>
        b.bookings - a.bookings || b.completedRevenue - a.completedRevenue,
    )
    .slice(0, topLimit);

  return {
    countsByServiceId,
    topServiceIds: new Set(ranked.map((r) => r.id)),
  };
}
