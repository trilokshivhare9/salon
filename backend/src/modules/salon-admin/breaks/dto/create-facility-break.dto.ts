import { IsArray, IsEnum, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { DayOfWeek } from '@prisma/client';

const HH_MM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export class CreateFacilityBreakDto {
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
  @IsEnum(DayOfWeek, { each: true })
  @IsOptional()
  days?: DayOfWeek[];

  @IsEnum(DayOfWeek)
  @IsOptional()
  dayOfWeek?: DayOfWeek;
}
