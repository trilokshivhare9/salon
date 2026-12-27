import { ENV } from '@/config/env';
import { ENDPOINTS } from '@/config/endpoints';
import { sessionStore } from '@/lib/auth/session-storage';
import { ApiError, extractApiErrorMessage } from '@/lib/http/api-error';
import { getRealtimeClientId } from '@/lib/realtime/client-id';

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  skipAuth?: boolean;
  skipRefreshRetry?: boolean;
  timeoutMs?: number;
  skipDedupe?: boolean;
}

const DEFAULT_TIMEOUT_MS = 15_000;
const REFRESH_EXPIRY_BUFFER_MS = 60_000;

const inFlightGets = new Map<string, Promise<unknown>>();
const inFlightMutations = new Map<string, Promise<unknown>>();
let refreshPromise: Promise<string | null> | null = null;

function unwrapEnvelope<T>(json: unknown): T {
  if (json && typeof json === 'object' && 'data' in json) {
    const wrapped = json as { data?: T; meta?: unknown };
    if (wrapped.data !== undefined) {
      if (wrapped.meta !== undefined) {
        return { data: wrapped.data, meta: wrapped.meta } as T;
      }
      return wrapped.data;
    }
  }
  return json as T;
}

function buildRequestSignal(
  callerSignal: AbortSignal | null | undefined,
  timeoutMs: number,
): { signal?: AbortSignal; didTimeout: () => boolean; cleanup: () => void } {
  if (typeof AbortController === 'undefined') {
    return { signal: callerSignal ?? undefined, didTimeout: () => false, cleanup: () => {} };
  }

  const controller = new AbortController();
  let timedOut = false;

  const onCallerAbort = () => {
    controller.abort();
  };

  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort();
    } else {
      callerSignal.addEventListener('abort', onCallerAbort, { once: true });
    }
  }

  const timer =
    timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : null;

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      if (timer) clearTimeout(timer);
      callerSignal?.removeEventListener('abort', onCallerAbort);
    },
  };
}

/**
 * Resets internal HTTP request pools (used on logout and unit tests).
 */
export function resetHttpClientState() {
  inFlightGets.clear();
  inFlightMutations.clear();
  refreshPromise = null;
}

/**
 * Single-flight refresh token mutex so concurrent requests rotate refresh tokens only once.
 * Distinguishes terminal 401/403 revocations (which clear the session) from transient network/5xx errors.
 */
async function refreshAccessTokenSingleFlight(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;

  const refreshToken = sessionStore.getRefreshToken();
  if (!refreshToken) {
    sessionStore.clear(true);
    return null;
  }

  refreshPromise = (async () => {
    const { signal, didTimeout, cleanup } = buildRequestSignal(undefined, DEFAULT_TIMEOUT_MS);
    try {
      const response = await fetch(`${ENV.apiBaseUrl}${ENDPOINTS.AUTH.REFRESH}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
        signal,
      });

      const json: unknown = await response.json().catch(() => null);
      if (response.status === 401 || response.status === 403) {
        sessionStore.clear(true);
        return null;
      }

      if (!response.ok) {
        throw new ApiError(
          extractApiErrorMessage(json, `Session refresh failed (${response.status})`),
          response.status,
          json,
        );
      }

      const data = unwrapEnvelope<{
        accessToken?: string;
        refreshToken?: string;
      }>(json);

      if (!data?.accessToken) {
        sessionStore.clear(true);
        return null;
      }

      sessionStore.setAccessToken(data.accessToken);
      if (data.refreshToken) {
        sessionStore.setRefreshToken(data.refreshToken);
      }
      return data.accessToken;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw new ApiError(
        didTimeout()
          ? 'Session check timed out. Retrying when connection stabilizes.'
          : 'Network error while verifying session.',
        didTimeout() ? 408 : 0,
        null,
        didTimeout() ? 'TIMEOUT' : 'NETWORK_ERROR',
      );
    } finally {
      cleanup();
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

/**
 * Proactively refreshes an expiring or missing access JWT when a valid refresh token exists.
 * Used before protected API calls and when browser tabs wake up after idle/sleep.
 */
export async function ensureFreshSessionToken(bufferMs = REFRESH_EXPIRY_BUFFER_MS): Promise<string | null> {
  const accessToken = sessionStore.getAccessToken();
  const hasRefresh = Boolean(sessionStore.getRefreshToken());

  if (!hasRefresh) return accessToken;
  if (!accessToken || sessionStore.isAccessTokenExpiringSoon(bufferMs)) {
    return refreshAccessTokenSingleFlight();
  }
  return accessToken;
}

async function executeRequest<T>(
  endpoint: string,
  options: RequestOptions,
  allowRetryOn401: boolean,
): Promise<T> {
  const isAuthPublicFlow =
    endpoint.startsWith(ENDPOINTS.AUTH.LOGIN) ||
    endpoint.startsWith(ENDPOINTS.AUTH.REFRESH);

  if (!options.skipAuth && !isAuthPublicFlow) {
    try {
      await ensureFreshSessionToken(REFRESH_EXPIRY_BUFFER_MS);
    } catch (err) {
      // If an un-expired access token still exists and refresh only failed transiently, proceed with it
      if (!sessionStore.getAccessToken()) {
        throw err;
      }
    }
  }

  const url = `${ENV.apiBaseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
  const headers = new Headers(options.headers);
  const hasJsonBody = options.body !== undefined && !(options.body instanceof FormData);

  if (hasJsonBody && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (!options.skipAuth) {
    const token = sessionStore.getAccessToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    if ((options.method || 'GET').toUpperCase() !== 'GET') {
      headers.set('x-client-id', getRealtimeClientId());
    }
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const { signal, didTimeout, cleanup } = buildRequestSignal(options.signal, timeoutMs);

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      signal,
      headers,
      body:
        options.body === undefined
          ? undefined
          : options.body instanceof FormData
            ? options.body
            : JSON.stringify(options.body),
    });
  } catch (err) {
    cleanup();
    if (didTimeout()) {
      throw new ApiError(
        'Request timed out. Please check your connection and try again.',
        408,
        null,
        'TIMEOUT',
      );
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError('Request was cancelled.', 0, null, 'ABORTED');
    }
    throw new ApiError(
      'Unable to reach StyleSlot server. Check your internet connection.',
      0,
      null,
      'NETWORK_ERROR',
    );
  }
  cleanup();

  if (
    response.status === 401 &&
    allowRetryOn401 &&
    !options.skipAuth &&
    !options.skipRefreshRetry &&
    !isAuthPublicFlow
  ) {
    const rotatedToken = await refreshAccessTokenSingleFlight();
    if (rotatedToken) {
      return executeRequest<T>(endpoint, options, false);
    }
  }

  const rawJson: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(
      extractApiErrorMessage(rawJson, `Request failed (${response.status})`),
      response.status,
      rawJson,
    );
  }

  return unwrapEnvelope<T>(rawJson);
}

/**
 * Typed HTTP client with:
 * - Proactive expiry check + single-flight 401 token refresh + replay
 * - Per-request timeout & AbortSignal composition
 * - Concurrent GET & duplicate mutation deduplication
 * - Normalized ApiError for HTTP, network, and timeout failures
 */
export async function apiRequest<T>(
  endpoint: string,
  options: RequestOptions = {},
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const isGet = method === 'GET';

  if (options.skipDedupe) {
    return executeRequest<T>(endpoint, options, true);
  }

  if (isGet) {
    const dedupeKey = `${options.skipAuth ? 'pub' : 'auth'}:${endpoint}`;
    const existing = inFlightGets.get(dedupeKey);
    if (existing) return existing as Promise<T>;

    const promise = executeRequest<T>(endpoint, options, true).finally(() => {
      inFlightGets.delete(dedupeKey);
    });
    inFlightGets.set(dedupeKey, promise);
    return promise;
  }

  const bodySig =
    options.body instanceof FormData ? 'formdata' : JSON.stringify(options.body ?? '');
  const mutationKey = `${method}:${endpoint}:${bodySig}`;
  const existingMutation = inFlightMutations.get(mutationKey);
  if (existingMutation) return existingMutation as Promise<T>;

  const promise = executeRequest<T>(endpoint, options, true).finally(() => {
    inFlightMutations.delete(mutationKey);
  });
  inFlightMutations.set(mutationKey, promise);
  return promise;
}
