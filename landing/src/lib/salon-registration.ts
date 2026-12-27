import { SITE_CONFIG } from '@/config/site';
import type {
  CheckSalonCodeResult,
  ConfirmRegistrationOtpResult,
  RegisterSalonPayload,
  RegisterSalonResult,
  SendRegistrationOtpResult,
} from '@/types/site';

async function postPublicSalonJson<T>(
  path: string,
  payload: Record<string, unknown>,
  fallbackError: string,
): Promise<T> {
  const endpoint = `${SITE_CONFIG.apiBaseUrl.replace(/\/+$/, '')}${path}`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });

  let body: {
    data?: T;
    message?: string | string[];
    error?: string;
  } | null = null;

  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const rawMsg = Array.isArray(body?.message)
      ? body.message.join(' • ')
      : body?.message || body?.error || `${fallbackError} (${response.status}).`;
    throw new Error(rawMsg);
  }

  if (body?.data) {
    return body.data;
  }

  throw new Error('Unexpected response from server.');
}

export function sendRegistrationEmailOtp(params: {
  email: string;
  ownerName?: string;
  website?: string;
}): Promise<SendRegistrationOtpResult> {
  return postPublicSalonJson<SendRegistrationOtpResult>(
    '/public/salons/verify-email/send',
    params,
    'Could not send email verification code',
  );
}

export function confirmRegistrationEmailOtp(params: {
  email: string;
  otp: string;
}): Promise<ConfirmRegistrationOtpResult> {
  return postPublicSalonJson<ConfirmRegistrationOtpResult>(
    '/public/salons/verify-email/confirm',
    params,
    'Invalid or expired verification code',
  );
}

export function registerSalonAccount(
  payload: RegisterSalonPayload,
): Promise<RegisterSalonResult> {
  return postPublicSalonJson<RegisterSalonResult>(
    '/public/salons/register',
    payload as unknown as Record<string, unknown>,
    'Registration failed',
  );
}

export async function checkSalonCodeAvailability(
  code: string,
  signal?: AbortSignal,
): Promise<CheckSalonCodeResult> {
  const endpoint = `${SITE_CONFIG.apiBaseUrl.replace(/\/+$/, '')}/public/salons/check-code?code=${encodeURIComponent(code)}`;
  const res = await fetch(endpoint, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  const body = (await res.json().catch(() => null)) as {
    data?: CheckSalonCodeResult;
    message?: string;
  } | null;

  if (!res.ok || !body?.data) {
    throw new Error(body?.message || 'Unable to verify Salon Code availability.');
  }

  return body.data;
}
