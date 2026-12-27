import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { authApi } from '@/features/auth/api';
import { sessionStore, type AuthAdminUser } from '@/lib/auth/session-storage';
import { isAuthStatusError } from '@/lib/http/api-error';
import {
  ensureFreshSessionToken,
  resetHttpClientState,
} from '@/lib/http/http-client';

export interface AuthContextValue {
  user: AuthAdminUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isLoggingOut: boolean;
  sessionError: string | null;
  login: (identifier: string, password: string) => Promise<AuthAdminUser>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  refreshProfile: () => Promise<AuthAdminUser | null>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthAdminUser | null>(() => sessionStore.getUser());
  const [isLoading, setIsLoading] = useState<boolean>(() =>
    sessionStore.hasSessionTokens(),
  );
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const resetClientCaches = useCallback(() => {
    void queryClient.cancelQueries();
    queryClient.clear();
    resetHttpClientState();
  }, [queryClient]);

  const hydrateSession = useCallback(async () => {
    if (!sessionStore.hasSessionTokens()) {
      setUser(null);
      setSessionError(null);
      setIsLoading(false);
      return null;
    }

    setSessionError(null);
    try {
      const freshUser = await authApi.getMe();
      if (!freshUser?.salonId || !freshUser?.salon) {
        sessionStore.clear(true);
        setUser(null);
        return null;
      }
      sessionStore.setUser(freshUser);
      setUser(freshUser);
      return freshUser;
    } catch (err) {
      if (isAuthStatusError(err) || !sessionStore.hasSessionTokens()) {
        sessionStore.clear(true);
        resetClientCaches();
        setUser(null);
        setSessionError(null);
        return null;
      }

      // Preserve offline/transient connectivity instead of dropping valid sessions to /login
      const cached = sessionStore.getUser();
      if (!cached) {
        setSessionError(
          err instanceof Error
            ? err.message
            : 'Unable to reach StyleSlot server while restoring your workspace.',
        );
      }
      return cached;
    } finally {
      setIsLoading(false);
    }
  }, [resetClientCaches]);

  useEffect(() => {
    void hydrateSession();
    const unsubStore = sessionStore.subscribe((event) => {
      if (event === 'LOGOUT') {
        setUser(null);
        setSessionError(null);
        resetClientCaches();
      } else if (event === 'USER_UPDATED') {
        setUser(sessionStore.getUser());
      } else if (event === 'TOKEN_ROTATED') {
        setSessionError(null);
      }
    });

    const handleResumeCheck = () => {
      if (
        document.visibilityState === 'visible' &&
        sessionStore.hasSessionTokens()
      ) {
        void ensureFreshSessionToken(90_000).catch(() => undefined);
      }
    };

    document.addEventListener('visibilitychange', handleResumeCheck);
    window.addEventListener('online', handleResumeCheck);

    return () => {
      unsubStore();
      document.removeEventListener('visibilitychange', handleResumeCheck);
      window.removeEventListener('online', handleResumeCheck);
    };
  }, [hydrateSession, resetClientCaches]);

  const login = useCallback(
    async (identifier: string, password: string) => {
      const res = await authApi.login(identifier, password);
      if (!res.user?.salonId || !res.user?.salon?.slug) {
        sessionStore.clear(true);
        throw new Error(
          'This account is not linked to a Salon Admin workspace. Super Admins should sign in via the Platform Portal.',
        );
      }

      resetClientCaches();
      sessionStore.setAccessToken(res.accessToken);
      sessionStore.setRefreshToken(res.refreshToken);
      sessionStore.setUser(res.user);
      setSessionError(null);
      setUser(res.user);
      return res.user;
    },
    [resetClientCaches],
  );

  const logout = useCallback(async () => {
    setIsLoggingOut(true);
    const refreshToken = sessionStore.getRefreshToken();
    try {
      await authApi.logout(refreshToken).catch(() => undefined);
    } finally {
      sessionStore.clear(true);
      resetClientCaches();
      setUser(null);
      setSessionError(null);
      setIsLoggingOut(false);
    }
  }, [resetClientCaches]);

  const logoutAll = useCallback(async () => {
    setIsLoggingOut(true);
    try {
      await authApi.logoutAll().catch(() => undefined);
    } finally {
      sessionStore.clear(true);
      resetClientCaches();
      setUser(null);
      setSessionError(null);
      setIsLoggingOut(false);
    }
  }, [resetClientCaches]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isAuthenticated: Boolean(user && user.salon?.slug),
      isLoggingOut,
      sessionError,
      login,
      logout,
      logoutAll,
      refreshProfile: hydrateSession,
    }),
    [
      user,
      isLoading,
      isLoggingOut,
      sessionError,
      login,
      logout,
      logoutAll,
      hydrateSession,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
