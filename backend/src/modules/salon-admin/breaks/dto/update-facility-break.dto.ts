import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

const HH_MM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export class UpdateFacilityBreakDto {
  @IsString()
  @IsOptional()
  @MaxLength(100)
  title?: string;

  @IsString()
  @IsOptional()
  @Matches(HH_MM_REGEX, { message: 'startTime must be in HH:mm 24-hour format (e.g. "13:30")' })
  startTime?: string;

  @IsString()
  @IsOptional()
  @Matches(HH_MM_REGEX, { message: 'endTime must be in HH:mm 24-hour format (e.g. "14:30")' })
  endTime?: string;
}
