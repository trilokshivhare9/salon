import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsString,
  IsEmail,
  IsOptional,
  MinLength,
  MaxLength,
  Matches,
  IsUUID,
  IsBoolean,
  IsIn,
  IsNumber,
} from 'class-validator';

export class CreateSalonPlatformDto {
  @IsNotEmpty({ message: 'Salon business name is required' })
  @IsString()
  @MinLength(3, { message: 'Salon name must be at least 3 characters' })
  @MaxLength(100, { message: 'Salon name must not exceed 100 characters' })
  name: string;

  @IsOptional()
  @IsString()
  slug?: string;

  @IsOptional()
  @IsString()
  logoUrl?: string;

  @IsOptional()
  @IsString()
  @IsIn(['MENS_SALON', 'WOMENS_PARLOUR', 'UNISEX_SALON'], {
    message: 'Category must be MENS_SALON, WOMENS_PARLOUR, or UNISEX_SALON',
  })
  category?: string;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsNotEmpty({ message: 'Owner name is required' })
  @IsString()
  @MinLength(2, { message: 'Owner name must be at least 2 characters' })
  @MaxLength(100, { message: 'Owner name must not exceed 100 characters' })
  ownerName: string;

  @IsNotEmpty({ message: 'Owner email is required' })
  @IsEmail({}, { message: 'Owner email must be a valid email address' })
  email: string;

  @IsNotEmpty({ message: 'Owner password is required' })
  @IsString()
  @MinLength(6, { message: 'Password must be at least 6 characters long' })
  password: string;

  @IsNotEmpty({ message: 'Salon phone number is required' })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/[\s\-()]/g, '') : value))
  @Matches(/^[6-9]\d{9}$|^\+?[1-9]\d{9,14}$/, {
    message: 'Phone number must be a valid 10-digit mobile number or international format (e.g. +917999817743)',
  })
  phone: string;

  @IsNotEmpty({ message: 'City is required' })
  @IsString()
  city: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @Transform(({ value }) => (value !== undefined && value !== null && value !== '' ? Number(value) : undefined))
  @IsNumber({}, { message: 'Latitude must be a valid number' })
  latitude?: number;

  @IsOptional()
  @Transform(({ value }) => (value !== undefined && value !== null && value !== '' ? Number(value) : undefined))
  @IsNumber({}, { message: 'Longitude must be a valid number' })
  longitude?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  googleMapsUrl?: string;

  @IsOptional()
  @IsString()
  @IsIn(['GPS', 'SEARCH', 'MAPS_PIN', 'MANUAL'], { message: 'Invalid location type' })
  locationType?: string;

  @IsOptional()
  @IsString()
  timezone?: string;

  @IsOptional()
  @IsString()
  openTime?: string;

  @IsOptional()
  @IsString()
  closeTime?: string;

  @IsOptional()
  @IsUUID('4', { message: 'Invalid plan ID format' })
  planId?: string;

  @IsOptional()
  @IsString()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') : value,
  )
  @Matches(/^[A-Z0-9]{3,20}$/, {
    message: 'Salon code must be 3-20 uppercase alphanumeric characters (e.g. GLAMO01)',
  })
  salonCode?: string;

  @IsOptional()
  @IsString()
  @IsIn(['SHARED', 'DEDICATED'], { message: 'WhatsApp mode must be SHARED or DEDICATED' })
  whatsappMode?: 'SHARED' | 'DEDICATED';

  @IsOptional()
  @IsString()
  whatsappDisplayPhoneNumber?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{10,20}$/, {
    message: 'Meta WhatsApp Phone Number ID must be numeric (typically 15-17 digits)',
  })
  whatsappPhoneNumberId?: string;

  @IsOptional()
  @IsBoolean()
  seedStarterServices?: boolean;

  @IsOptional()
  schedule?: any[];
}
