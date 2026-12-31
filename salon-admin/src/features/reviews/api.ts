import { ENDPOINTS } from '@/config/endpoints';
import { apiRequest } from '@/lib/http/http-client';
import type {
  FeedbackSentiment,
  FeedbackStatus,
  SalonReviewItem,
  SalonReviewsResponse,
} from '@/features/reviews/types';

export const reviewsApi = {
  list(params?: {
    sentiment?: FeedbackSentiment;
    status?: FeedbackStatus;
    stylistId?: string;
    page?: number;
    limit?: number;
  }): Promise<SalonReviewsResponse> {
    return apiRequest<SalonReviewsResponse>(ENDPOINTS.REVIEWS.LIST(params), {
      method: 'GET',
    });
  },

  resolve(reviewId: string, ownerNote?: string): Promise<SalonReviewItem> {
    return apiRequest<SalonReviewItem>(ENDPOINTS.REVIEWS.RESOLVE(reviewId), {
      method: 'PATCH',
      body: { ownerNote },
    });
  },
};
