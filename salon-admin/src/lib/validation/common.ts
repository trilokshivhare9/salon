import { z } from 'zod';

/**
 * Matches backend DTO regex (`RegisterPublicSalonDto.phone`):
 * - 10-digit Indian mobile starting with 6–9
 * - +91 followed by 10 digits starting with 6–9
 * - Other international E.164 format (+country + 9..15 digits)
 */
export const INDIAN_OR_INTL_PHONE_REGEX =
  /^(?:[6-9]\d{9}|\+91[6-9]\d{9}|\+(?!91)[1-9]\d{8,14})$/;

export const STRICT_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;

export const phoneSchema = z
  .string()
  .trim()
  .transform((val) => val.replace(/[\s\-()]/g, ''))
  .refine((val) => INDIAN_OR_INTL_PHONE_REGEX.test(val), {
    message: 'Enter a valid 10-digit Indian mobile starting with 6–9 (or +country code).',
  });

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .refine((val) => STRICT_EMAIL_REGEX.test(val), {
    message: 'Enter a valid email address (e.g. owner@yoursalon.com).',
  })
  .refine((val) => !val.endsWith('.con'), {
    message: 'Email ends with .con — did you mean .com?',
  });

export const otp6Schema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Verification code must be exactly 6 digits.');

export const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long.')
  .max(72, 'Password must not exceed 72 characters.');

export const loginPasswordSchema = z
  .string()
  .min(6, 'Password must be at least 6 characters.');

/**
 * Normalizes phone input as the user types to prevent invalid symbols or >10-digit local spam.
 */
export function sanitizePhoneInput(raw: string): string {
  const hasPlus = raw.trimStart().startsWith('+');
  const digits = raw.replace(/[^\d]/g, '');
  if (hasPlus) {
    return `+${digits.slice(0, digits.startsWith('91') ? 12 : 15)}`;
  }
  return digits.slice(0, 10);
}

export function sanitizeOtpInput(raw: string): string {
  return raw.replace(/[^\d]/g, '').slice(0, 6);
}
