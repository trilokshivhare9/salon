import { z } from 'zod';
import {
  STRICT_EMAIL_REGEX,
  loginPasswordSchema,
  otp6Schema,
  strongPasswordSchema,
} from '@/lib/validation/common';

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(3, 'Enter your registered owner email address.')
    .refine((val) => STRICT_EMAIL_REGEX.test(val), {
      message: 'Please sign in with your registered email address.',
    }),
  password: loginPasswordSchema,
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const lookupMobileSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(3, 'Enter your registered owner email address.')
    .refine((val) => STRICT_EMAIL_REGEX.test(val), {
      message: 'Enter a valid registered email address.',
    }),
});

export type LookupMobileFormValues = z.infer<typeof lookupMobileSchema>;

export const verifyOtpSchema = z.object({
  otp: otp6Schema,
});

export type VerifyOtpFormValues = z.infer<typeof verifyOtpSchema>;

export const resetPasswordSchema = z
  .object({
    newPassword: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please re-enter your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;
