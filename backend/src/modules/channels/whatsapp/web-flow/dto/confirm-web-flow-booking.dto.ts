import { ServiceGender } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class ConfirmWebFlowBookingDto {
  @IsString()
  @IsNotEmpty()
  token: string;

  @IsString()
  @IsOptional()
  @MaxLength(120)
  salonSlug?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @IsString({ each: true })
  serviceIds: string[];

  @IsString()
  @IsOptional()
  stylistId?: string;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  @IsNotEmpty()
  date: string;

  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'startTime must be HH:mm (24h)' })
  startTime: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsOptional()
  @MinLength(2, { message: 'Name must be at least 2 characters.' })
  @MaxLength(80)
  customerName?: string;

  @IsIn([ServiceGender.MALE, ServiceGender.FEMALE, ServiceGender.KIDS], {
    message: 'Please select who the booking is for (Men, Women, or Kids).',
  })
  @IsOptional()
  gender?: ServiceGender;
}

