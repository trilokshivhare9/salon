import type { AuthAdminUser } from '@/lib/auth/session-storage';

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: AuthAdminUser;
}

export interface ForgotPasswordResponse {
  message: string;
  maskedEmail: string;
  expiresInSeconds: number;
}

export interface VerifyResetOtpResponse {
  success?: boolean;
  verified?: boolean;
  valid?: boolean;
  message?: string;
}

export interface ResetPasswordResponse {
  accessToken?: string;
  refreshToken?: string;
  user?: AuthAdminUser;
  message?: string;
}
