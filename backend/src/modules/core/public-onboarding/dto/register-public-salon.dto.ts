import { DayOfWeek } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

const VALID_DAYS: DayOfWeek[] = [
  DayOfWeek.SUNDAY,
  DayOfWeek.MONDAY,
  DayOfWeek.TUESDAY,
  DayOfWeek.WEDNESDAY,
  DayOfWeek.THURSDAY,
  DayOfWeek.FRIDAY,
  DayOfWeek.SATURDAY,
];

const VALID_CLOSED_DAYS = ['NONE', ...VALID_DAYS] as const;

export class RegisterSalonDayScheduleDto {
  @IsIn(VALID_DAYS)
  dayOfWeek: DayOfWeek;

  @IsBoolean()
  isClosed: boolean;

  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'startTime must be HH:mm (24h).' })
  startTime?: string;

  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'endTime must be HH:mm (24h).' })
  endTime?: string;
}

export class RegisterSalonBreakDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty({ message: 'Break title is required.' })
  @IsString()
  @MaxLength(100)
  title: string;

  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'Break start time must be HH:mm (24h).' })
  startTime: string;

  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'Break end time must be HH:mm (24h).' })
  endTime: string;

  @IsOptional()
  @IsArray()
  @IsIn(VALID_DAYS, { each: true })
  days?: DayOfWeek[];
}

export class RegisterPublicSalonDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty({ message: 'Salon business name is required.' })
  @IsString()
  @MinLength(3, { message: 'Salon name must be at least 3 characters.' })
  @MaxLength(100, { message: 'Salon name must not exceed 100 characters.' })
  name: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty({ message: 'City is required.' })
  @IsString()
  @MinLength(2, { message: 'City must be at least 2 characters.' })
  @MaxLength(80)
  city: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @MaxLength(250)
  address?: string;

  @IsOptional()
  @Transform(({ value }) =>
    value !== undefined && value !== null && value !== '' ? Number(value) : undefined,
  )
  @IsNumber({}, { message: 'Latitude must be a valid number.' })
  @Min(-90)
  @Max(90)
  latitude?: number;

  @IsOptional()
  @Transform(({ value }) =>
    value !== undefined && value !== null && value !== '' ? Number(value) : undefined,
  )
  @IsNumber({}, { message: 'Longitude must be a valid number.' })
  @Min(-180)
  @Max(180)
  longitude?: number;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @MaxLength(500)
  googleMapsUrl?: string;

  @IsOptional()
  @IsString()
  @IsIn(['GPS', 'MAPS_PIN', 'MANUAL'], { message: 'Invalid location type.' })
  locationType?: string;

  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'Opening time must be HH:mm (24h).' })
  openTime?: string;

  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'Closing time must be HH:mm (24h).' })
  closeTime?: string;

  @IsOptional()
  @IsIn(VALID_CLOSED_DAYS, { message: 'Invalid weekly closed day selection.' })
  closedDay?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @ValidateNested({ each: true })
  @Type(() => RegisterSalonDayScheduleDto)
  schedule?: RegisterSalonDayScheduleDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => RegisterSalonBreakDto)
  breaks?: RegisterSalonBreakDto[];

  @IsOptional()
  @IsString()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') : value,
  )
  @Matches(/^[A-Z0-9]{3,20}$/, {
    message: 'Salon code must be 3-20 uppercase letters or numbers.',
  })
  salonCode?: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty({ message: 'Owner name is required.' })
  @IsString()
  @MinLength(2, { message: 'Owner name must be at least 2 characters.' })
  @MaxLength(100)
  ownerName: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/[\s\-()]/g, '') : value))
  @IsNotEmpty({ message: 'WhatsApp / mobile number is required.' })
  @IsString()
  @Matches(/^(?:[6-9]\d{9}|\+91[6-9]\d{9}|\+(?!91)[1-9]\d{8,14})$/, {
    message:
      'Enter a valid 10-digit mobile number starting with 6–9 (or +country code format).',
  })
  phone: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsNotEmpty({ message: 'Owner email is required.' })
  @IsEmail({}, { message: 'Please enter a valid email address.' })
  @MaxLength(160)
  email: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty({ message: 'Please verify your owner email via OTP before registering.' })
  @IsString()
  @MaxLength(128)
  emailVerificationToken: string;

  @IsNotEmpty({ message: 'Password is required.' })
  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters long.' })
  @MaxLength(72, { message: 'Password must not exceed 72 characters.' })
  @Matches(/^\S(?:.*\S)?$/, { message: 'Password cannot start or end with spaces.' })
  @Matches(/(?=.*[A-Za-z])(?=.*\d)/, {
    message: 'Password must include at least 1 letter and 1 number.',
  })
  password: string;

  // Anti-bot honeypot field (kept hidden and blank in browser)
  @IsOptional()
  @IsString()
  @MaxLength(200)
  website?: string;
}
