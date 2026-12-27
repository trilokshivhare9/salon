import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decodeJwtExpiryMs, sessionStore } from '@/lib/auth/session-storage';

function makeJwtWithExp(expSec: number): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(JSON.stringify({ sub: 'adm-1', exp: expSec }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
  return `${header}.${payload}.signature`;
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

describe('sessionStore JWT expiry helpers and cross-tab sync', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createStorageMock());
    sessionStore.clear(false);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('decodes JWT expiry accurately and leaves opaque tokens untouched', () => {
    const futureExp = Math.floor(Date.now() / 1000) + 600;
    const farJwt = makeJwtWithExp(futureExp);

    expect(decodeJwtExpiryMs(farJwt)).toBe(futureExp * 1000);
    expect(decodeJwtExpiryMs('opaque-test-token')).toBeNull();

    sessionStore.setAccessToken(farJwt);
    expect(sessionStore.isAccessTokenExpiringSoon(60_000)).toBe(false);

    const nearJwt = makeJwtWithExp(Math.floor(Date.now() / 1000) + 20);
    sessionStore.setAccessToken(nearJwt);
    expect(sessionStore.isAccessTokenExpiringSoon(60_000)).toBe(true);

    sessionStore.setAccessToken('opaque-test-token');
    expect(sessionStore.isAccessTokenExpiringSoon(60_000)).toBe(false);
  });
});
