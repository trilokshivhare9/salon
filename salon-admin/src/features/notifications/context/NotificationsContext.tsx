import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ENV } from '@/config/env';
import { ENDPOINTS } from '@/config/endpoints';
import { useAuth } from '@/features/auth/hooks';
import { deskApi } from '@/features/desk/api';
import { deskQueryKeys } from '@/features/desk/hooks/useDeskData';
import { notificationsApi } from '@/features/notifications/api';
import type {
  ActionRequiredItem,
  AlertFeedItem,
  NotificationPreferences,
  WhatsAppLogEntry,
} from '@/features/notifications/types';
import {
  dispatchBackgroundBrowserNotification,
  getBrowserNotificationPermission,
  loadAlertPreferences,
  requestBrowserNotificationPermission,
  saveAlertPreferences,
} from '@/features/notifications/utils/browser-push';
import {
  buildActionRequiredItems,
  deriveActivityFromQueue,
  mapServerFeedToAlerts,
  mapSseEventToAlert,
  upsertRealtimeAlert,
  type SseEventPayload,
} from '@/features/notifications/utils/notification-mappers';
import { getRealtimeClientId } from '@/lib/realtime/client-id';
import { playDeskNotificationChime } from '@/lib/realtime/sound';
import { toIsoLocalDate } from '@/features/stylists/utils/schedule-summary';
import { useToast } from '@/components/ui/Toast';

export type StreamConnectionState = 'connecting' | 'connected' | 'reconnecting';

export const notificationsQueryKeys = {
  all: ['notifications'] as const,
  inbox: (salonId: string) => ['notifications', 'inbox', salonId] as const,
  whatsappLogs: (salonId: string, phone?: string) =>
    ['notifications', 'wa-logs', salonId, phone || 'all'] as const,
};

export interface SectionAlertCounts {
  urgentBookingsCount: number;
  deskPendingCount: number;
  isClosedToday: boolean;
  needsServiceSetup: boolean;
  needsStaffSetup: boolean;
  needsStoreSetup: boolean;
}

interface NotificationsContextValue {
  salonId: string | null;
  salonSlug: string | null;
  connectionState: StreamConnectionState;
  alerts: AlertFeedItem[];
  unreadCount: number;
  actionRequired: ActionRequiredItem[];
  totalBadgeCount: number;
  sectionAlerts: SectionAlertCounts;
  whatsappLogs: WhatsAppLogEntry[];
  whatsappLogsLoading: boolean;
  whatsappLogsError: string | null;
  refetchWhatsAppLogs: () => void;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  preferences: NotificationPreferences;
  browserPermission: NotificationPermission | 'unsupported';
  toggleSound: () => void;
  enableBrowserAlerts: () => Promise<NotificationPermission | 'unsupported'>;
  markRead: (id: string) => void;
  markAllRead: () => void;
  clearHistory: () => void;
  dismissFailedLog: (logIds: string | string[]) => void;
}

const NotificationsContext = createContext<NotificationsContextValue | null>(null);

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const salonId = user?.salonId || user?.salon?.id || null;
  const salonSlug = user?.salon?.slug || null;
  const todayIso = toIsoLocalDate();

  const [connectionState, setConnectionState] =
    useState<StreamConnectionState>('connecting');
  const [liveAlerts, setLiveAlerts] = useState<AlertFeedItem[]>([]);
  const [localReadIds, setLocalReadIds] = useState<Set<string>>(new Set());
  const [localDismissedWaIds, setLocalDismissedWaIds] = useState<Set<string>>(
    new Set(),
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [preferences, setPreferences] = useState<NotificationPreferences>(() =>
    loadAlertPreferences(),
  );
  const [browserPermission, setBrowserPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => getBrowserNotificationPermission());
  const [clockTickMs, setClockTickMs] = useState(() => Date.now());

  const prefsRef = useRef(preferences);
  prefsRef.current = preferences;

  const dedupeCacheRef = useRef(new Map<string, number>());
  const lastPacketAtRef = useRef(Date.now());
  const lastEventIdRef = useRef<string | number | undefined>(undefined);

  useEffect(() => {
    setLiveAlerts([]);
    setLocalReadIds(new Set());
    setLocalDismissedWaIds(new Set());
  }, [salonId]);

  // Periodic tick to keep relative timestamps & <=5m cutoff action triggers fresh
  useEffect(() => {
    const id = window.setInterval(() => setClockTickMs(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const inboxQuery = useQuery({
    queryKey: notificationsQueryKeys.inbox(salonId || 'none'),
    queryFn: () => notificationsApi.getInbox(50),
    enabled: Boolean(salonId),
    staleTime: 20_000,
  });

  const summaryQuery = useQuery({
    queryKey: deskQueryKeys.summary(todayIso),
    queryFn: () => deskApi.getDashboardSummary(todayIso),
    enabled: Boolean(salonId),
    staleTime: 30_000,
  });

  const queueQuery = useQuery({
    queryKey: deskQueryKeys.queue({
      date: todayIso,
      status: 'ALL',
      stylistId: '',
    }),
    queryFn: () =>
      deskApi.getQueue({
        date: todayIso,
        status: 'ALL',
        page: 1,
        limit: 50,
      }),
    enabled: Boolean(salonId),
    staleTime: 30_000,
  });

  const waLogsQuery = useQuery({
    queryKey: notificationsQueryKeys.whatsappLogs(salonId || 'none'),
    queryFn: () =>
      notificationsApi.getWhatsAppLogs({
        salonId: salonId || undefined,
        limit: 50,
      }),
    enabled: Boolean(salonId),
    staleTime: 45_000,
    refetchInterval: 90_000,
  });

  // Global SSE Stream Subscription (with Last-Event-ID replay & reconnect)
  useEffect(() => {
    if (!salonId) return;

    const clientId = getRealtimeClientId();
    let es: EventSource | null = null;
    let reconnectTimer: number | null = null;
    let disposed = false;
    let connectInFlight = false;
    let ticketIssuedAt = 0;

    const isDuplicate = (key: string): boolean => {
      const now = Date.now();
      for (const [k, exp] of dedupeCacheRef.current.entries()) {
        if (exp < now) dedupeCacheRef.current.delete(k);
      }
      if (dedupeCacheRef.current.has(key)) return true;
      dedupeCacheRef.current.set(key, now + 8000);
      return false;
    };

    const scheduleReconnect = () => {
      if (disposed) return;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      reconnectTimer = window.setTimeout(() => {
        void connect();
      }, 4000);
    };

    const connect = async () => {
      if (disposed || connectInFlight) return;
      connectInFlight = true;
      if (es) {
        es.close();
        es = null;
      }
      setConnectionState('connecting');

      let ticket = '';
      try {
        const res = await notificationsApi.getRealtimeStreamTicket(salonId);
        ticket = res.ticket;
        ticketIssuedAt = Date.now();
      } catch {
        connectInFlight = false;
        if (!disposed) {
          setConnectionState('reconnecting');
          scheduleReconnect();
        }
        return;
      }

      connectInFlight = false;
      if (disposed || !ticket) return;

      const streamUrl = `${ENV.apiBaseUrl}${ENDPOINTS.APPOINTMENTS.STREAM(
        salonId,
        clientId,
        lastEventIdRef.current,
        ticket,
      )}`;
      es = new EventSource(streamUrl);

      es.onopen = () => {
        if (!disposed) {
          lastPacketAtRef.current = Date.now();
          setConnectionState('connected');
        }
      };

      es.onmessage = (event) => {
        lastPacketAtRef.current = Date.now();
        setConnectionState('connected');

        if (event.lastEventId) {
          lastEventIdRef.current = event.lastEventId;
        }

        let payload: SseEventPayload | null = null;
        try {
          payload = JSON.parse(event.data) as SseEventPayload;
        } catch {
          return;
        }

        if (!payload?.type || payload.type === 'PING') return;
        if (payload.id !== undefined) {
          lastEventIdRef.current = payload.id;
        }

        const isSelfOrigin = Boolean(
          payload.originatorClientId && payload.originatorClientId === clientId,
        );

        // Domain-scoped React Query cache invalidation
        if (payload.type === 'STAFF_UPDATED') {
          if (!isSelfOrigin) {
            void queryClient.invalidateQueries({ queryKey: ['stylists'] });
            void queryClient.invalidateQueries({ queryKey: deskQueryKeys.staff() });
          }
          return;
        }
        if (payload.type === 'SERVICE_UPDATED') {
          if (!isSelfOrigin) {
            void queryClient.invalidateQueries({ queryKey: ['services'] });
            void queryClient.invalidateQueries({ queryKey: deskQueryKeys.services() });
            void queryClient.invalidateQueries({ queryKey: deskQueryKeys.profile() });
          }
          return;
        }
        if (payload.type === 'CUSTOMER_UPDATED') {
          if (!isSelfOrigin) {
            void queryClient.invalidateQueries({ queryKey: ['customers'] });
            void queryClient.invalidateQueries({ queryKey: ['bookings'] });
          }
          return;
        }
        if (payload.type === 'NOTIFICATIONS_UPDATED') {
          if (!isSelfOrigin) {
            void queryClient.invalidateQueries({
              queryKey: notificationsQueryKeys.all,
            });
          }
          return;
        }
        if (payload.type === 'WHATSAPP_DELIVERY_FAILED') {
          void queryClient.invalidateQueries({
            queryKey: notificationsQueryKeys.all,
          });
          return;
        }
        if (payload.type === 'FEEDBACK_RECEIVED') {
          void queryClient.invalidateQueries({ queryKey: ['reviews'] });
          void queryClient.invalidateQueries({ queryKey: ['bookings'] });
          void queryClient.invalidateQueries({ queryKey: ['customers'] });
          void queryClient.invalidateQueries({
            queryKey: notificationsQueryKeys.all,
          });
          return;
        }

        if (!isSelfOrigin) {
          void queryClient.invalidateQueries({ queryKey: deskQueryKeys.all });
          void queryClient.invalidateQueries({ queryKey: ['bookings'] });
          void queryClient.invalidateQueries({ queryKey: ['customers'] });
          void queryClient.invalidateQueries({ queryKey: ['services', 'stats'] });
          void queryClient.invalidateQueries({ queryKey: ['services', 'insights'] });
          void queryClient.invalidateQueries({ queryKey: ['stylists'] });
          void queryClient.invalidateQueries({ queryKey: ['analytics'] });
        }
        void queryClient.invalidateQueries({
          queryKey: notificationsQueryKeys.inbox(salonId),
        });

        const mapped = mapSseEventToAlert(payload);
        if (!mapped.shouldSurface || !mapped.alert) return;

        // Always keep live feed accurate (self actions mark read silently; remote stays unread)
        const nextAlert = isSelfOrigin
          ? { ...mapped.alert, isRead: true }
          : mapped.alert;
        setLiveAlerts((prev) => upsertRealtimeAlert(prev, nextAlert));

        if (isSelfOrigin) return;
        if (isDuplicate(mapped.alert.eventKey)) return;

        if (prefsRef.current.soundEnabled && mapped.soundVariant) {
          playDeskNotificationChime(mapped.soundVariant);
        }

        const isForeground = document.visibilityState === 'visible';
        if (isForeground) {
          if (mapped.toastMessage) {
            showToast(mapped.toastMessage, mapped.toastTone || 'info');
          }
        } else if (prefsRef.current.browserAlertsEnabled) {
          void dispatchBackgroundBrowserNotification({
            title: mapped.alert.title,
            body: mapped.alert.body,
            tag: mapped.alert.eventKey,
            url: salonSlug ? `/admin/${salonSlug}/notifications` : '/',
          });
        }
      };

      es.onerror = () => {
        if (disposed) return;
        setConnectionState('reconnecting');
        const ticketAgeMs = Date.now() - ticketIssuedAt;
        if (es?.readyState === EventSource.CLOSED || ticketAgeMs > 45_000) {
          es?.close();
          es = null;
          scheduleReconnect();
        }
      };
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        const elapsed = Date.now() - lastPacketAtRef.current;
        if (!es || es.readyState !== EventSource.OPEN || elapsed > 35_000) {
          void connect();
        }
        void queryClient.invalidateQueries({ queryKey: deskQueryKeys.all });
        void queryClient.invalidateQueries({
          queryKey: notificationsQueryKeys.all,
        });
      }
    };

    const handleOnline = () => {
      void connect();
      void queryClient.invalidateQueries({ queryKey: deskQueryKeys.all });
      void queryClient.invalidateQueries({
        queryKey: notificationsQueryKeys.all,
      });
    };

    const watchdog = window.setInterval(() => {
      if (Date.now() - lastPacketAtRef.current > 45_000) {
        void connect();
      }
    }, 10_000);

    void connect();
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);

    return () => {
      disposed = true;
      window.clearInterval(watchdog);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
      es?.close();
    };
  }, [salonId, salonSlug, queryClient, showToast]);

  const markReadMutation = useMutation({
    mutationFn: (payload: { all?: boolean; alertKeys?: string[] }) =>
      notificationsApi.markRead(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: notificationsQueryKeys.inbox(salonId || 'none'),
      });
    },
  });

  const clearMutation = useMutation({
    mutationFn: () => notificationsApi.clearInbox(),
    onSuccess: () => {
      setLiveAlerts([]);
      setLocalReadIds(new Set());
      void queryClient.invalidateQueries({
        queryKey: notificationsQueryKeys.inbox(salonId || 'none'),
      });
    },
  });

  const dismissWaMutation = useMutation({
    mutationFn: (logIds: string[]) =>
      notificationsApi.dismissWhatsAppFailures(logIds),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: notificationsQueryKeys.inbox(salonId || 'none'),
      });
    },
  });

  const toggleSound = useCallback(() => {
    setPreferences((prev) => {
      const next = { ...prev, soundEnabled: !prev.soundEnabled };
      saveAlertPreferences(next);
      return next;
    });
  }, []);

  const enableBrowserAlerts = useCallback(async () => {
    const perm = await requestBrowserNotificationPermission();
    setBrowserPermission(perm);
    if (perm === 'granted') {
      setPreferences((prev) => {
        const next = { ...prev, browserAlertsEnabled: true };
        saveAlertPreferences(next);
        return next;
      });
      showToast('Background browser alerts enabled.', 'success');
    } else if (perm === 'denied') {
      showToast(
        'Notifications blocked in browser settings. Enable them to receive background alerts.',
        'info',
      );
    }
    return perm;
  }, [showToast]);

  const combinedFeedAlerts = useMemo(() => {
    const serverAlerts = mapServerFeedToAlerts(inboxQuery.data?.feed ?? []);
    let merged = [...serverAlerts];
    for (const sseItem of liveAlerts) {
      merged = upsertRealtimeAlert(merged, sseItem, 80);
    }
    const derived = deriveActivityFromQueue(
      queueQuery.data?.items ?? [],
      merged,
      inboxQuery.data?.state.clearedBeforeAt,
    );
    return derived.map((item) =>
      localReadIds.has(item.id) || localReadIds.has(item.eventKey)
        ? { ...item, isRead: true }
        : item,
    );
  }, [
    inboxQuery.data?.feed,
    inboxQuery.data?.state.clearedBeforeAt,
    liveAlerts,
    queueQuery.data?.items,
    localReadIds,
  ]);

  const markRead = useCallback(
    (id: string) => {
      const match = combinedFeedAlerts.find((a) => a.id === id);
      const keys = [id, match?.eventKey].filter((v): v is string => Boolean(v));
      setLocalReadIds((prev) => {
        const next = new Set(prev);
        for (const k of keys) next.add(k);
        return next;
      });
      setLiveAlerts((prev) =>
        prev.map((a) => (a.id === id ? { ...a, isRead: true } : a)),
      );
      if (match && !match.isRead) {
        markReadMutation.mutate({ alertKeys: [match.eventKey] });
      }
    },
    [combinedFeedAlerts, markReadMutation],
  );

  const markAllRead = useCallback(() => {
    setLocalReadIds((prev) => {
      const next = new Set(prev);
      for (const a of combinedFeedAlerts) {
        next.add(a.id);
        next.add(a.eventKey);
      }
      return next;
    });
    setLiveAlerts((prev) => prev.map((a) => ({ ...a, isRead: true })));
    markReadMutation.mutate({ all: true });
  }, [combinedFeedAlerts, markReadMutation]);

  const clearHistory = useCallback(() => {
    setLiveAlerts([]);
    setLocalReadIds(new Set());
    clearMutation.mutate();
  }, [clearMutation]);

  const dismissFailedLog = useCallback(
    (logIds: string | string[]) => {
      const list = Array.isArray(logIds) ? logIds : [logIds];
      const clean = list.map((id) => String(id).trim()).filter(Boolean);
      if (clean.length === 0) return;
      setLocalDismissedWaIds((prev) => {
        const next = new Set(prev);
        for (const id of clean) next.add(id);
        return next;
      });
      dismissWaMutation.mutate(clean);
    },
    [dismissWaMutation],
  );

  const whatsappLogs = useMemo(
    () => waLogsQuery.data?.logs ?? [],
    [waLogsQuery.data?.logs],
  );

  const mergedDismissedIds = useMemo(() => {
    const set = new Set(localDismissedWaIds);
    for (const id of inboxQuery.data?.state.dismissedWaLogIds ?? []) {
      set.add(id);
    }
    return set;
  }, [localDismissedWaIds, inboxQuery.data?.state.dismissedWaLogIds]);

  const actionRequired = useMemo(
    () =>
      buildActionRequiredItems({
        queueItems: queueQuery.data?.items ?? [],
        quickRequests: summaryQuery.data?.quickRequests ?? [],
        whatsappLogs,
        whatsappFailures: inboxQuery.data?.whatsappFailures,
        dismissedLogIds: mergedDismissedIds,
        nowMs: clockTickMs,
      }),
    [
      queueQuery.data?.items,
      summaryQuery.data?.quickRequests,
      whatsappLogs,
      inboxQuery.data?.whatsappFailures,
      mergedDismissedIds,
      clockTickMs,
    ],
  );

  const unreadCount = useMemo(
    () => combinedFeedAlerts.reduce((acc, a) => acc + (a.isRead ? 0 : 1), 0),
    [combinedFeedAlerts],
  );

  const totalBadgeCount = unreadCount + actionRequired.length;

  const sectionAlerts = useMemo<SectionAlertCounts>(() => {
    const urgentBookingsCount = actionRequired.filter(
      (a) => a.kind !== 'WHATSAPP_FAILED',
    ).length;
    const pendingRequests = summaryQuery.data?.pulse?.pendingRequestsCount ?? 0;
    const deskPendingCount = Math.max(urgentBookingsCount, pendingRequests);
    const isClosedToday = Boolean(summaryQuery.data?.storeAlert?.isClosedToday);
    const needsServiceSetup =
      summaryQuery.data?.servicesSummary !== undefined &&
      summaryQuery.data.servicesSummary.activeCount === 0;
    const needsStaffSetup =
      summaryQuery.data?.staffSummary !== undefined &&
      summaryQuery.data.staffSummary.total === 0;
    const salonStatus =
      summaryQuery.data?.storeAlert?.salonStatus || user?.salon?.status;
    const needsStoreSetup =
      Boolean(salonStatus) &&
      salonStatus !== 'ACTIVE' &&
      salonStatus !== 'LIVE';

    return {
      urgentBookingsCount,
      deskPendingCount,
      isClosedToday,
      needsServiceSetup,
      needsStaffSetup,
      needsStoreSetup,
    };
  }, [actionRequired, summaryQuery.data, user?.salon?.status]);

  const value: NotificationsContextValue = {
    salonId,
    salonSlug,
    connectionState,
    alerts: combinedFeedAlerts,
    unreadCount,
    actionRequired,
    totalBadgeCount,
    sectionAlerts,
    whatsappLogs,
    whatsappLogsLoading: waLogsQuery.isLoading,
    whatsappLogsError:
      waLogsQuery.error instanceof Error ? waLogsQuery.error.message : null,
    refetchWhatsAppLogs: () => {
      void waLogsQuery.refetch();
      void inboxQuery.refetch();
    },
    drawerOpen,
    setDrawerOpen,
    preferences,
    browserPermission,
    toggleSound,
    enableBrowserAlerts,
    markRead,
    markAllRead,
    clearHistory,
    dismissFailedLog,
  };

  return (
    <NotificationsContext.Provider value={value}>
      {children}
    </NotificationsContext.Provider>
  );
}

export function useNotifications(): NotificationsContextValue {
  const ctx = useContext(NotificationsContext);
  if (!ctx) {
    throw new Error('useNotifications must be used within NotificationsProvider');
  }
  return ctx;
}
