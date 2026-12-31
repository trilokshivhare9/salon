import { Injectable, NotFoundException } from '@nestjs/common';
import {
  AdminRole,
  AppointmentStatus,
  CancelledBy,
  ErrorStatus,
  FeedbackStatus,
  NotificationStatus,
  SalonStatus,
  ServiceStatus,
  StylistStatus,
  WhatsAppMessageDirection,
  WhatsAppMessageStatus,
} from '@prisma/client';
import { DateTime } from 'luxon';
import { PrismaService } from '../../../database/prisma.service';
import { TimeUtility } from '../../../common/utils/time.utility';
import { SalonsService } from './salons.service';
import { WhatsAppService } from '../../channels/whatsapp/whatsapp.service';

export interface PlatformDiagnosticInsight {
  severity: 'critical' | 'warning' | 'healthy';
  code: string;
  title: string;
  detail: string;
  recommendation: string;
}

@Injectable()
export class SalonsPlatformAnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly salonsService: SalonsService,
    private readonly whatsAppService: WhatsAppService,
  ) {}

  private normalizeDays(input?: number): number {
    const n = Number(input);
    if (n === 7 || n === 14 || n === 30 || n === 90) return n;
    return 14;
  }

  /**
   * Enriched Super Admin overview across all tenant salons with batched aggregations.
   */
  async getAllSalonsOverview() {
    const baseOverview = await this.salonsService.getAllSalonsForPlatformAdmin();
    const salons = baseOverview.salons || [];
    const salonIds = salons.map((s: any) => s.id);

    if (salonIds.length === 0) {
      return {
        stats: {
          ...baseOverview.stats,
          totalCustomers: 0,
          appointmentsLast7d: 0,
          completionRatePct: 0,
          failedWhatsapp7d: 0,
          unresolvedErrors: 0,
        },
        salons: [],
      };
    }

    const sevenDaysAgo = DateTime.now().minus({ days: 7 }).toJSDate();

    const [
      allTimeApptGroups,
      recent7dApptGroups,
      failedWa7dGroups,
      workingHoursGroups,
      unresolvedErrorGroups,
      feedbackAllGroups,
      feedbackUnresolvedGroups,
    ] = await Promise.all([
      this.prisma.appointment.groupBy({
        by: ['salonId', 'status'],
        where: { salonId: { in: salonIds } },
        _count: { _all: true },
      }),
      this.prisma.appointment.groupBy({
        by: ['salonId'],
        where: { salonId: { in: salonIds }, createdAt: { gte: sevenDaysAgo } },
        _count: { _all: true },
      }),
      this.prisma.whatsAppLog.groupBy({
        by: ['salonId'],
        where: {
          salonId: { in: salonIds },
          status: WhatsAppMessageStatus.FAILED,
          createdAt: { gte: sevenDaysAgo },
        },
        _count: { _all: true },
      }),
      this.prisma.salonWorkingHours.groupBy({
        by: ['salonId'],
        where: { salonId: { in: salonIds }, isClosed: false },
        _count: { _all: true },
      }),
      this.prisma.errorLog.groupBy({
        by: ['salonId'],
        where: { status: ErrorStatus.UNRESOLVED },
        _count: { _all: true },
      }),
      this.prisma.appointmentFeedback.groupBy({
        by: ['salonId'],
        where: { salonId: { in: salonIds } },
        _count: { _all: true },
        _avg: { rating: true },
      }),
      this.prisma.appointmentFeedback.groupBy({
        by: ['salonId'],
        where: { salonId: { in: salonIds }, status: FeedbackStatus.NEEDS_ATTENTION },
        _count: { _all: true },
      }),
    ]);

    const recent7dMap = new Map<string, number>(
      recent7dApptGroups.map((r) => [r.salonId, r._count._all]),
    );
    const failedWaMap = new Map<string, number>(
      failedWa7dGroups.filter((r) => Boolean(r.salonId)).map((r) => [r.salonId as string, r._count._all]),
    );
    const workingHoursMap = new Map<string, number>(
      workingHoursGroups.map((r) => [r.salonId, r._count._all]),
    );
    const errorBySalonMap = new Map<string, number>();
    let totalUnresolvedErrors = 0;
    for (const row of unresolvedErrorGroups) {
      totalUnresolvedErrors += row._count._all;
      if (row.salonId) {
        errorBySalonMap.set(row.salonId, row._count._all);
      }
    }

    const feedbackBySalonMap = new Map<string, { count: number; avgRating: number | null }>();
    let totalReviewsCount = 0;
    for (const row of feedbackAllGroups) {
      totalReviewsCount += row._count._all;
      feedbackBySalonMap.set(row.salonId, {
        count: row._count._all,
        avgRating:
          row._count._all > 0 && row._avg?.rating !== null
            ? Number(Number(row._avg.rating).toFixed(2))
            : null,
      });
    }

    const unresolvedReviewsMap = new Map<string, number>();
    let unresolvedReviewsCount = 0;
    for (const row of feedbackUnresolvedGroups) {
      unresolvedReviewsCount += row._count._all;
      unresolvedReviewsMap.set(row.salonId, row._count._all);
    }

    const apptSummaryMap = new Map<string, { completed: number; cancelled: number }>();
    for (const row of allTimeApptGroups) {
      const cur = apptSummaryMap.get(row.salonId) || { completed: 0, cancelled: 0 };
      const count = row._count._all;
      if (row.status === AppointmentStatus.COMPLETED) {
        cur.completed += count;
      } else if (
        row.status === AppointmentStatus.CANCELLED ||
        row.status === AppointmentStatus.REJECTED
      ) {
        cur.cancelled += count;
      }
      apptSummaryMap.set(row.salonId, cur);
    }

    let totalCustomers = 0;
    let appointmentsLast7d = 0;
    let totalCompletedAllTime = 0;
    let failedWhatsapp7d = 0;

    const enrichedSalons = salons.map((s: any) => {
      const staffCount = s._count?.stylists ?? 0;
      const serviceCount = s._count?.services ?? 0;
      const customersCount = s._count?.salonUsers ?? 0;
      const openDaysCount = workingHoursMap.get(s.id) ?? 0;
      const appts7d = recent7dMap.get(s.id) ?? 0;
      const waFailed = failedWaMap.get(s.id) ?? 0;
      const unresolvedErrors = errorBySalonMap.get(s.id) ?? 0;
      const feedbackStat = feedbackBySalonMap.get(s.id) || { count: 0, avgRating: null };
      const unresolvedIssuesCount = unresolvedReviewsMap.get(s.id) ?? 0;
      const summary = apptSummaryMap.get(s.id) || { completed: 0, cancelled: 0 };
      const totalAppts = s._count?.appointments ?? 0;

      totalCustomers += customersCount;
      appointmentsLast7d += appts7d;
      totalCompletedAllTime += summary.completed;
      failedWhatsapp7d += waFailed;

      const needsSetup = staffCount === 0 || serviceCount === 0 || openDaysCount === 0;
      const cancelRatePct = totalAppts > 0 ? Math.round((summary.cancelled / totalAppts) * 100) : 0;
      const completionRatePct = totalAppts > 0 ? Math.round((summary.completed / totalAppts) * 100) : 0;

      let healthBadge: 'HEALTHY' | 'NEEDS_SETUP' | 'IDLE_7D' | 'ATTENTION' = 'HEALTHY';
      if (needsSetup) {
        healthBadge = 'NEEDS_SETUP';
      } else if (waFailed > 0 || unresolvedErrors > 0 || (totalAppts >= 5 && cancelRatePct >= 25)) {
        healthBadge = 'ATTENTION';
      } else if (s.status === SalonStatus.ACTIVE && appts7d === 0) {
        healthBadge = 'IDLE_7D';
      }

      return {
        ...s,
        metrics: {
          customersCount,
          appointmentsAllTime: totalAppts,
          appointments7d: appts7d,
          completedCount: summary.completed,
          cancelledCount: summary.cancelled,
          completionRatePct,
          cancelRatePct,
          failedWhatsapp7d: waFailed,
          unresolvedErrors,
          reviewCount: feedbackStat.count,
          avgRating: feedbackStat.avgRating,
          unresolvedIssuesCount,
          openDaysCount,
          needsSetup,
          healthBadge,
        },
      };
    });

    const overallTotalAppts = baseOverview.stats?.totalAppointments || 0;
    const completionRatePct =
      overallTotalAppts > 0 ? Math.round((totalCompletedAllTime / overallTotalAppts) * 100) : 0;

    return {
      stats: {
        ...baseOverview.stats,
        totalCustomers,
        appointmentsLast7d,
        completionRatePct,
        failedWhatsapp7d,
        unresolvedErrors: totalUnresolvedErrors,
        totalReviewsCount,
        unresolvedReviewsCount,
      },
      salons: enrichedSalons,
    };
  }

  /**
   * Deep-dive per-salon analytics, daily/hourly charts, customers, services, staff & operational diagnostics.
   */
  async getSalonDetailedAnalytics(salonId: string, daysInput?: number) {
    const days = this.normalizeDays(daysInput);

    const salon = await this.prisma.salon.findUnique({
      where: { id: salonId },
      include: {
        admins: {
          where: { role: AdminRole.SALON_OWNER },
          select: { id: true, name: true, email: true, phone: true, createdAt: true },
        },
        whatsappAccount: {
          select: {
            id: true,
            mode: true,
            phoneNumberId: true,
            displayPhoneNumber: true,
            isActive: true,
          },
        },
        workingHours: {
          orderBy: { dayOfWeek: 'asc' },
        },
        services: {
          where: { status: ServiceStatus.ACTIVE },
          select: { id: true, name: true, durationMinutes: true },
        },
        stylists: {
          where: { status: StylistStatus.ACTIVE },
          include: {
            _count: { select: { services: true } },
          },
          orderBy: { name: 'asc' },
        },
        _count: {
          select: {
            salonUsers: true,
            appointments: true,
            services: true,
            stylists: true,
            serviceCategories: true,
          },
        },
      },
    });

    if (!salon) {
      throw new NotFoundException(`Salon ${salonId} not found.`);
    }

    const tz = salon.timezone || TimeUtility.DEFAULT_TIMEZONE;
    const nowDt = DateTime.now().setZone(tz);
    const startDt = nowDt.startOf('day').minus({ days: days - 1 });
    const periodStart = startDt.toJSDate();

    const waUrlInfo = await this.whatsAppService.buildSalonWhatsAppBookingUrl(salon).catch(() => ({
      mode: salon.whatsappAccount?.mode || 'SHARED',
      whatsappBookingUrl: null,
      displayPhoneNumber: null,
    }));

    const [
      periodAppointments,
      allTimeStatusGroups,
      newCustomersInPeriod,
      blockedCustomersCount,
      customerVisitGroups,
      topCustomersRaw,
      whatsappStatsRaw,
      recentWhatsappFailures,
      notificationStatsRaw,
      topServiceGroupsRaw,
      recentAppointments,
      recentErrorLogs,
    ] = await Promise.all([
      this.prisma.appointment.findMany({
        where: { salonId, startAt: { gte: periodStart } },
        select: {
          id: true,
          status: true,
          source: true,
          cancelledBy: true,
          startAt: true,
          stylistId: true,
          serviceNameSnapshot: true,
        },
        orderBy: { startAt: 'asc' },
      }),
      this.prisma.appointment.groupBy({
        by: ['status', 'cancelledBy'],
        where: { salonId },
        _count: { _all: true },
      }),
      this.prisma.salonUser.count({
        where: { salonId, createdAt: { gte: periodStart } },
      }),
      this.prisma.salonUser.count({
        where: {
          salonId,
          OR: [{ isBookingBlocked: true }, { yearlyNoShowCount: { gte: 3 } }],
        },
      }),
      this.prisma.appointment.groupBy({
        by: ['salonUserId'],
        where: {
          salonId,
          status: { notIn: [AppointmentStatus.CANCELLED, AppointmentStatus.REJECTED] },
        },
        _count: { _all: true },
      }),
      this.prisma.salonUser.findMany({
        where: { salonId },
        include: {
          user: { select: { name: true, phone: true } },
          _count: { select: { appointments: true } },
          appointments: {
            take: 1,
            orderBy: { startAt: 'desc' },
            select: { startAt: true, status: true },
          },
        },
        orderBy: [{ appointments: { _count: 'desc' } }, { createdAt: 'desc' }],
        take: 25,
      }),
      this.prisma.whatsAppLog.groupBy({
        by: ['direction', 'status'],
        where: { salonId, createdAt: { gte: periodStart } },
        _count: { _all: true },
      }),
      this.prisma.whatsAppLog.findMany({
        where: { salonId, status: WhatsAppMessageStatus.FAILED },
        orderBy: { createdAt: 'desc' },
        take: 15,
        select: {
          id: true,
          phone: true,
          errorCode: true,
          errorMessage: true,
          messageText: true,
          createdAt: true,
        },
      }),
      this.prisma.notification.groupBy({
        by: ['status'],
        where: { salonId, createdAt: { gte: periodStart } },
        _count: { _all: true },
      }),
      this.prisma.appointmentService.groupBy({
        by: ['serviceNameSnapshot'],
        where: {
          salonId,
          appointment: {
            startAt: { gte: periodStart },
            status: { notIn: [AppointmentStatus.CANCELLED, AppointmentStatus.REJECTED] },
          },
        },
        _count: { _all: true },
      }),
      this.prisma.appointment.findMany({
        where: { salonId },
        include: {
          salonUser: { include: { user: { select: { name: true, phone: true } } } },
          stylist: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      this.prisma.errorLog.findMany({
        where: { salonId },
        orderBy: { lastSeenAt: 'desc' },
        take: 10,
        select: {
          id: true,
          status: true,
          severity: true,
          errorType: true,
          message: true,
          endpoint: true,
          statusCode: true,
          occurrenceCount: true,
          lastSeenAt: true,
        },
      }),
    ]);

    // Build daily zero-filled buckets in salon timezone (operational telemetry only, no earnings)
    const dailyMap = new Map<
      string,
      { date: string; label: string; total: number; completed: number; cancelled: number }
    >();
    for (let i = 0; i < days; i++) {
      const d = startDt.plus({ days: i });
      const iso = d.toISODate()!;
      dailyMap.set(iso, {
        date: iso,
        label: d.toFormat('dd LLL'),
        total: 0,
        completed: 0,
        cancelled: 0,
      });
    }

    const hourlyCounts = Array.from({ length: 24 }, (_, h) => ({
      hour: h,
      label: DateTime.fromObject({ hour: h, minute: 0 }).toFormat('h a'),
      count: 0,
    }));

    const sourceCounts = new Map<string, number>();
    const stylistCounts = new Map<string, { total: number; completed: number; cancelled: number }>();
    const fallbackServiceMap = new Map<string, { name: string; count: number }>();

    let periodBookings = 0;
    let periodCompleted = 0;
    let periodCancelledByCustomer = 0;
    let periodCancelledBySalon = 0;
    let periodCancelledBySystem = 0;

    for (const appt of periodAppointments) {
      periodBookings += 1;
      const dt = DateTime.fromJSDate(appt.startAt).setZone(tz);
      const dayKey = dt.toISODate();
      const bucket = dayKey ? dailyMap.get(dayKey) : undefined;
      if (bucket) bucket.total += 1;

      if (dt.hour >= 0 && dt.hour < 24) {
        hourlyCounts[dt.hour].count += 1;
      }

      const src = appt.source || 'WHATSAPP';
      sourceCounts.set(src, (sourceCounts.get(src) || 0) + 1);

      const stStat = stylistCounts.get(appt.stylistId) || { total: 0, completed: 0, cancelled: 0 };
      stStat.total += 1;

      if (appt.status === AppointmentStatus.COMPLETED) {
        periodCompleted += 1;
        if (bucket) bucket.completed += 1;
        stStat.completed += 1;
      } else if (
        appt.status === AppointmentStatus.CANCELLED ||
        appt.status === AppointmentStatus.REJECTED
      ) {
        if (bucket) bucket.cancelled += 1;
        stStat.cancelled += 1;
        if (appt.cancelledBy === CancelledBy.USER) periodCancelledByCustomer += 1;
        else if (appt.cancelledBy === CancelledBy.SALON) periodCancelledBySalon += 1;
        else if (appt.cancelledBy === CancelledBy.SYSTEM) periodCancelledBySystem += 1;
      }

      stylistCounts.set(appt.stylistId, stStat);

      if (
        appt.status !== AppointmentStatus.CANCELLED &&
        appt.status !== AppointmentStatus.REJECTED &&
        appt.serviceNameSnapshot
      ) {
        const curSvc = fallbackServiceMap.get(appt.serviceNameSnapshot) || {
          name: appt.serviceNameSnapshot,
          count: 0,
        };
        curSvc.count += 1;
        fallbackServiceMap.set(appt.serviceNameSnapshot, curSvc);
      }
    }

    // All-time aggregate KPIs
    let allTimeCompleted = 0;
    let allTimeCancelledTotal = 0;
    for (const row of allTimeStatusGroups) {
      const cnt = row._count._all;
      if (row.status === AppointmentStatus.COMPLETED) {
        allTimeCompleted += cnt;
      } else if (
        row.status === AppointmentStatus.CANCELLED ||
        row.status === AppointmentStatus.REJECTED
      ) {
        allTimeCancelledTotal += cnt;
      }
    }

    const totalCustomers = salon._count.salonUsers;
    const repeatCustomers = customerVisitGroups.filter((g) => g._count._all >= 2).length;
    const repeatRatePct = totalCustomers > 0 ? Math.round((repeatCustomers / totalCustomers) * 100) : 0;

    const totalPeriodCancelled =
      periodCancelledByCustomer + periodCancelledBySalon + periodCancelledBySystem;
    const noShowRatePct =
      periodBookings > 0
        ? Math.round((periodCancelledBySystem / periodBookings) * 100)
        : 0;
    const cancelRatePct =
      periodBookings > 0 ? Math.round((totalPeriodCancelled / periodBookings) * 100) : 0;
    const completionRatePct =
      periodBookings > 0 ? Math.round((periodCompleted / periodBookings) * 100) : 0;

    let whatsappInbound = 0;
    let whatsappOutbound = 0;
    let whatsappFailed = 0;
    for (const row of whatsappStatsRaw) {
      const cnt = row._count._all;
      if (row.direction === WhatsAppMessageDirection.INBOUND) {
        whatsappInbound += cnt;
      } else if (row.direction === WhatsAppMessageDirection.OUTBOUND) {
        whatsappOutbound += cnt;
        if (row.status === WhatsAppMessageStatus.FAILED) whatsappFailed += cnt;
      }
    }
    const whatsappDeliveryRatePct =
      whatsappOutbound > 0
        ? Math.round(((whatsappOutbound - whatsappFailed) / whatsappOutbound) * 100)
        : 100;

    let notifSent = 0;
    let notifFailed = 0;
    for (const row of notificationStatsRaw) {
      if (row.status === NotificationStatus.SENT) notifSent += row._count._all;
      else if (row.status === NotificationStatus.FAILED) notifFailed += row._count._all;
    }
    const notifTotal = notifSent + notifFailed;
    const notificationSuccessRate = notifTotal > 0 ? Math.round((notifSent / notifTotal) * 100) : 100;

    const rawTopServices =
      topServiceGroupsRaw.length > 0
        ? topServiceGroupsRaw.map((r) => ({
            name: r.serviceNameSnapshot,
            count: r._count._all,
          }))
        : Array.from(fallbackServiceMap.values());

    const totalServiceHits = rawTopServices.reduce((sum, s) => sum + s.count, 0);
    const topServices = rawTopServices
      .sort((a, b) => b.count - a.count)
      .slice(0, 8)
      .map((s) => ({
        name: s.name,
        count: s.count,
        sharePct: totalServiceHits > 0 ? Math.round((s.count / totalServiceHits) * 100) : 0,
      }));

    const stylistPerformance = salon.stylists.map((st) => {
      const stStat = stylistCounts.get(st.id) || { total: 0, completed: 0, cancelled: 0 };
      return {
        id: st.id,
        name: st.name,
        assignedServicesCount: st._count?.services ?? 0,
        bookings: stStat.total,
        completed: stStat.completed,
        cancelled: stStat.cancelled,
        completionRatePct: stStat.total > 0 ? Math.round((stStat.completed / stStat.total) * 100) : 0,
      };
    });

    const sourceBreakdown = Array.from(sourceCounts.entries())
      .map(([source, count]) => ({
        source,
        count,
        pct: periodBookings > 0 ? Math.round((count / periodBookings) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);

    // Filter hourly view cleanly to active salon hours (8 AM - 10 PM plus any non-zero outlier hours)
    const hourlyDistribution = hourlyCounts.filter((h) => (h.hour >= 8 && h.hour <= 22) || h.count > 0);

    const openWorkingDays = salon.workingHours.filter((w) => !w.isClosed).length;
    const insights = this.buildInsights({
      salon,
      openWorkingDays,
      periodBookings,
      totalPeriodCancelled,
      cancelRatePct,
      noShowRatePct,
      whatsappFailed,
      recentWhatsappFailures,
      unresolvedErrorCount: recentErrorLogs.filter((e) => e.status === ErrorStatus.UNRESOLVED).length,
      stylistPerformance,
      days,
    });

    return {
      periodDays: days,
      salon: {
        id: salon.id,
        name: salon.name,
        slug: salon.slug,
        salonCode: salon.salonCode,
        status: salon.status,
        phone: salon.phone,
        email: salon.email,
        city: salon.city,
        address: salon.address,
        timezone: tz,
        createdAt: salon.createdAt,
        owner: salon.admins[0] || null,
        whatsappMode: waUrlInfo.mode,
        whatsappBookingUrl: waUrlInfo.whatsappBookingUrl,
        whatsappDisplayPhoneNumber:
          waUrlInfo.displayPhoneNumber || salon.whatsappAccount?.displayPhoneNumber || null,
        whatsappPhoneNumberId: salon.whatsappAccount?.phoneNumberId || null,
        activeServicesCount: salon.services.length,
        activeStylistsCount: salon.stylists.length,
        openWorkingDays,
      },
      kpis: {
        totalCustomers,
        newCustomersInPeriod,
        repeatCustomers,
        repeatRatePct,
        blockedCustomersCount,
        totalBookingsAllTime: salon._count.appointments,
        allTimeCompleted,
        allTimeCancelledTotal,
        periodBookings,
        periodCompleted,
        completionRatePct,
        periodCancelledByCustomer,
        periodCancelledBySalon,
        periodCancelledBySystem,
        totalPeriodCancelled,
        cancelRatePct,
        noShowRatePct,
        whatsappInbound,
        whatsappOutbound,
        whatsappFailed,
        whatsappDeliveryRatePct,
        notificationSuccessRate,
      },
      charts: {
        dailyTrend: Array.from(dailyMap.values()),
        sourceBreakdown,
        hourlyDistribution,
      },
      insights,
      topServices,
      stylistPerformance,
      customers: topCustomersRaw.map((cu) => ({
        id: cu.id,
        name: cu.user?.name || 'WhatsApp Client',
        phone: cu.user?.phone || '',
        totalVisits: cu._count?.appointments ?? 0,
        yearlyNoShowCount: cu.yearlyNoShowCount,
        isBookingBlocked: cu.isBookingBlocked || cu.yearlyNoShowCount >= 3,
        lastAppointmentAt: cu.appointments[0]?.startAt || null,
        lastAppointmentStatus: cu.appointments[0]?.status || null,
        joinedAt: cu.createdAt,
      })),
      recentAppointments: recentAppointments.map((a) => ({
        id: a.id,
        appointmentNumber: a.appointmentNumber,
        customerName: a.salonUser?.user?.name || 'Client',
        customerPhone: a.salonUser?.user?.phone || '',
        serviceName: a.serviceNameSnapshot,
        stylistName: a.stylist?.name || 'Staff',
        status: a.status,
        source: a.source,
        startAt: a.startAt,
      })),
      recentWhatsappFailures,
      recentErrorLogs,
    };
  }

  private buildInsights(ctx: {
    salon: any;
    openWorkingDays: number;
    periodBookings: number;
    totalPeriodCancelled: number;
    cancelRatePct: number;
    noShowRatePct: number;
    whatsappFailed: number;
    recentWhatsappFailures: any[];
    unresolvedErrorCount: number;
    stylistPerformance: Array<{ name: string; assignedServicesCount: number; bookings: number }>;
    days: number;
  }): PlatformDiagnosticInsight[] {
    const insights: PlatformDiagnosticInsight[] = [];

    if (ctx.salon._count.services === 0 || ctx.salon._count.stylists === 0 || ctx.openWorkingDays === 0) {
      const missing: string[] = [];
      if (ctx.salon._count.services === 0) missing.push('services');
      if (ctx.salon._count.stylists === 0) missing.push('stylists');
      if (ctx.openWorkingDays === 0) missing.push('working hours');
      insights.push({
        severity: 'critical',
        code: 'INCOMPLETE_SETUP',
        title: `Onboarding Incomplete (Missing ${missing.join(', ')})`,
        detail: 'Customers cannot book WhatsApp or web slots until catalog and schedule are configured.',
        recommendation: 'Call the salon owner or upload their rate card via Menu Scanner in their admin portal.',
      });
    }

    if (ctx.whatsappFailed > 0) {
      const latestErr = ctx.recentWhatsappFailures[0]?.errorMessage || 'Meta Graph API rejection';
      insights.push({
        severity: 'critical',
        code: 'WHATSAPP_FAILURES',
        title: `${ctx.whatsappFailed} WhatsApp Message Failure(s) in Last ${ctx.days}d`,
        detail: `Latest error: ${String(latestErr).slice(0, 140)}`,
        recommendation: 'Check Meta token validity, billing balance, or template approval under WhatsApp Logs below.',
      });
    }

    if (ctx.unresolvedErrorCount > 0) {
      insights.push({
        severity: 'warning',
        code: 'SYSTEM_ERRORS',
        title: `${ctx.unresolvedErrorCount} Unresolved API Error(s) Linked to This Salon`,
        detail: 'Backend exceptions were recorded during requests scoped to this tenant.',
        recommendation: 'Inspect Error Logs below or in the System Error Logs Hub tab.',
      });
    }

    if (ctx.periodBookings >= 5 && ctx.cancelRatePct >= 25) {
      insights.push({
        severity: 'warning',
        code: 'HIGH_CANCELLATION',
        title: `High Cancellation / Auto-Cutoff Rate (${ctx.cancelRatePct}%)`,
        detail: `${ctx.totalPeriodCancelled} of ${ctx.periodBookings} bookings did not complete (${ctx.noShowRatePct}% system auto-cutoffs).`,
        recommendation: 'Verify 2-hour WhatsApp reminders are delivering and review buffer / advance booking settings.',
      });
    }

    if (ctx.salon.status === SalonStatus.ACTIVE && ctx.periodBookings === 0 && ctx.salon._count.services > 0) {
      insights.push({
        severity: 'warning',
        code: 'IDLE_SALON',
        title: `Zero Bookings in Last ${ctx.days} Days`,
        detail: 'Salon is ACTIVE with services configured, but no bookings arrived in this window.',
        recommendation: 'Confirm their QR standee / link is placed at the desk and owner tested a sample booking.',
      });
    }

    const unassignedStaff = ctx.stylistPerformance.filter((st) => st.assignedServicesCount === 0);
    if (unassignedStaff.length > 0) {
      insights.push({
        severity: 'warning',
        code: 'UNASSIGNED_STYLIST',
        title: `${unassignedStaff.length} Stylist(s) Have 0 Assigned Services`,
        detail: `Affected: ${unassignedStaff.map((s) => s.name).join(', ')}.`,
        recommendation: 'Assign services to those stylists so WhatsApp slots include their chair availability.',
      });
    }

    if (insights.length === 0) {
      insights.push({
        severity: 'healthy',
        code: 'OPERATIONAL_HEALTHY',
        title: 'Tenant Running Smoothly',
        detail: 'Catalog, schedule, and WhatsApp delivery show no blockers or unusual cancellation spikes.',
        recommendation: 'Focus on increasing repeat visits and QR code walk-in adoption.',
      });
    }

    return insights;
  }
}
