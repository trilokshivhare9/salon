import { IsIn, IsOptional } from 'class-validator';

export const ANALYTICS_RANGES = ['7d', '30d', '6m', '12m', 'all'] as const;
export type AnalyticsRangeDto = (typeof ANALYTICS_RANGES)[number];

export class GetAnalyticsQueryDto {
  @IsOptional()
  @IsIn(ANALYTICS_RANGES, {
    message: 'range must be one of: 7d, 30d, 6m, 12m, all',
  })
  range?: AnalyticsRangeDto;
}
