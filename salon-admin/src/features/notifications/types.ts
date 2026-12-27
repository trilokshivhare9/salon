export type AlertCategory = 'BOOKING' | 'FLOOR' | 'CANCELLATION' | 'WHATSAPP' | 'SCHEDULE';

export type AlertSeverity = 'urgent' | 'success' | 'warning' | 'info' | 'danger';

export interface AlertFeedItem {
  id: string;
  eventKey: string;
  category: AlertCategory;
  severity: AlertSeverity;
  title: string;
  body: string;
  badgeText?: string;
  appointmentId?: string;
  customerPhone?: string;
  stylistName?: string;
  createdAt: string;
  isRead: boolean;
}

export type ActionRequiredKind =
  | 'QUICK_REQUEST'
  | 'CUTOFF_IMMINENT'
  | 'CLIENT_DELAY_OR_CANCEL'
  | 'RESCHEDULE_PENDING'
  | 'WHATSAPP_FAILED';

export interface ActionRequiredItem {
  id: string;
  kind: ActionRequiredKind;
  priority: number; // lower = higher priority
  title: string;
  subtitle: string;
  badgeLabel: string;
  countdownText?: string | null;
  tone: 'rose' | 'amber' | 'sky';
  appointmentId?: string;
  customerName?: string;
  customerPhone?: string;
  serviceSummary?: string;
  stylistName?: string;
  nextBypassStatus?: string;
  nextBypassLabel?: string;
  nextBypassReason?: string;
  errorDetails?: string;
  isAccountIssue?: boolean;
  failedLogIds?: string[];
  createdAt?: string;
}

export interface WhatsAppLogEntry {
  id: string;
  salonId: string | null;
  phone: string;
  direction: 'INBOUND' | 'OUTBOUND' | string;
  messageText: string | null;
  status: 'SENT' | 'DELIVERED' | 'READ' | 'FAILED' | 'RECEIVED' | string;
  conversationState?: string | null;
  errorCode?: number | null;
  errorMessage?: string | null;
  hasRawPayload: boolean;
  createdAt: string;
}

export interface BackendNotificationServiceLine {
  id: string;
  name: string;
  price: number;
}

export interface BackendNotificationFeedItem {
  id: string;
  eventKey: string;
  appointmentId: string;
  appointmentNumber?: string;
  status: string;
  source?: string;
  startAt: string;
  eventAt: string;
  price: number;
  cancellationReason?: string | null;
  customerName: string;
  customerPhone: string;
  stylistName?: string | null;
  services: BackendNotificationServiceLine[];
  isRead: boolean;
}

export interface BackendWhatsAppFailure {
  id: string;
  phone: string;
  customerName: string | null;
  appointmentId: string | null;
  appointmentNumber: string | null;
  appointmentStartAt: string | null;
  serviceSummary: string | null;
  errorCode: number | null;
  errorSummary: string;
  isAccountIssue: boolean;
  createdAt: string;
}

export interface NotificationInboxResponse {
  state: {
    lastReadAt: string | null;
    clearedBeforeAt: string | null;
    readAlertKeys: string[];
    dismissedWaLogIds: string[];
  };
  feed: BackendNotificationFeedItem[];
  whatsappFailures: BackendWhatsAppFailure[];
}

export interface NotificationPreferences {
  soundEnabled: boolean;
  browserAlertsEnabled: boolean;
}

export type NotificationsPageTab = 'actions' | 'activity' | 'logs';
