import { ENDPOINTS } from '@/config/endpoints';
import type { AuthAdminUser } from '@/lib/auth/session-storage';
import { apiRequest } from '@/lib/http/http-client';
import type {
  ForgotPasswordResponse,
  LoginResponse,
  ResetPasswordResponse,
  VerifyResetOtpResponse,
} from '@/features/auth/types';

export const authApi = {
  login(identifier: string, password: string): Promise<LoginResponse> {
    return apiRequest<LoginResponse>(ENDPOINTS.AUTH.LOGIN, {
      method: 'POST',
      skipAuth: true,
      body: { email: identifier.trim(), password },
    });
  },

  logout(refreshToken: string | null): Promise<void> {
    if (!refreshToken) return Promise.resolve();
    return apiRequest<void>(ENDPOINTS.AUTH.LOGOUT, {
      method: 'POST',
      skipAuth: true,
      body: { refreshToken },
    });
  },

  logoutAll(): Promise<{ success?: boolean; message?: string }> {
    return apiRequest<{ success?: boolean; message?: string }>(
      ENDPOINTS.AUTH.LOGOUT_ALL,
      {
        method: 'POST',
        body: {},
      },
    );
  },

  getMe(): Promise<AuthAdminUser> {
    return apiRequest<AuthAdminUser>(ENDPOINTS.AUTH.ME, { method: 'GET' });
  },

  requestPasswordResetOtp(identifier: string): Promise<ForgotPasswordResponse> {
    return apiRequest<ForgotPasswordResponse>(ENDPOINTS.AUTH.FORGOT_PASSWORD, {
      method: 'POST',
      skipAuth: true,
      body: { identifier: identifier.trim() },
    });
  },

  verifyResetOtp(identifier: string, otp: string): Promise<VerifyResetOtpResponse> {
    return apiRequest<VerifyResetOtpResponse>(ENDPOINTS.AUTH.VERIFY_RESET_OTP, {
      method: 'POST',
      skipAuth: true,
      body: { identifier: identifier.trim(), otp: otp.trim() },
    });
  },

  resetPasswordWithOtp(params: {
    identifier: string;
    otp: string;
    newPassword: string;
  }): Promise<ResetPasswordResponse> {
    return apiRequest<ResetPasswordResponse>(ENDPOINTS.AUTH.RESET_PASSWORD_OTP, {
      method: 'POST',
      skipAuth: true,
      body: params,
    });
  },
};
