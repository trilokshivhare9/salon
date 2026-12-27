import {
  useNotifications,
  type StreamConnectionState,
} from '@/features/notifications/context/NotificationsContext';

export type { StreamConnectionState };

/**
 * Shared realtime hook: reads the singleton NotificationsProvider EventSource
 * mounted in AppShell so routes never open duplicate SSE streams.
 */
export function useDeskRealtime(salonId?: string | null): StreamConnectionState {
  void salonId;
  const { connectionState } = useNotifications();
  return connectionState;
}
