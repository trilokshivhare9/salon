import type {
  AlertFeedItem,
  NotificationPreferences,
} from '@/features/notifications/types';

const ALERTS_KEY_PREFIX = 'styleslot_alerts_v1_';
const PREFS_KEY = 'styleslot_alert_prefs_v1';
const DISMISSED_WA_KEY_PREFIX = 'styleslot_dismissed_wa_v1_';
const MAX_ALERTS_RETAINED = 80;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function loadStoredAlerts(salonId: string): AlertFeedItem[] {
  if (typeof window === 'undefined' || !salonId) return [];
  try {
    const raw = window.localStorage.getItem(`${ALERTS_KEY_PREFIX}${salonId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const cutoff = Date.now() - SEVEN_DAYS_MS;
    return (parsed as AlertFeedItem[])
      .filter((item) => {
        const ts = new Date(item.createdAt).getTime();
        return Number.isNaN(ts) || ts >= cutoff;
      })
      .slice(0, MAX_ALERTS_RETAINED);
  } catch {
    return [];
  }
}

export function saveStoredAlerts(salonId: string, items: AlertFeedItem[]): void {
  if (typeof window === 'undefined' || !salonId) return;
  try {
    window.localStorage.setItem(
      `${ALERTS_KEY_PREFIX}${salonId}`,
      JSON.stringify(items.slice(0, MAX_ALERTS_RETAINED)),
    );
  } catch {
    // Ignore storage quota issues cleanly
  }
}

export function loadAlertPreferences(): NotificationPreferences {
  if (typeof window === 'undefined') {
    return { soundEnabled: true, browserAlertsEnabled: false };
  }
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return { soundEnabled: true, browserAlertsEnabled: false };
    const parsed = JSON.parse(raw) as Partial<NotificationPreferences>;
    return {
      soundEnabled: parsed.soundEnabled !== false,
      browserAlertsEnabled: Boolean(parsed.browserAlertsEnabled),
    };
  } catch {
    return { soundEnabled: true, browserAlertsEnabled: false };
  }
}

export function saveAlertPreferences(prefs: NotificationPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage failures
  }
}

export function loadDismissedWaLogIds(salonId: string): Set<string> {
  if (typeof window === 'undefined' || !salonId) return new Set();
  try {
    const raw = window.localStorage.getItem(`${DISMISSED_WA_KEY_PREFIX}${salonId}`);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as unknown;
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export function saveDismissedWaLogIds(salonId: string, ids: Set<string>): void {
  if (typeof window === 'undefined' || !salonId) return;
  try {
    window.localStorage.setItem(
      `${DISMISSED_WA_KEY_PREFIX}${salonId}`,
      JSON.stringify(Array.from(ids).slice(-100)),
    );
  } catch {
    // Ignore
  }
}

export function getBrowserNotificationPermission():
  | NotificationPermission
  | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function dispatchBackgroundBrowserNotification(params: {
  title: string;
  body: string;
  tag: string;
  url?: string;
}): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(params.title, {
          body: params.body,
          icon: '/brand-mark.png',
          badge: '/brand-mark.png',
          tag: params.tag,
          data: { url: params.url || '/' },
        });
        return;
      }
    }
    new Notification(params.title, {
      body: params.body,
      icon: '/brand-mark.png',
      tag: params.tag,
    });
  } catch {
    // Ignore platform-specific notification blocks
  }
}
