export type ApiErrorCode = 'HTTP_ERROR' | 'NETWORK_ERROR' | 'TIMEOUT' | 'ABORTED';

export class ApiError extends Error {
  public readonly status: number;
  public readonly payload: unknown;
  public readonly code: ApiErrorCode;

  constructor(
    message: string,
    status = 500,
    payload: unknown = null,
    code: ApiErrorCode = 'HTTP_ERROR',
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload;
    this.code = code;
  }

  get isAuthError(): boolean {
    return this.status === 401 || this.status === 403;
  }

  get isNetworkError(): boolean {
    return this.code === 'NETWORK_ERROR' || this.code === 'TIMEOUT';
  }
}

export function isAuthStatusError(err: unknown): boolean {
  return err instanceof ApiError && err.isAuthError;
}

export function isTransientNetworkError(err: unknown): boolean {
  return err instanceof ApiError && (err.isNetworkError || err.status >= 500);
}

export function extractApiErrorMessage(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const record = payload as Record<string, unknown>;
  if (Array.isArray(record.message) && record.message.length > 0) {
    return String(record.message[0]);
  }
  if (typeof record.message === 'string' && record.message.trim()) {
    return record.message;
  }
  if (typeof record.error === 'string' && record.error.trim()) {
    return record.error;
  }
  return fallback;
}
