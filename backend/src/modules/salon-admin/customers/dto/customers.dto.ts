import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const CUSTOMER_SEGMENTS = [
  'ALL',
  'VIP',
  'REPEAT',
  'ATTENTION',
  'BLOCKED',
] as const;

export type CustomerSegmentFilter = (typeof CUSTOMER_SEGMENTS)[number];

export const CUSTOMER_SORTS = [
  'HIGHLIGHTED',
  'PRIORITY',
  'FREQUENT',
  'SPEND',
  'RECENT',
  'STRIKES',
] as const;

export type CustomerSortOption = (typeof CUSTOMER_SORTS)[number];

export class GetCustomersQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @IsIn(CUSTOMER_SEGMENTS)
  segment?: CustomerSegmentFilter;

  @IsOptional()
  @IsIn(CUSTOMER_SORTS)
  sort?: CustomerSortOption;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class GetCustomerDetailQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  appointmentsPage?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  appointmentsLimit?: number;
}

export class UpdateCustomerNotesDto {
  @IsString()
  @MaxLength(500)
  notes!: string;
}

export class UpdateCustomerStrikesDto {
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3)
  yearlyNoShowCount!: number;

  @IsOptional()
  @IsBoolean()
  isBookingBlocked?: boolean;
}
