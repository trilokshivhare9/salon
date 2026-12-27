import { Injectable, NotFoundException } from '@nestjs/common';
import { AppointmentStatus } from '@prisma/client';
import { DateTime } from 'luxon';
import { PrismaService } from '../../../database/prisma.service';
import { TimeUtility } from '../../../common/utils/time.utility';
import {
  aggregateSalonAnalytics,
  type AnalyticsOverviewResponse,
  resolveRangeStartDateTime,
} from './analytics.aggregator';
import type { AnalyticsRangeDto } from './dto/get-analytics-query.dto';

const ACTIVE_PIPELINE_STATUSES: AppointmentStatus[] = [
  AppointmentStatus.PENDING_ACCEPTANCE,
  AppointmentStatus.BOOKED,
  AppointmentStatus.CONFIRMED,
  AppointmentStatus.ON_THE_WAY,
  AppointmentStatus.CHECKED_IN,
  AppointmentStatus.SEATED_IN_CHAIR,
  AppointmentStatus.PENDING_RESCHEDULE,
];

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Computes earnings, breakdown, and loyalty analytics scoped strictly to a salon
   * in exact salon timezone without exposing raw full-table appointment records.
   */
  async getAnalyticsOverview(
    salonId: string,
    range: AnalyticsRangeDto = '6m',
  ): Promise<AnalyticsOverviewResponse> {
    const salon = await this.prisma.salon.findUnique({
      where: { id: salonId },
      select: { id: true, timezone: true },
    });
    if (!salon) {
      throw new NotFoundException('Salon not found.');
    }

    const timezone = salon.timezone || TimeUtility.DEFAULT_TIMEZONE;
    const nowInZone = DateTime.now().setZone(timezone);
    const rangeStart = resolveRangeStartDateTime(range, nowInZone);
    const rangeEnd = nowInZone.endOf('day');
    const todayStart = nowInZone.startOf('day').toJSDate();

    const [completedAppointments, periodCancelledCount, activePipelineAgg] =
      await Promise.all([
        this.prisma.appointment.findMany({
          where: {
            salonId,
            status: AppointmentStatus.COMPLETED,
          },
          select: {
            id: true,
            startAt: true,
            price: true,
            source: true,
            bookingType: true,
            serviceNameSnapshot: true,
            stylistId: true,
            salonUserId: true,
            stylist: {
              select: { id: true, name: true },
            },
            salonUser: {
              select: {
                id: true,
                user: { select: { name: true } },
              },
            },
            services: {
              select: {
                serviceNameSnapshot: true,
                price: true,
              },
              orderBy: { orderIndex: 'asc' },
            },
          },
          orderBy: { startAt: 'asc' },
        }),

        this.prisma.appointment.count({
          where: {
            salonId,
            status: {
              in: [AppointmentStatus.CANCELLED, AppointmentStatus.REJECTED],
            },
            ...(rangeStart
              ? {
                  startAt: {
                    gte: rangeStart.toJSDate(),
                    lte: rangeEnd.toJSDate(),
                  },
                }
              : {}),
          },
        }),

        this.prisma.appointment.aggregate({
          where: {
            salonId,
            status: { in: ACTIVE_PIPELINE_STATUSES },
            startAt: { gte: todayStart },
          },
          _count: { id: true },
          _sum: { price: true },
        }),
      ]);

    const activePipelineCount = activePipelineAgg?._count?.id ?? 0;
    const activePipelineRevenue = Number(activePipelineAgg?._sum?.price ?? 0) || 0;

    return aggregateSalonAnalytics({
      completedAppointments,
      periodCancelledCount,
      activePipelineCount,
      activePipelineRevenue,
      range,
      timezone,
      now: nowInZone.toJSDate(),
    });
  }
}
