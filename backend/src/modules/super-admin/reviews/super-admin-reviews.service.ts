import { Injectable } from '@nestjs/common';
import { FeedbackSentiment, FeedbackStatus } from '@prisma/client';
import { PrismaService } from '../../../database/prisma.service';
import { formatFeedbackItem } from '../../salon-admin/reviews/reviews.service';

@Injectable()
export class SuperAdminReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  async getPlatformReviews(query?: {
    salonId?: string;
    sentiment?: FeedbackSentiment;
    status?: FeedbackStatus;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, Number(query?.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(query?.limit) || 25));

    const where: any = {};
    if (query?.salonId) where.salonId = query.salonId;
    if (query?.sentiment) where.sentiment = query.sentiment;
    if (query?.status) where.status = query.status;

    const [aggregateAll, unresolvedCount, negativeCount, positiveCount, filteredTotal, rows] =
      await Promise.all([
        this.prisma.appointmentFeedback.aggregate({
          _count: { _all: true },
          _avg: { rating: true },
        }),
        this.prisma.appointmentFeedback.count({
          where: { status: FeedbackStatus.NEEDS_ATTENTION },
        }),
        this.prisma.appointmentFeedback.count({
          where: { sentiment: FeedbackSentiment.NEGATIVE },
        }),
        this.prisma.appointmentFeedback.count({
          where: { sentiment: FeedbackSentiment.POSITIVE },
        }),
        this.prisma.appointmentFeedback.count({ where }),
        this.prisma.appointmentFeedback.findMany({
          where,
          include: {
            salon: {
              select: { id: true, name: true, slug: true, salonCode: true, city: true },
            },
            appointment: {
              select: {
                id: true,
                appointmentNumber: true,
                startAt: true,
                price: true,
                serviceNameSnapshot: true,
              },
            },
            stylist: { select: { id: true, name: true } },
            salonUser: {
              include: {
                user: { select: { id: true, name: true, phone: true } },
              },
            },
          },
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
      ]);

    const totalReviews = aggregateAll._count._all;
    const averageRating =
      totalReviews > 0 && aggregateAll._avg.rating !== null
        ? Number(Number(aggregateAll._avg.rating).toFixed(2))
        : 0;

    return {
      summary: {
        totalReviews,
        averageRating,
        unresolvedCount,
        negativeCount,
        positiveCount,
      },
      reviews: rows.map((r) => ({
        ...formatFeedbackItem(r),
        salonName: r.salon?.name || 'Salon',
        salonSlug: r.salon?.slug || '',
        salonCode: r.salon?.salonCode || null,
        salonCity: r.salon?.city || null,
      })),
      meta: {
        total: filteredTotal,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(filteredTotal / limit)),
      },
    };
  }
}
