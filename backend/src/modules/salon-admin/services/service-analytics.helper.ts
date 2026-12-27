import { Injectable, NotFoundException } from '@nestjs/common';
import { ServiceStatus, StylistStatus } from '@prisma/client';
import { PrismaService } from '../../../database/prisma.service';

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

export interface ServiceSummaryBucket {
  bookings: number;
  completedRevenue: number;
}

export interface ServiceTrendPointDto {
  key: string;
  label: string;
  fullLabel: string;
  bookings: number;
  completedBookings: number;
  activeBookings: number;
  revenue: number;
}

export interface ServiceStylistMetricDto {
  id: string;
  name: string;
  bookings: number;
  revenue: number;
  sharePct: number;
  isAssigned: boolean;
}

export interface ServiceChannelMetricDto {
  channel: 'WhatsApp' | 'Walk-In' | 'Quick Book';
  bookings: number;
  sharePct: number;
}

export interface ServiceRecentBookingDto {
  id: string;
  appointmentNumber: string;
  clientName: string;
  stylistName: string;
  startAt: string;
  status: string;
  source: string;
  linePrice: number;
  visitTotalPrice: number;
  lineCount: number;
}

export interface ServiceDetailInsightsDto {
  totalBookings: number;
  completedBookings: number;
  activeBookings: number;
  cancelledBookings: number;
  totalRevenue: number;
  completionRatePct: number;
  assignedStylistsCount: number;
  totalActiveStylists: number;
  floorCoveragePct: number;
  trendSeries: ServiceTrendPointDto[];
  stylistPerformance: ServiceStylistMetricDto[];
  channelSplit: ServiceChannelMetricDto[];
  recentBookings: ServiceRecentBookingDto[];
}

function monthKey(dt: Date): string {
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

function extractMatchingLineMetrics(
  appt: {
    serviceId?: string | null;
    price?: unknown;
    services?: Array<{ serviceId?: string | null; price?: unknown }>;
  },
  targetServiceId: string,
): { matched: boolean; linePrice: number; lineCount: number } {
  const lines = Array.isArray(appt.services) ? appt.services : [];
  if (lines.length > 0) {
    const matchingLines = lines.filter((l) => l.serviceId === targetServiceId);
    if (matchingLines.length > 0) {
      const linePrice = matchingLines.reduce(
        (sum, l) => sum + (Number(l.price ?? 0) || 0),
        0,
      );
      return {
        matched: true,
        linePrice: Math.round(linePrice),
        lineCount: matchingLines.length,
      };
    }
    // Check legacy top-level fallback only if appointment service rows lack target
    if (appt.serviceId === targetServiceId) {
      return {
        matched: true,
        linePrice: Math.round(Number(appt.price ?? 0) || 0),
        lineCount: 1,
      };
    }
    return { matched: false, linePrice: 0, lineCount: 0 };
  }

  if (appt.serviceId === targetServiceId) {
    return {
      matched: true,
      linePrice: Math.round(Number(appt.price ?? 0) || 0),
      lineCount: 1,
    };
  }
  return { matched: false, linePrice: 0, lineCount: 0 };
}

@Injectable()
export class ServiceAnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getServicesSummary(salonId: string): Promise<{
    countsByServiceId: Record<string, ServiceSummaryBucket>;
    topServiceIds: string[];
  }> {
    const [services, appointments] = await Promise.all([
      this.prisma.service.findMany({
        where: { salonId },
        select: { id: true, status: true },
      }),
      this.prisma.appointment.findMany({
        where: {
          salonId,
          status: { notIn: ['CANCELLED', 'REJECTED'] },
        },
        select: {
          id: true,
          status: true,
          serviceId: true,
          price: true,
          services: {
            select: { serviceId: true, price: true },
          },
        },
      }),
    ]);

    const countsByServiceId: Record<string, ServiceSummaryBucket> = {};
    const activeServiceIds = new Set<string>();
    for (const svc of services) {
      countsByServiceId[svc.id] = { bookings: 0, completedRevenue: 0 };
      if (svc.status === ServiceStatus.ACTIVE) {
        activeServiceIds.add(svc.id);
      }
    }

    for (const appt of appointments) {
      const isCompleted = String(appt.status).toUpperCase() === 'COMPLETED';
      const lines = Array.isArray(appt.services) ? appt.services : [];

      if (lines.length > 0) {
        const seenServicesInAppt = new Set<string>();
        for (const line of lines) {
          if (!line.serviceId || !countsByServiceId[line.serviceId]) continue;
          if (!seenServicesInAppt.has(line.serviceId)) {
            countsByServiceId[line.serviceId].bookings += 1;
            seenServicesInAppt.add(line.serviceId);
          }
          if (isCompleted) {
            countsByServiceId[line.serviceId].completedRevenue += Math.round(
              Number(line.price ?? 0) || 0,
            );
          }
        }
      } else if (appt.serviceId && countsByServiceId[appt.serviceId]) {
        countsByServiceId[appt.serviceId].bookings += 1;
        if (isCompleted) {
          countsByServiceId[appt.serviceId].completedRevenue += Math.round(
            Number(appt.price ?? 0) || 0,
          );
        }
      }
    }

    const topServiceIds = Object.entries(countsByServiceId)
      .filter(([id, stat]) => activeServiceIds.has(id) && stat.bookings > 0)
      .sort(
        (a, b) =>
          b[1].bookings - a[1].bookings ||
          b[1].completedRevenue - a[1].completedRevenue,
      )
      .slice(0, 3)
      .map(([id]) => id);

    return { countsByServiceId, topServiceIds };
  }

  async getServiceInsights(
    salonId: string,
    serviceId: string,
    months = 6,
    now = new Date(),
  ): Promise<ServiceDetailInsightsDto> {
    const safeMonths = Math.min(24, Math.max(1, Number(months) || 6));

    const [service, activeStaff, matchedAppointments] = await Promise.all([
      this.prisma.service.findFirst({
        where: { id: serviceId, salonId },
        include: {
          stylists: { select: { stylistId: true } },
        },
      }),
      this.prisma.stylist.findMany({
        where: { salonId, status: StylistStatus.ACTIVE },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.appointment.findMany({
        where: {
          salonId,
          OR: [
            { serviceId },
            { services: { some: { serviceId } } },
          ],
        },
        include: {
          salonUser: {
            include: { user: { select: { name: true } } },
          },
          stylist: { select: { id: true, name: true } },
          services: {
            select: { serviceId: true, price: true },
          },
        },
        orderBy: { startAt: 'desc' },
      }),
    ]);

    if (!service) {
      throw new NotFoundException('Service not found.');
    }

    const assignedIds = new Set(service.stylists.map((s) => s.stylistId));
    const stylistAcc = new Map<
      string,
      {
        id: string;
        name: string;
        bookings: number;
        revenue: number;
        isAssigned: boolean;
      }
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

    const trendMap = new Map<string, ServiceTrendPointDto>();
    for (let i = safeMonths - 1; i >= 0; i--) {
      const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = monthKey(dt);
      trendMap.set(key, {
        key,
        label: SHORT_MONTHS[dt.getMonth()],
        fullLabel: `${SHORT_MONTHS[dt.getMonth()]} ${dt.getFullYear()}`,
        bookings: 0,
        completedBookings: 0,
        activeBookings: 0,
        revenue: 0,
      });
    }

    let completedBookings = 0;
    let activeBookings = 0;
    let cancelledBookings = 0;
    let totalRevenue = 0;

    const channelCounts: Record<'WhatsApp' | 'Walk-In' | 'Quick Book', number> = {
      WhatsApp: 0,
      'Walk-In': 0,
      'Quick Book': 0,
    };

    const recentBookings: ServiceRecentBookingDto[] = [];

    for (const appt of matchedAppointments) {
      const { matched, linePrice, lineCount } = extractMatchingLineMetrics(
        appt,
        serviceId,
      );
      if (!matched) continue;

      const status = String(appt.status || '').toUpperCase();
      const isCancelled = status === 'CANCELLED' || status === 'REJECTED';
      const isCompleted = status === 'COMPLETED';
      const effectiveLinePrice =
        linePrice > 0 ? linePrice : Math.round(Number(service.price || 0));

      recentBookings.push({
        id: appt.id,
        appointmentNumber: appt.appointmentNumber,
        clientName: appt.salonUser?.user?.name || 'Guest',
        stylistName: appt.stylist?.name || 'Assigned Stylist',
        startAt: appt.startAt.toISOString(),
        status,
        source: String(appt.source || 'WHATSAPP').toUpperCase(),
        linePrice: effectiveLinePrice,
        visitTotalPrice: Math.round(Number(appt.price || effectiveLinePrice)),
        lineCount: Math.max(1, lineCount),
      });

      if (isCancelled) {
        cancelledBookings += 1;
        continue;
      }

      if (isCompleted) {
        completedBookings += 1;
        totalRevenue += effectiveLinePrice;
      } else {
        activeBookings += 1;
      }

      const rawSrc = String(appt.source || 'WHATSAPP').toUpperCase();
      const channel: 'WhatsApp' | 'Walk-In' | 'Quick Book' =
        rawSrc === 'WALK_IN'
          ? 'Walk-In'
          : rawSrc === 'QUICK_BOOK'
            ? 'Quick Book'
            : 'WhatsApp';
      channelCounts[channel] += 1;

      const bucket = trendMap.get(monthKey(appt.startAt));
      if (bucket) {
        bucket.bookings += 1;
        if (isCompleted) {
          bucket.completedBookings += 1;
          bucket.revenue += effectiveLinePrice;
        } else {
          bucket.activeBookings += 1;
        }
      }

      if (appt.stylist?.id) {
        const cur = stylistAcc.get(appt.stylist.id) || {
          id: appt.stylist.id,
          name: appt.stylist.name || 'Stylist',
          bookings: 0,
          revenue: 0,
          isAssigned: assignedIds.has(appt.stylist.id),
        };
        cur.bookings += 1;
        if (isCompleted) {
          cur.revenue += effectiveLinePrice;
        }
        stylistAcc.set(appt.stylist.id, cur);
      }
    }

    const totalBookings = completedBookings + activeBookings;
    const closedDenom = completedBookings + cancelledBookings;
    const completionRatePct =
      closedDenom > 0 ? Math.round((completedBookings / closedDenom) * 100) : 100;

    const totalStylistBookings = Array.from(stylistAcc.values()).reduce(
      (sum, s) => sum + s.bookings,
      0,
    );

    const stylistPerformance: ServiceStylistMetricDto[] = Array.from(
      stylistAcc.values(),
    )
      .sort(
        (a, b) =>
          b.bookings - a.bookings || Number(b.isAssigned) - Number(a.isAssigned),
      )
      .map((s) => ({
        ...s,
        sharePct:
          totalStylistBookings > 0
            ? Math.round((s.bookings / totalStylistBookings) * 100)
            : 0,
      }));

    const channelSplit: ServiceChannelMetricDto[] = [
      {
        channel: 'WhatsApp',
        bookings: channelCounts.WhatsApp,
        sharePct:
          totalBookings > 0
            ? Math.round((channelCounts.WhatsApp / totalBookings) * 100)
            : 0,
      },
      {
        channel: 'Walk-In',
        bookings: channelCounts['Walk-In'],
        sharePct:
          totalBookings > 0
            ? Math.round((channelCounts['Walk-In'] / totalBookings) * 100)
            : 0,
      },
      {
        channel: 'Quick Book',
        bookings: channelCounts['Quick Book'],
        sharePct:
          totalBookings > 0
            ? Math.round((channelCounts['Quick Book'] / totalBookings) * 100)
            : 0,
      },
    ];

    const totalActiveStylists = activeStaff.length;
    const assignedStylistsCount = service.stylists.length;
    const floorCoveragePct =
      totalActiveStylists > 0
        ? Math.min(
            100,
            Math.round((assignedStylistsCount / totalActiveStylists) * 100),
          )
        : 0;

    return {
      totalBookings,
      completedBookings,
      activeBookings,
      cancelledBookings,
      totalRevenue,
      completionRatePct,
      assignedStylistsCount,
      totalActiveStylists,
      floorCoveragePct,
      trendSeries: Array.from(trendMap.values()),
      stylistPerformance,
      channelSplit,
      recentBookings: recentBookings.slice(0, 10),
    };
  }
}
