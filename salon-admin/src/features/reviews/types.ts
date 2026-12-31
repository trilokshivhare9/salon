export type FeedbackSentiment = 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE';

export type FeedbackReason =
  | 'WAIT_TIME'
  | 'SERVICE_QUALITY'
  | 'STAFF_BEHAVIOR'
  | 'PRICING'
  | 'CLEANLINESS'
  | 'OTHER';

export type FeedbackStatus = 'SUBMITTED' | 'NEEDS_ATTENTION' | 'RESOLVED';

export interface AppointmentFeedbackSummary {
  id: string;
  rating: number;
  sentiment: FeedbackSentiment;
  reasonTag?: FeedbackReason | null;
  comment?: string | null;
  status: FeedbackStatus;
  ownerNote?: string | null;
  resolvedAt?: string | null;
  googleReviewSent?: boolean;
  createdAt?: string | null;
}

export interface SalonReviewItem extends AppointmentFeedbackSummary {
  salonId: string;
  appointmentId: string;
  stylistId?: string | null;
  salonUserId: string;
  serviceName: string;
  stylistName: string;
  appointmentNumber?: string | null;
  appointmentStartAt?: string | null;
  appointmentPrice?: number | null;
  customerName: string;
  customerPhone: string;
  updatedAt?: string | null;
}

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

export interface SalonReviewsResponse {
  summary: SalonReviewSummary;
  stylistBreakdown: StylistRatingBreakdown[];
  reviews: SalonReviewItem[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}
