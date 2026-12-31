export interface SalonSummary {
  id: string;
  name: string;
  slug: string;
  timezone?: string;
  status?: string;
  city?: string | null;
  salonCode?: string | null;
  googleReviewUrl?: string | null;
}

export interface AuthAdminUser {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: string;
  salonId: string | null;
  salon: SalonSummary | null;
}

const KEYS = {
  ACCESS_TOKEN: 'styleslot_salon_access_token',
  REFRESH_TOKEN: 'styleslot_salon_refresh_token',
  USER: 'styleslot_salon_user_profile',
} as const;

type SessionListener = (event: 'LOGOUT' | 'TOKEN_ROTATED' | 'USER_UPDATED') => void;

/**
 * Safely extracts JWT `exp` (in epoch milliseconds) without assuming signature validity.
 * Returns null for non-JWT / opaque / mock test tokens.
 */
export function decodeJwtExpiryMs(token: string | null | undefined): number | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const json = atob(padded);
    const payload = JSON.parse(json) as { exp?: unknown };
    return typeof payload.exp === 'number' && Number.isFinite(payload.exp)
      ? payload.exp * 1000
      : null;
  } catch {
    return null;
  }
}

class SalonSessionStore {
  private inMemoryAccessToken: string | null = null;
  private channel: BroadcastChannel | null = null;
  private listeners = new Set<SessionListener>();

  constructor() {
    if (typeof window === 'undefined') return;

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel('styleslot_salon_session_sync');
        this.channel.onmessage = (event) => {
          const msg = event.data as { type?: string; token?: string } | undefined;
          if (msg?.type === 'LOGOUT') {
            this.inMemoryAccessToken = null;
            this.notify('LOGOUT');
          } else if (msg?.type === 'TOKEN_ROTATED' && msg.token) {
            this.inMemoryAccessToken = msg.token;
            this.notify('TOKEN_ROTATED');
          } else if (msg?.type === 'USER_UPDATED') {
            this.notify('USER_UPDATED');
          }
        };
      } catch {
        // BroadcastChannel optional fallback uses storage event
      }
    }

    window.addEventListener('storage', (event) => {
      if (event.key === KEYS.ACCESS_TOKEN) {
        if (!event.newValue) {
          this.inMemoryAccessToken = null;
          this.notify('LOGOUT');
        } else if (event.newValue !== this.inMemoryAccessToken) {
          this.inMemoryAccessToken = event.newValue;
          this.notify('TOKEN_ROTATED');
        }
      } else if (event.key === KEYS.USER) {
        this.notify('USER_UPDATED');
      }
    });
  }

  subscribe(fn: SessionListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify(type: 'LOGOUT' | 'TOKEN_ROTATED' | 'USER_UPDATED') {
    this.listeners.forEach((fn) => fn(type));
  }

  getAccessToken(): string | null {
    if (this.inMemoryAccessToken) return this.inMemoryAccessToken;
    if (typeof localStorage === 'undefined') return null;
    const stored = localStorage.getItem(KEYS.ACCESS_TOKEN);
    if (stored) this.inMemoryAccessToken = stored;
    return stored;
  }

  getAccessTokenExpiresAtMs(): number | null {
    return decodeJwtExpiryMs(this.getAccessToken());
  }

  isAccessTokenExpiringSoon(bufferMs = 60_000): boolean {
    const expMs = this.getAccessTokenExpiresAtMs();
    if (expMs === null) return false;
    return Date.now() + bufferMs >= expMs;
  }

  setAccessToken(token: string | null) {
    this.inMemoryAccessToken = token;
    if (typeof localStorage === 'undefined') return;
    if (token) {
      localStorage.setItem(KEYS.ACCESS_TOKEN, token);
      this.channel?.postMessage({ type: 'TOKEN_ROTATED', token });
    } else {
      localStorage.removeItem(KEYS.ACCESS_TOKEN);
    }
  }

  getRefreshToken(): string | null {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(KEYS.REFRESH_TOKEN);
  }

  setRefreshToken(token: string | null) {
    if (typeof localStorage === 'undefined') return;
    if (token) {
      localStorage.setItem(KEYS.REFRESH_TOKEN, token);
    } else {
      localStorage.removeItem(KEYS.REFRESH_TOKEN);
    }
  }

  getUser(): AuthAdminUser | null {
    if (typeof localStorage === 'undefined') return null;
    try {
      const raw = localStorage.getItem(KEYS.USER);
      if (!raw) return null;
      return JSON.parse(raw) as AuthAdminUser;
    } catch {
      return null;
    }
  }

  setUser(user: AuthAdminUser | null) {
    if (typeof localStorage === 'undefined') return;
    if (user) {
      localStorage.setItem(KEYS.USER, JSON.stringify(user));
      this.channel?.postMessage({ type: 'USER_UPDATED' });
    } else {
      localStorage.removeItem(KEYS.USER);
    }
  }

  clear(broadcast = true) {
    this.inMemoryAccessToken = null;
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(KEYS.ACCESS_TOKEN);
      localStorage.removeItem(KEYS.REFRESH_TOKEN);
      localStorage.removeItem(KEYS.USER);
    }
    if (broadcast) {
      this.channel?.postMessage({ type: 'LOGOUT' });
    }
  }

  hasSessionTokens(): boolean {
    return Boolean(this.getAccessToken() || this.getRefreshToken());
  }
}

export const sessionStore = new SalonSessionStore();
