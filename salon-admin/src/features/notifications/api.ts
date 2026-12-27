import { z } from 'zod';
import { ENDPOINTS } from '@/config/endpoints';
import { apiRequest } from '@/lib/http/http-client';
import type {
  NotificationInboxResponse,
  WhatsAppLogEntry,
} from '@/features/notifications/types';

const notificationInboxSchema = z.object({
  state: z.object({
    lastReadAt: z.string().nullable().catch(null),
    clearedBeforeAt: z.string().nullable().catch(null),
    readAlertKeys: z.array(z.string()).catch([]),
    dismissedWaLogIds: z.array(z.string()).catch([]),
  }),
  feed: z
    .array(
      z.object({
        id: z.string(),
        eventKey: z.string(),
        appointmentId: z.string(),
        appointmentNumber: z.string().optional(),
        status: z.string(),
        source: z.string().optional(),
        startAt: z.string(),
        eventAt: z.string(),
        price: z.coerce.number().catch(0),
        cancellationReason: z.string().nullable().optional(),
        customerName: z.string().catch('Client'),
        customerPhone: z.string().catch(''),
        stylistName: z.string().nullable().optional(),
        services: z
          .array(
            z.object({
              id: z.string(),
              name: z.string(),
              price: z.coerce.number().catch(0),
            }),
          )
          .catch([]),
        isRead: z.boolean().catch(false),
      }),
    )
    .catch([]),
  whatsappFailures: z
    .array(
      z.object({
        id: z.string(),
        phone: z.string(),
        customerName: z.string().nullable().catch(null),
        appointmentId: z.string().nullable().catch(null),
        appointmentNumber: z.string().nullable().catch(null),
        appointmentStartAt: z.string().nullable().catch(null),
        serviceSummary: z.string().nullable().catch(null),
        errorCode: z.number().nullable().catch(null),
        errorSummary: z.string().catch('WhatsApp delivery failed'),
        isAccountIssue: z.boolean().catch(false),
        createdAt: z.string(),
      }),
    )
    .catch([]),
});

function normalizeLog(raw: unknown): WhatsAppLogEntry {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    id: String(r.id || ''),
    salonId: r.salonId ? String(r.salonId) : null,
    phone: String(r.phone || ''),
    direction: String(r.direction || 'OUTBOUND').toUpperCase(),
    messageText: r.messageText ? String(r.messageText) : null,
    status: String(r.status || 'RECEIVED').toUpperCase(),
    conversationState: r.conversationState ? String(r.conversationState) : null,
    errorCode:
      r.errorCode !== undefined && r.errorCode !== null
        ? Number(r.errorCode)
        : null,
    errorMessage: r.errorMessage ? String(r.errorMessage) : null,
    hasRawPayload: Boolean(r.rawPayload),
    createdAt: String(r.createdAt || new Date().toISOString()),
  };
}

export const notificationsApi = {
  getRealtimeStreamTicket(
    salonId: string,
  ): Promise<{ ticket: string; expiresInSeconds: number }> {
    return apiRequest<{ ticket: string; expiresInSeconds: number }>(
      ENDPOINTS.APPOINTMENTS.STREAM_TICKET,
      {
        method: 'POST',
        body: { salonId },
      },
    );
  },

  async getInbox(limit = 50): Promise<NotificationInboxResponse> {
    const raw = await apiRequest<unknown>(ENDPOINTS.NOTIFICATIONS.INBOX(limit), {
      method: 'GET',
    });
    const parsed = notificationInboxSchema.safeParse(raw);
    if (!parsed.success) {
      throw new Error('Unexpected notifications inbox format.');
    }
    return parsed.data;
  },

  markRead(payload: { all?: boolean; alertKeys?: string[] }) {
    return apiRequest<{ lastReadAt: string | null; readAlertKeys: string[] }>(
      ENDPOINTS.NOTIFICATIONS.MARK_READ,
      {
        method: 'PATCH',
        body: payload,
      },
    );
  },

  clearInbox() {
    return apiRequest<{ clearedBeforeAt: string | null }>(
      ENDPOINTS.NOTIFICATIONS.CLEAR,
      {
        method: 'POST',
        body: {},
      },
    );
  },

  dismissWhatsAppFailures(logIds: string[]) {
    return apiRequest<{ dismissedWaLogIds: string[] }>(
      ENDPOINTS.NOTIFICATIONS.DISMISS_WA_FAILURES,
      {
        method: 'PATCH',
        body: { logIds },
      },
    );
  },

  async getWhatsAppLogs(params: {
    salonId?: string;
    phone?: string;
    limit?: number;
  }): Promise<{ total: number; logs: WhatsAppLogEntry[] }> {
    const raw = await apiRequest<Record<string, unknown>>(
      ENDPOINTS.WHATSAPP.LOGS(params),
      { method: 'GET' },
    );
    const list = Array.isArray(raw?.logs)
      ? raw.logs
      : Array.isArray(raw)
        ? raw
        : [];
    const logs = list.map(normalizeLog);
    return {
      total: typeof raw?.total === 'number' ? raw.total : logs.length,
      logs,
    };
  },
};
