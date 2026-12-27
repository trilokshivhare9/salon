import { Injectable, Optional, Inject, forwardRef } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { AppointmentEventsService } from '../appointments/events/appointment-events.service';

const SUCCESS_WA_STATUSES = new Set(['SENT', 'DELIVERED', 'READ']);
const MAX_STATE_IDS = 200;

export interface EnrichedWhatsAppFailure {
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

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(forwardRef(() => AppointmentEventsService))
    private readonly eventsService?: AppointmentEventsService,
  ) {}

  private normalizePhoneTail(phone?: string | null): string {
    const digits = String(phone || '').replace(/\D/g, '');
    return digits.length >= 10 ? digits.slice(-10) : digits;
  }

  private toStringArray(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    return value.map((item) => String(item)).filter(Boolean);
  }

  private humanizeWhatsAppError(
    rawError?: string | null,
    errorCode?: number | null,
  ): { summary: string; isAccountIssue: boolean; resolvedCode: number | null } {
    let code = errorCode ?? null;
    let message = String(rawError || '').trim();

    if (message.startsWith('{')) {
      try {
        const parsed = JSON.parse(message) as {
          error?: { message?: string; code?: number };
          message?: string;
          code?: number;
        };
        const inner = parsed.error || parsed;
        if (inner.code && !code) code = Number(inner.code);
        if (inner.message) message = String(inner.message);
      } catch {
        // Use trimmed string below
      }
    }

    const lower = message.toLowerCase();
    if (
      code === 190 ||
      lower.includes('oauthexception') ||
      lower.includes('authentication error') ||
      lower.includes('access token') ||
      lower.includes('session has expired') ||
      lower.includes('no whatsapp phone id')
    ) {
      return {
        summary:
          'WhatsApp access token expired or disconnected — reconnect WhatsApp account',
        isAccountIssue: true,
        resolvedCode: code,
      };
    }

    if (code === 131026 || lower.includes('undeliverable')) {
      return {
        summary: 'Client number is not reachable on WhatsApp',
        isAccountIssue: false,
        resolvedCode: code,
      };
    }

    if (code === 131047 || lower.includes('re-engagement')) {
      return {
        summary: 'Outside 24h WhatsApp customer window (approved template required)',
        isAccountIssue: false,
        resolvedCode: code,
      };
    }

    if (code === 131030 || lower.includes('allowed list')) {
      return {
        summary: 'Recipient phone is not in WhatsApp test allowlist',
        isAccountIssue: false,
        resolvedCode: code,
      };
    }

    const clean = message.replace(/[{}"]/g, '').trim();
    return {
      summary: clean
        ? clean.length > 110
          ? `${clean.slice(0, 107)}...`
          : clean
        : 'WhatsApp could not deliver this update',
      isAccountIssue: false,
      resolvedCode: code,
    };
  }

  private emitUpdated(salonId: string, action: string): void {
    this.eventsService?.emitSalonEvent(salonId, 'NOTIFICATIONS_UPDATED', {
      action,
    });
  }

  async getInbox(salonId: string, limit = 50) {
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 50));
    const now = new Date();
    const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const twoDaysAgo = new Date(now.getTime() - 48 * 60 * 60 * 1000);

    const [stateRow, recentAppointments, recentWaLogs, activeAppointments] =
      await Promise.all([
        this.prisma.salonNotificationState.findUnique({ where: { salonId } }),
        this.prisma.appointment.findMany({
          where: {
            salonId,
            updatedAt: { gte: twoDaysAgo },
          },
          include: {
            salonUser: {
              include: {
                user: { select: { name: true, phone: true } },
              },
            },
            stylist: { select: { id: true, name: true } },
            service: { select: { id: true, name: true } },
            services: {
              orderBy: { orderIndex: 'asc' },
              include: { service: { select: { id: true, name: true } } },
            },
          },
          orderBy: { updatedAt: 'desc' },
          take: safeLimit,
        }),
        this.prisma.whatsAppLog.findMany({
          where: {
            salonId,
            direction: 'OUTBOUND',
            createdAt: { gte: dayAgo },
          },
          orderBy: { createdAt: 'desc' },
          take: 100,
        }),
        this.prisma.appointment.findMany({
          where: {
            salonId,
            status: {
              notIn: ['COMPLETED', 'CANCELLED', 'REJECTED'],
            },
          },
          include: {
            salonUser: {
              include: {
                user: { select: { name: true, phone: true } },
              },
            },
            service: { select: { name: true } },
            services: {
              orderBy: { orderIndex: 'asc' },
              include: { service: { select: { name: true } } },
            },
          },
          orderBy: { startAt: 'asc' },
          take: 100,
        }),
      ]);

    const clearedBeforeMs = stateRow?.clearedBeforeAt
      ? stateRow.clearedBeforeAt.getTime()
      : null;
    const lastReadMs = stateRow?.lastReadAt
      ? stateRow.lastReadAt.getTime()
      : null;
    const readKeySet = new Set(this.toStringArray(stateRow?.readAlertKeys));
    const dismissedSet = new Set(this.toStringArray(stateRow?.dismissedWaLogIds));

    // Track newest successful outbound messages for auto-resolution of stale errors
    let latestSalonSuccessMs = 0;
    const latestPhoneSuccessMs = new Map<string, number>();
    for (const log of recentWaLogs) {
      if (!SUCCESS_WA_STATUSES.has(String(log.status).toUpperCase())) continue;
      const ms = new Date(log.createdAt).getTime();
      if (ms > latestSalonSuccessMs) latestSalonSuccessMs = ms;
      const tail = this.normalizePhoneTail(log.phone);
      if (tail && ms > (latestPhoneSuccessMs.get(tail) ?? 0)) {
        latestPhoneSuccessMs.set(tail, ms);
      }
    }

    // Index active upcoming appointments by client phone tail
    const activeByPhone = new Map<string, (typeof activeAppointments)[number]>();
    for (const appt of activeAppointments) {
      const tail = this.normalizePhoneTail(appt.salonUser?.user?.phone);
      if (tail && !activeByPhone.has(tail)) {
        activeByPhone.set(tail, appt);
      }
    }

    // Build unresolved, context-rich WhatsApp delivery failures
    const whatsappFailures: EnrichedWhatsAppFailure[] = [];
    for (const log of recentWaLogs) {
      if (String(log.status).toUpperCase() !== 'FAILED') continue;
      if (dismissedSet.has(log.id)) continue;

      const failedMs = new Date(log.createdAt).getTime();
      const tail = this.normalizePhoneTail(log.phone);
      const { summary, isAccountIssue, resolvedCode } =
        this.humanizeWhatsAppError(log.errorMessage, log.errorCode);

      if (isAccountIssue) {
        if (latestSalonSuccessMs > failedMs) continue;
      } else {
        if (tail && (latestPhoneSuccessMs.get(tail) ?? 0) > failedMs) continue;
      }

      const matchedAppt = tail ? activeByPhone.get(tail) : undefined;
      if (!isAccountIssue && !matchedAppt) {
        // Past / already-cancelled / finished appointment no longer needs call follow-up
        continue;
      }

      const svcSummary = matchedAppt
        ? Array.isArray(matchedAppt.services) && matchedAppt.services.length > 0
          ? matchedAppt.services
              .map((s) => s.serviceNameSnapshot || s.service?.name)
              .filter(Boolean)
              .join(' + ')
          : matchedAppt.serviceNameSnapshot || matchedAppt.service?.name || null
        : null;

      whatsappFailures.push({
        id: log.id,
        phone: log.phone,
        customerName: matchedAppt?.salonUser?.user?.name || null,
        appointmentId: matchedAppt?.id || null,
        appointmentNumber: matchedAppt?.appointmentNumber || null,
        appointmentStartAt: matchedAppt?.startAt
          ? matchedAppt.startAt.toISOString()
          : null,
        serviceSummary: svcSummary,
        errorCode: resolvedCode,
        errorSummary: summary,
        isAccountIssue,
        createdAt: log.createdAt.toISOString(),
      });
    }

    // Map appointment activity feed using actual event timestamps & synced read state
    const feed = recentAppointments
      .map((appt) => {
        const eventAt = appt.cancelledAt || appt.updatedAt || appt.createdAt;
        const eventMs = eventAt.getTime();
        if (clearedBeforeMs !== null && eventMs <= clearedBeforeMs) {
          return null;
        }
        const statusUpper = String(appt.status || 'BOOKED').toUpperCase();
        const eventKey = `appt:${appt.id}:${statusUpper}`;
        const versionKey = `${eventKey}:${eventAt.toISOString()}`;
        const isRead =
          (lastReadMs !== null && eventMs <= lastReadMs) ||
          readKeySet.has(versionKey) ||
          readKeySet.has(eventKey);

        const services =
          Array.isArray(appt.services) && appt.services.length > 0
            ? appt.services.map((s) => ({
                id: s.id,
                name: s.serviceNameSnapshot || s.service?.name || 'Service',
                price: Number(s.price || 0),
              }))
            : [
                {
                  id: 'primary',
                  name: appt.serviceNameSnapshot || appt.service?.name || 'Service',
                  price: Number(appt.price || 0),
                },
              ];

        return {
          id: `notif-${appt.id}-${statusUpper}`,
          eventKey: versionKey,
          appointmentId: appt.id,
          appointmentNumber: appt.appointmentNumber,
          status: statusUpper,
          source: appt.source,
          startAt: appt.startAt.toISOString(),
          eventAt: eventAt.toISOString(),
          price: Number(appt.price || 0),
          cancellationReason: appt.cancellationReason || null,
          customerName: appt.salonUser?.user?.name || 'Client',
          customerPhone: appt.salonUser?.user?.phone || '',
          stylistName: appt.stylist?.name || null,
          services,
          isRead,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    return {
      state: {
        lastReadAt: stateRow?.lastReadAt?.toISOString() ?? null,
        clearedBeforeAt: stateRow?.clearedBeforeAt?.toISOString() ?? null,
        readAlertKeys: Array.from(readKeySet),
        dismissedWaLogIds: Array.from(dismissedSet),
      },
      feed,
      whatsappFailures,
    };
  }

  async markRead(
    salonId: string,
    payload: { all?: boolean; alertKeys?: string[] },
  ) {
    const existing = await this.prisma.salonNotificationState.findUnique({
      where: { salonId },
    });

    const now = new Date();
    const existingKeys = this.toStringArray(existing?.readAlertKeys);
    const nextKeys = payload.all
      ? []
      : Array.from(
          new Set([...existingKeys, ...(payload.alertKeys || [])]),
        ).slice(-MAX_STATE_IDS);

    const updated = await this.prisma.salonNotificationState.upsert({
      where: { salonId },
      create: {
        salonId,
        lastReadAt: payload.all ? now : null,
        readAlertKeys: nextKeys,
        dismissedWaLogIds: [],
      },
      update: {
        ...(payload.all ? { lastReadAt: now } : {}),
        readAlertKeys: nextKeys,
      },
    });

    this.emitUpdated(salonId, payload.all ? 'MARK_ALL_READ' : 'MARK_READ');

    return {
      lastReadAt: updated.lastReadAt?.toISOString() ?? null,
      readAlertKeys: this.toStringArray(updated.readAlertKeys),
    };
  }

  async clearInbox(salonId: string) {
    const now = new Date();
    const updated = await this.prisma.salonNotificationState.upsert({
      where: { salonId },
      create: {
        salonId,
        lastReadAt: now,
        clearedBeforeAt: now,
        readAlertKeys: [],
        dismissedWaLogIds: [],
      },
      update: {
        lastReadAt: now,
        clearedBeforeAt: now,
        readAlertKeys: [],
      },
    });

    this.emitUpdated(salonId, 'CLEARED');

    return {
      clearedBeforeAt: updated.clearedBeforeAt?.toISOString() ?? null,
    };
  }

  async dismissWhatsAppFailures(salonId: string, logIds: string[]) {
    const existing = await this.prisma.salonNotificationState.findUnique({
      where: { salonId },
    });

    const merged = Array.from(
      new Set([
        ...this.toStringArray(existing?.dismissedWaLogIds),
        ...logIds.map((id) => String(id).trim()).filter(Boolean),
      ]),
    ).slice(-MAX_STATE_IDS);

    const updated = await this.prisma.salonNotificationState.upsert({
      where: { salonId },
      create: {
        salonId,
        readAlertKeys: [],
        dismissedWaLogIds: merged,
      },
      update: {
        dismissedWaLogIds: merged,
      },
    });

    this.emitUpdated(salonId, 'DISMISSED_WA_FAILURES');

    return {
      dismissedWaLogIds: this.toStringArray(updated.dismissedWaLogIds),
    };
  }
}
