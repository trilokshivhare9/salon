import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionStore } from '@/lib/auth/session-storage';
import { ApiError } from '@/lib/http/api-error';
import { apiRequest, resetHttpClientState } from '@/lib/http/http-client';

function makeJwtWithExp(expSec: number): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(JSON.stringify({ sub: 'adm-1', exp: expSec }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
  return `${header}.${payload}.sig`;
}

function createStorageMock() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, val: string) => {
      store.set(key, val);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
}

describe('http-client single-flight refresh and dedupe', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createStorageMock());
    resetHttpClientState();
    sessionStore.clear(false);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deduplicates concurrent identical GET requests and unwraps TransformInterceptor data', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { id: 'salon_1', name: 'Luxe' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const [a, b] = await Promise.all([
      apiRequest<{ id: string; name: string }>('/auth/me'),
      apiRequest<{ id: string; name: string }>('/auth/me'),
    ]);

    expect(a).toEqual({ id: 'salon_1', name: 'Luxe' });
    expect(b).toEqual({ id: 'salon_1', name: 'Luxe' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('preserves sibling meta on paginated TransformInterceptor envelopes', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: [{ id: 'c1', name: 'Rohan' }],
          meta: { total: 1, page: 1, limit: 50, totalPages: 1 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await apiRequest<{
      data: Array<{ id: string; name: string }>;
      meta: { total: number; page: number; limit: number; totalPages: number };
    }>('/customers');

    expect(result).toEqual({
      data: [{ id: 'c1', name: 'Rohan' }],
      meta: { total: 1, page: 1, limit: 50, totalPages: 1 },
    });
  });

  it('performs only ONE refresh call when multiple requests fail with 401 simultaneously', async () => {
    sessionStore.setAccessToken('expired-access');
    sessionStore.setRefreshToken('valid-refresh-1');

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/auth/refresh')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: { accessToken: 'fresh-access-2', refreshToken: 'valid-refresh-2' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      const authHeader = sessionStore.getAccessToken();
      if (authHeader === 'expired-access') {
        return new Response(JSON.stringify({ message: 'Unauthorized' }), { status: 401 });
      }

      return new Response(JSON.stringify({ success: true, data: { ok: url } }), { status: 200 });
    });

    vi.stubGlobal('fetch', fetchMock);

    const [resA, resB] = await Promise.all([
      apiRequest<{ ok: string }>('/auth/me'),
      apiRequest<{ ok: string }>('/salon/summary'),
    ]);

    expect(resA.ok).toContain('/auth/me');
    expect(resB.ok).toContain('/salon/summary');

    const refreshCalls = fetchMock.mock.calls.filter(([u]) => String(u).endsWith('/auth/refresh'));
    expect(refreshCalls).toHaveLength(1);
    expect(sessionStore.getAccessToken()).toBe('fresh-access-2');
    expect(sessionStore.getRefreshToken()).toBe('valid-refresh-2');
  });

  it('proactively refreshes expiring JWT before calling API (zero 401 round-trip)', async () => {
    const expiringJwt = makeJwtWithExp(Math.floor(Date.now() / 1000) + 15);
    const freshJwt = makeJwtWithExp(Math.floor(Date.now() / 1000) + 900);
    sessionStore.setAccessToken(expiringJwt);
    sessionStore.setRefreshToken('refresh-proactive-1');

    const calledUrls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calledUrls.push(url);
      if (url.endsWith('/auth/refresh')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: { accessToken: freshJwt, refreshToken: 'refresh-proactive-2' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      const auth = new Headers(init?.headers).get('Authorization');
      expect(auth).toBe(`Bearer ${freshJwt}`);
      return new Response(JSON.stringify({ success: true, data: { ok: true } }), { status: 200 });
    });

    vi.stubGlobal('fetch', fetchMock);
    const res = await apiRequest<{ ok: boolean }>('/auth/me');

    expect(res.ok).toBe(true);
    expect(calledUrls).toHaveLength(2);
    expect(calledUrls[0]).toContain('/auth/refresh');
    expect(calledUrls[1]).toContain('/auth/me');
  });

  it('preserves refresh token on transient 503 during refresh and clears on 401', async () => {
    sessionStore.setAccessToken('expired-jwt');
    sessionStore.setRefreshToken('keep-me-on-503');

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input).endsWith('/auth/refresh')) {
          return new Response(JSON.stringify({ message: 'Server busy' }), { status: 503 });
        }
        return new Response(JSON.stringify({ message: 'Unauthorized' }), { status: 401 });
      }),
    );

    await expect(apiRequest('/auth/me')).rejects.toMatchObject({ status: 503 });
    expect(sessionStore.getRefreshToken()).toBe('keep-me-on-503');

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input).endsWith('/auth/refresh')) {
          return new Response(JSON.stringify({ message: 'Revoked' }), { status: 401 });
        }
        return new Response(JSON.stringify({ message: 'Unauthorized' }), { status: 401 });
      }),
    );

    await expect(apiRequest('/auth/me')).rejects.toBeInstanceOf(ApiError);
    expect(sessionStore.getRefreshToken()).toBeNull();
  });

  it('normalizes request timeouts into ApiError with TIMEOUT code', async () => {
    const fetchMock = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const err = new Error('Aborted');
            err.name = 'AbortError';
            reject(err);
          });
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      apiRequest('/reports/dashboard', { skipAuth: true, timeoutMs: 15 }),
    ).rejects.toMatchObject({
      code: 'TIMEOUT',
      status: 408,
    });
  });
});
