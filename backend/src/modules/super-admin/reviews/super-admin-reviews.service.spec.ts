import { FeedbackSentiment, FeedbackStatus } from '@prisma/client';
import { SuperAdminReviewsService } from './super-admin-reviews.service';

describe('SuperAdminReviewsService', () => {
  it('returns cross-salon quality summary and formatted review rows', async () => {
    const prisma: any = {
      appointmentFeedback: {
        aggregate: jest.fn().mockResolvedValue({
          _count: { _all: 4 },
          _avg: { rating: 4.25 },
        }),
        count: jest
          .fn()
          .mockResolvedValueOnce(1) // unresolved
          .mockResolvedValueOnce(1) // negative
          .mockResolvedValueOnce(3) // positive
          .mockResolvedValueOnce(4), // filtered total
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'fb-9',
            salonId: 'salon-2',
            appointmentId: 'appt-9',
            stylistId: 'st-9',
            salonUserId: 'su-9',
            rating: 1,
            sentiment: FeedbackSentiment.NEGATIVE,
            status: FeedbackStatus.NEEDS_ATTENTION,
            comment: 'Long delay',
            serviceNameSnapshot: 'Hair Spa',
            stylistNameSnapshot: 'Karan',
            salon: { id: 'salon-2', name: 'Glow Studio', slug: 'glow', salonCode: 'GLOW', city: 'Indore' },
            salonUser: { user: { name: 'Meera', phone: '+919666666666' } },
          },
        ]),
      },
    };

    const service = new SuperAdminReviewsService(prisma);
    const res = await service.getPlatformReviews({});

    expect(res.summary).toEqual({
      totalReviews: 4,
      averageRating: 4.25,
      unresolvedCount: 1,
      negativeCount: 1,
      positiveCount: 3,
    });
    expect(res.reviews[0]).toEqual(
      expect.objectContaining({
        salonName: 'Glow Studio',
        salonCode: 'GLOW',
        customerName: 'Meera',
        comment: 'Long delay',
      }),
    );
  });
});
