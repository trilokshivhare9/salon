import { describe, expect, it } from 'vitest';
import {
  emailSchema,
  otp6Schema,
  phoneSchema,
  sanitizeOtpInput,
  sanitizePhoneInput,
  strongPasswordSchema,
} from '@/lib/validation/common';
import { loginSchema } from '@/features/auth/schemas';

describe('shared validation rules (backend DTO parity)', () => {
  it('accepts valid 10-digit Indian numbers and +91 format', () => {
    expect(phoneSchema.safeParse('9876543210').success).toBe(true);
    expect(phoneSchema.safeParse('+919876543210').success).toBe(true);
    expect(phoneSchema.safeParse('98765 43210').data).toBe('9876543210');
  });

  it('rejects Indian numbers starting below 6 or excessive digits', () => {
    expect(phoneSchema.safeParse('5675657567567575757').success).toBe(false);
    expect(phoneSchema.safeParse('5876543210').success).toBe(false);
    expect(phoneSchema.safeParse('+911234567890').success).toBe(false);
  });

  it('sanitizes phone input cleanly during typing', () => {
    expect(sanitizePhoneInput('5675657567567575757')).toBe('5675657567');
    expect(sanitizePhoneInput('+91 98765-43210')).toBe('+919876543210');
    expect(sanitizePhoneInput('98ab76cd543210')).toBe('9876543210');
  });

  it('validates strict email format and .con typos', () => {
    expect(emailSchema.safeParse('Owner@Salon.com').data).toBe('owner@salon.com');
    expect(emailSchema.safeParse('owner@salon.con').success).toBe(false);
    expect(emailSchema.safeParse('bad-email').success).toBe(false);
  });

  it('validates 6-digit OTP and password length rules', () => {
    expect(otp6Schema.safeParse('123456').success).toBe(true);
    expect(otp6Schema.safeParse('12345').success).toBe(false);
    expect(sanitizeOtpInput('a1b2c3d4e5f67')).toBe('123456');
    expect(strongPasswordSchema.safeParse('1234567').success).toBe(false);
    expect(strongPasswordSchema.safeParse('Secret123!').success).toBe(true);
  });

  it('accepts valid email only inside loginSchema', () => {
    expect(
      loginSchema.safeParse({ identifier: 'owner@salon.com', password: 'secret' }).success,
    ).toBe(true);
    expect(
      loginSchema.safeParse({ identifier: '9876543210', password: 'secret' }).success,
    ).toBe(false);
    expect(
      loginSchema.safeParse({ identifier: '12345', password: 'secret' }).success,
    ).toBe(false);
  });
});
