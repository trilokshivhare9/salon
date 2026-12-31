import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { FeedbackSentiment, FeedbackStatus } from '@prisma/client';

export class GetSalonReviewsQueryDto {
  @IsOptional()
  @IsEnum(FeedbackSentiment)
  sentiment?: FeedbackSentiment;

  @IsOptional()
  @IsEnum(FeedbackStatus)
  status?: FeedbackStatus;

  @IsOptional()
  @IsString()
  stylistId?: string;

  @IsOptional()
  page?: number;

  @IsOptional()
  limit?: number;
}

export class ResolveReviewDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  ownerNote?: string;
}
