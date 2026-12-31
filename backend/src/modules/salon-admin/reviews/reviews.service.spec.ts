import { NotFoundException } from '@nestjs/common';
import { FeedbackSentiment, FeedbackStatus } from '@prisma/client';
import { ReviewsService } from './reviews.service';

describe('ReviewsService', () => {
  it('scopes queries strictly to salonId and computes summary & stylist breakdown', async () => {
    const prisma: any = {
      appointmentFeedback: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([
            {
              rating: 5,
              sentiment: FeedbackSentiment.POSITIVE,
              status: FeedbackStatus.SUBMITTED,
              googleReviewSent: true,
              stylistId: 'st-1',
              stylistNameSnapshot: 'Aman',
            },
            {
              rating: 1,
              sentiment: FeedbackSentiment.NEGATIVE,
              status: FeedbackStatus.NEEDS_ATTENTION,
              googleReviewSent: false,
              stylistId: 'st-2',
              stylistNameSnapshot: 'Ravi',
            },
          ])
          .mockResolvedValueOnce([
            {
              id: 'fb-1',
              salonId: 'salon-a',
              appointmentId: 'appt-1',
              stylistId: 'st-1',
              salonUserId: 'su-1',
              rating: 5,
              sentiment: FeedbackSentiment.POSITIVE,
              status: FeedbackStatus.SUBMITTED,
              googleReviewSent: true,
              serviceNameSnapshot: 'Haircut',
              stylistNameSnapshot: 'Aman',
              salonUser: { user: { name: 'Asha', phone: '+919888888888' } },
              appointment: { appointmentNumber: 'APT-01', startAt: new Date(), price: 300 },
              createdAt: new Date(),
            },
          ]),
        count: jest.fn().mockResolvedValue(2),
      },
    };

    const service = new ReviewsService(prisma);
    const result = await service.getSalonReviews('salon-a', {});

    expect(prisma.appointmentFeedback.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { salonId: 'salon-a' } }),
    );
    expect(result.summary).toEqual({
      totalReviews: 2,
      averageRating: 3,
      positiveCount: 1,
      neutralCount: 0,
      negativeCount: 1,
      unresolvedCount: 1,
      googleReviewSentCount: 1,
    });
    expect(result.stylistBreakdown).toHaveLength(2);
    expect(result.reviews[0].customerName).toBe('Asha');
  });

  it('rejects resolving feedback belonging to a different salon', async () => {
    const prisma: any = {
      appointmentFeedback: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
    };
    const service = new ReviewsService(prisma);

    await expect(
      service.resolveReview('salon-b', 'fb-from-salon-a', 'admin-1', { ownerNote: 'fixed' }),
    ).rejects.toThrow(NotFoundException);

    expect(prisma.appointmentFeedback.findFirst).toHaveBeenCalledWith({
      where: { id: 'fb-from-salon-a', salonId: 'salon-b' },
    });
  });

  it('marks feedback RESOLVED and emits live SSE events', async () => {
    const prisma: any = {
      appointmentFeedback: {
        findFirst: jest.fn().mockResolvedValue({ id: 'fb-1', salonId: 'salon-a', ownerNote: null }),
        update: jest.fn().mockResolvedValue({
          id: 'fb-1',
          salonId: 'salon-a',
          appointmentId: 'appt-1',
          stylistId: 'st-1',
          salonUserId: 'su-1',
          rating: 1,
          sentiment: FeedbackSentiment.NEGATIVE,
          status: FeedbackStatus.RESOLVED,
          ownerNote: 'Called client and resolved',
          serviceNameSnapshot: 'Haircut',
          stylistNameSnapshot: 'Aman',
          salonUser: { user: { name: 'Riya', phone: '+919777777777' } },
        }),
      },
    };
    const events: any = { emitSalonEvent: jest.fn() };
    const service = new ReviewsService(prisma, events);

    const updated = await service.resolveReview('salon-a', 'fb-1', 'admin-1', {
      ownerNote: 'Called client and resolved',
    });

    expect(updated.status).toBe(FeedbackStatus.RESOLVED);
    expect(events.emitSalonEvent).toHaveBeenCalledWith(
      'salon-a',
      'FEEDBACK_RECEIVED',
      expect.objectContaining({ id: 'fb-1', status: FeedbackStatus.RESOLVED }),
    );
  });
});
