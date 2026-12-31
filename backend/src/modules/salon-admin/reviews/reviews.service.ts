import { Injectable, NotFoundException, Optional, Inject, forwardRef } from '@nestjs/common';
import { FeedbackSentiment, FeedbackStatus } from '@prisma/client';
import { PrismaService } from '../../../database/prisma.service';
import { AppointmentEventsService } from '../appointments/events/appointment-events.service';
import { GetSalonReviewsQueryDto, ResolveReviewDto } from './reviews.dto';

export interface SalonReviewSummary {
  totalReviews: number;
  averageRating: number;
  positiveCount: number;
  neutralCount: number;
  negativeCount: number;
  unresolvedCount: number;
  googleReviewSentCount: number;
}

export interface StylistRatingBreakdown {
  stylistId: string | null;
  stylistName: string;
  reviewCount: number;
  averageRating: number;
  positiveCount: number;
  negativeCount: number;
}

export function formatFeedbackItem(row: any) {
  return {
    id: row.id,
    salonId: row.salonId,
    appointmentId: row.appointmentId,
    stylistId: row.stylistId,
    salonUserId: row.salonUserId,
    rating: row.rating,
    sentiment: row.sentiment,
    reasonTag: row.reasonTag,
    comment: row.comment,
    status: row.status,
    ownerNote: row.ownerNote,
    resolvedAt: row.resolvedAt,
    resolvedByAdminId: row.resolvedByAdminId,
    googleReviewSent: Boolean(row.googleReviewSent),
    serviceName: row.serviceNameSnapshot || row.appointment?.serviceNameSnapshot || 'Service',
    stylistName: row.stylistNameSnapshot || row.stylist?.name || 'Stylist',
    appointmentNumber: row.appointment?.appointmentNumber || null,
    appointmentStartAt: row.appointment?.startAt || null,
    appointmentPrice:
      row.appointment?.price !== undefined && row.appointment?.price !== null
        ? Number(row.appointment.price)
        : null,
    customerName: row.salonUser?.user?.name || 'Client',
    customerPhone: row.salonUser?.user?.phone || '',
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(forwardRef(() => AppointmentEventsService))
    private readonly eventsService?: AppointmentEventsService,
  ) {}

  async getSalonReviews(salonId: string, query: GetSalonReviewsQueryDto) {
    const page = Math.max(1, Number(query?.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(query?.limit) || 20));

    const where: any = { salonId };
    if (query?.sentiment) where.sentiment = query.sentiment;
    if (query?.status) where.status = query.status;
    if (query?.stylistId) where.stylistId = query.stylistId;

    const [allSalonRows, filteredTotal, rows] = await Promise.all([
      this.prisma.appointmentFeedback.findMany({
        where: { salonId },
        select: {
          rating: true,
          sentiment: true,
          status: true,
          googleReviewSent: true,
          stylistId: true,
          stylistNameSnapshot: true,
        },
      }),
      this.prisma.appointmentFeedback.count({ where }),
      this.prisma.appointmentFeedback.findMany({
        where,
        include: {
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

    const summary = this.aggregateSummary(allSalonRows);
    const stylistBreakdown = this.aggregateStylistBreakdown(allSalonRows);
    const totalPages = Math.max(1, Math.ceil(filteredTotal / limit));

    return {
      summary,
      stylistBreakdown,
      reviews: rows.map(formatFeedbackItem),
      meta: {
        total: filteredTotal,
        page,
        limit,
        totalPages,
      },
    };
  }

  async resolveReview(
    salonId: string,
    reviewId: string,
    adminId: string,
    dto: ResolveReviewDto,
  ) {
    const existing = await this.prisma.appointmentFeedback.findFirst({
      where: { id: reviewId, salonId },
    });

    if (!existing) {
      throw new NotFoundException('Review feedback record not found for this salon.');
    }

    const updated = await this.prisma.appointmentFeedback.update({
      where: { id: existing.id },
      data: {
        status: FeedbackStatus.RESOLVED,
        ownerNote: dto?.ownerNote !== undefined ? dto.ownerNote.trim() || null : existing.ownerNote,
        resolvedAt: new Date(),
        resolvedByAdminId: adminId || null,
      },
      include: {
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
    });

    const formatted = formatFeedbackItem(updated);
    this.eventsService?.emitSalonEvent(salonId, 'FEEDBACK_RECEIVED', formatted);
    this.eventsService?.emitSalonEvent(salonId, 'NOTIFICATIONS_UPDATED', {
      type: 'FEEDBACK_RESOLVED',
      feedbackId: updated.id,
    });
    return formatted;
  }

  private aggregateSummary(rows: any[]): SalonReviewSummary {
    const totalReviews = rows.length;
    if (totalReviews === 0) {
      return {
        totalReviews: 0,
        averageRating: 0,
        positiveCount: 0,
        neutralCount: 0,
        negativeCount: 0,
        unresolvedCount: 0,
        googleReviewSentCount: 0,
      };
    }

    let ratingSum = 0;
    let positiveCount = 0;
    let neutralCount = 0;
    let negativeCount = 0;
    let unresolvedCount = 0;
    let googleReviewSentCount = 0;

    for (const r of rows) {
      ratingSum += Number(r.rating || 0);
      if (r.sentiment === FeedbackSentiment.POSITIVE) positiveCount++;
      else if (r.sentiment === FeedbackSentiment.NEUTRAL) neutralCount++;
      else if (r.sentiment === FeedbackSentiment.NEGATIVE) negativeCount++;
      if (r.status === FeedbackStatus.NEEDS_ATTENTION) unresolvedCount++;
      if (r.googleReviewSent) googleReviewSentCount++;
    }

    return {
      totalReviews,
      averageRating: Number((ratingSum / totalReviews).toFixed(2)),
      positiveCount,
      neutralCount,
      negativeCount,
      unresolvedCount,
      googleReviewSentCount,
    };
  }

  private aggregateStylistBreakdown(rows: any[]): StylistRatingBreakdown[] {
    const map = new Map<
      string,
      {
        stylistId: string | null;
        stylistName: string;
        sum: number;
        count: number;
        positiveCount: number;
        negativeCount: number;
      }
    >();

    for (const r of rows) {
      const name = r.stylistNameSnapshot || 'Stylist';
      const key = r.stylistId || `name:${name}`;
      const existing = map.get(key) || {
        stylistId: r.stylistId || null,
        stylistName: name,
        sum: 0,
        count: 0,
        positiveCount: 0,
        negativeCount: 0,
      };
      existing.sum += Number(r.rating || 0);
      existing.count += 1;
      if (r.sentiment === FeedbackSentiment.POSITIVE) existing.positiveCount += 1;
      if (r.sentiment === FeedbackSentiment.NEGATIVE) existing.negativeCount += 1;
      map.set(key, existing);
    }

    return Array.from(map.values())
      .map((entry) => ({
        stylistId: entry.stylistId,
        stylistName: entry.stylistName,
        reviewCount: entry.count,
        averageRating: Number((entry.sum / entry.count).toFixed(2)),
        positiveCount: entry.positiveCount,
        negativeCount: entry.negativeCount,
      }))
      .sort((a, b) => b.reviewCount - a.reviewCount || b.averageRating - a.averageRating);
  }
}
