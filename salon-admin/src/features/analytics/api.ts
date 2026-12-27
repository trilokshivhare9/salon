import { ENDPOINTS } from '@/config/endpoints';
import { apiRequest } from '@/lib/http/http-client';
import { analyticsOverviewResponseSchema } from '@/features/analytics/schemas';
import type {
  AnalyticsOverviewResponse,
  AnalyticsRange,
} from '@/features/analytics/types';

export const analyticsApi = {
  async getOverview(range: AnalyticsRange): Promise<AnalyticsOverviewResponse> {
    const raw = await apiRequest<unknown>(ENDPOINTS.ANALYTICS.OVERVIEW(range), {
      method: 'GET',
    });
    const parsed = analyticsOverviewResponseSchema.safeParse(raw);
    if (!parsed.success) {
      throw new Error('Unexpected analytics summary format from server.');
    }
    return parsed.data;
  },
};
