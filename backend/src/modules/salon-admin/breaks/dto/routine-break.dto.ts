import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { DayOfWeek } from '@prisma/client';

const HH_MM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export class UpdateRoutineBreakDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  title: string;

  @IsString()
  @IsNotEmpty()
  @Matches(HH_MM_REGEX, { message: 'startTime must be in HH:mm 24-hour format (e.g. "13:30")' })
  startTime: string;

  @IsString()
  @IsNotEmpty()
  @Matches(HH_MM_REGEX, { message: 'endTime must be in HH:mm 24-hour format (e.g. "14:30")' })
  endTime: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsEnum(DayOfWeek, { each: true })
  days: DayOfWeek[];

  @IsBoolean()
  @IsOptional()
  autoReschedule?: boolean;

  @IsOptional()
  breakIds?: Record<string, string>;

  @IsString()
  @IsOptional()
  @Matches(HH_MM_REGEX, { message: 'originalStartTime must be in HH:mm 24-hour format' })
  originalStartTime?: string;

  @IsString()
  @IsOptional()
  @Matches(HH_MM_REGEX, { message: 'originalEndTime must be in HH:mm 24-hour format' })
  originalEndTime?: string;

  @IsString()
  @IsOptional()
  salonBreakId?: string;
}

export class DeleteRoutineBreakDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsNotEmpty()
  startTime: string;

  @IsString()
  @IsNotEmpty()
  endTime: string;

  @IsArray()
  @IsEnum(DayOfWeek, { each: true })
  @IsOptional()
  days?: DayOfWeek[];

  @IsOptional()
  breakIds?: Record<string, string>;

  @IsString()
  @IsOptional()
  salonBreakId?: string;
}

export class ResetRoutineBreakDto {
  @IsString()
  @IsOptional()
  salonBreakId?: string;

  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  startTime?: string;

  @IsString()
  @IsOptional()
  endTime?: string;

  @IsOptional()
  breakIds?: Record<string, string>;
}

