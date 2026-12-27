import {
  AppointmentStatus,
  formatCancellationReason,
  isTerminalAppointmentStatus,
  normalizeAppointmentStatus,
} from '@/config/booking-enums';
import { getCutoffBypassAction } from '@/features/desk/utils/appointment-actions';
import { resolveNextActionClock } from '@/features/bookings/utils/booking-filters';
import type { QueueItem } from '@/features/desk/types';
import type {
  ActionRequiredItem,
  AlertFeedItem,
  BackendNotificationFeedItem,
  BackendWhatsAppFailure,
  WhatsAppLogEntry,
} from '@/features/notifications/types';
import { formatTime12h } from '@/lib/utils/date-time';

export interface SseEventData {
  id?: string;
  appointmentNumber?: string;
  status?: string;
  source?: string;
  startAt?: string;
  startTime?: string;
  updatedAt?: string;
  cancelledAt?: string;
  totalPrice?: number;
  price?: number;
  cancellationReason?: string;
  reason?: string;
  clientEtaStatus?: string | null;
  customer?: { name?: string; phone?: string };
  user?: { name?: string; phone?: string };
  salonUser?: { user?: { name?: string; phone?: string } };
  stylist?: { name?: string };
  staff?: { name?: string };
  service?: { name?: string };
  serviceNameSnapshot?: string;
  services?: Array<{ name?: string; service?: { name?: string } }>;
}

export interface SseEventPayload {
  id?: number;
  type?: string;
  originatorClientId?: string;
  timestamp?: string;
  data?: SseEventData;
}

export interface MappedRealtimeAlert {
  shouldSurface: boolean;
  soundVariant: 'booking' | 'alert' | 'cancel' | 'checkin' | null;
  toastMessage?: string;
  toastTone?: 'success' | 'info' | 'error';
  alert?: AlertFeedItem;
}

export function formatServiceNamesSummary(names: Array<string | undefined | null>): string {
  const clean = names.map((n) => (n ? String(n).trim() : '')).filter(Boolean);
  if (clean.length === 0) return 'Salon Service';
  const counts = new Map<string, number>();
  for (const name of clean) {
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([name, count]) => (count > 1 ? `${count}× ${name}` : name))
    .join(', ');
}

function extractServiceLabel(appt?: SseEventData): string {
  if (!appt) return 'Salon Service';
  if (Array.isArray(appt.services) && appt.services.length > 0) {
    return formatServiceNamesSummary(
      appt.services.map((s) => s.name || s.service?.name),
    );
  }
  return appt.serviceNameSnapshot || appt.service?.name || 'Salon Service';
}

function extractClientName(appt?: SseEventData): string {
  return (
    appt?.customer?.name ||
    appt?.user?.name ||
    appt?.salonUser?.user?.name ||
    'Client'
  );
}

function formatSlotTimeLabel(isoOrHhmm?: string | null): string {
  if (!isoOrHhmm) return '';
  if (/^\d{1,2}:\d{2}/.test(isoOrHhmm)) {
    return formatTime12h(isoOrHhmm);
  }
  const dt = new Date(isoOrHhmm);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function extractTimeLabel(appt?: SseEventData): string {
  if (appt?.startTime) return formatTime12h(appt.startTime);
  const formatted = formatSlotTimeLabel(appt?.startAt);
  return formatted || 'Today';
}

/**
 * Translates a raw backend SSE event into a rich admin notification entry +
 * toast/chime instructions, while suppressing background sync noise.
 */
export function mapSseEventToAlert(payload: SseEventPayload): MappedRealtimeAlert {
  const type = String(payload?.type || '').toUpperCase();
  if (
    !type ||
    type === 'PING' ||
    type === 'STAFF_UPDATED' ||
    type === 'SERVICE_UPDATED' ||
    type === 'CUSTOMER_UPDATED' ||
    type === 'NOTIFICATIONS_UPDATED' ||
    type === 'WHATSAPP_DELIVERY_FAILED'
  ) {
    return { shouldSurface: false, soundVariant: null };
  }

  const appt = payload.data;
  const createdAt =
    appt?.cancelledAt || appt?.updatedAt || payload.timestamp || new Date().toISOString();
  const clientName = extractClientName(appt);
  const serviceName = extractServiceLabel(appt);
  const timeLabel = extractTimeLabel(appt);
  const stylistName = appt?.stylist?.name || appt?.staff?.name;
  const price = appt?.totalPrice ?? appt?.price;
  const pricePart = typeof price === 'number' && price > 0 ? ` · ₹${price}` : '';
  const phone = appt?.customer?.phone || appt?.user?.phone;

  if (type === 'NEW_BOOKING') {
    const isQuick =
      String(appt?.status || '').toUpperCase() === 'PENDING_ACCEPTANCE';
    const eventKey = `appt:${appt?.id || appt?.appointmentNumber || createdAt}:NEW_BOOKING`;
    return {
      shouldSurface: true,
      soundVariant: isQuick ? 'alert' : 'booking',
      toastTone: isQuick ? 'info' : 'success',
      toastMessage: isQuick
        ? `Urgent Quick Request from ${clientName}!`
        : `New booking: ${clientName} (${serviceName})`,
      alert: {
        id: `${eventKey}-${Date.now()}`,
        eventKey,
        category: 'BOOKING',
        severity: isQuick ? 'urgent' : 'success',
        badgeText: isQuick ? 'Quick Request' : 'New Booking',
        title: isQuick
          ? `Urgent Quick Request · ${clientName}`
          : `New Booking · ${clientName}`,
        body: `${serviceName}${pricePart} · ${timeLabel}${
          stylistName ? ` with ${stylistName}` : ''
        }`,
        appointmentId: appt?.id,
        customerPhone: phone,
        stylistName,
        createdAt,
        isRead: false,
      },
    };
  }

  const statusUpper = String(appt?.status || '').toUpperCase();
  if (
    type === 'BOOKING_CANCELLED' ||
    type === 'CANCELLED' ||
    type === 'BOOKING_REJECTED' ||
    type === 'REJECTED' ||
    (type === 'STATUS_UPDATED' &&
      (statusUpper === 'CANCELLED' || statusUpper === 'REJECTED'))
  ) {
    const isRejected = statusUpper === 'REJECTED' || type.includes('REJECT');
    const eventKey = `appt:${appt?.id || createdAt}:${statusUpper || 'CANCELLED'}`;
    const reason =
      formatCancellationReason(appt?.cancellationReason || appt?.reason) ||
      (isRejected ? 'Slot conflict or declined' : 'Cancelled');
    return {
      shouldSurface: true,
      soundVariant: 'cancel',
      toastTone: 'info',
      toastMessage: `${clientName}’s appointment was ${
        isRejected ? 'declined' : 'cancelled'
      }.`,
      alert: {
        id: `${eventKey}-${Date.now()}`,
        eventKey,
        category: 'CANCELLATION',
        severity: isRejected ? 'warning' : 'danger',
        badgeText: isRejected ? 'Declined' : 'Slot Freed',
        title: isRejected
          ? `Booking Declined · ${clientName}`
          : `Appointment Cancelled · ${clientName}`,
        body: `${serviceName} · ${timeLabel} (${reason})`,
        appointmentId: appt?.id,
        customerPhone: phone,
        stylistName,
        createdAt,
        isRead: false,
      },
    };
  }

  if (type === 'RESCHEDULED') {
    const eventKey = `appt:${appt?.id || createdAt}:RESCHEDULED`;
    return {
      shouldSurface: true,
      soundVariant: 'checkin',
      toastTone: 'info',
      toastMessage: `${clientName} rescheduled to ${timeLabel}.`,
      alert: {
        id: `${eventKey}-${Date.now()}`,
        eventKey,
        category: 'BOOKING',
        severity: 'info',
        badgeText: 'Rescheduled',
        title: `Booking Rescheduled · ${clientName}`,
        body: `Moved to ${timeLabel} · ${serviceName}`,
        appointmentId: appt?.id,
        customerPhone: phone,
        stylistName,
        createdAt,
        isRead: false,
      },
    };
  }

  if (type === 'STATUS_UPDATED') {
    const eventKey = `appt:${appt?.id || 'sys'}:${statusUpper}`;
    if (statusUpper === 'CHECKED_IN') {
      return {
        shouldSurface: true,
        soundVariant: 'checkin',
        toastTone: 'info',
        toastMessage: `${clientName} checked in at the lounge.`,
        alert: {
          id: `${eventKey}-${Date.now()}`,
          eventKey,
          category: 'FLOOR',
          severity: 'warning',
          badgeText: 'Checked In',
          title: `Client Arrived · ${clientName}`,
          body: `Waiting in lounge · ${serviceName}${
            stylistName ? ` (${stylistName})` : ''
          }`,
          appointmentId: appt?.id,
          customerPhone: phone,
          stylistName,
          createdAt,
          isRead: false,
        },
      };
    }
    if (statusUpper === 'ON_THE_WAY') {
      return {
        shouldSurface: true,
        soundVariant: 'checkin',
        toastTone: 'info',
        toastMessage: `${clientName} is on the way.`,
        alert: {
          id: `${eventKey}-${Date.now()}`,
          eventKey,
          category: 'FLOOR',
          severity: 'info',
          badgeText: 'On The Way',
          title: `Client En Route · ${clientName}`,
          body: `${serviceName} · ${timeLabel}`,
          appointmentId: appt?.id,
          customerPhone: phone,
          stylistName,
          createdAt,
          isRead: false,
        },
      };
    }
    if (statusUpper === 'SEATED_IN_CHAIR') {
      return {
        shouldSurface: true,
        soundVariant: null,
        alert: {
          id: `${eventKey}-${Date.now()}`,
          eventKey,
          category: 'FLOOR',
          severity: 'success',
          badgeText: 'In Chair',
          title: `Seated in Chair · ${clientName}`,
          body: `${timeLabel} · ${serviceName}${
            stylistName ? ` with ${stylistName}` : ''
          }`,
          appointmentId: appt?.id,
          customerPhone: phone,
          stylistName,
          createdAt,
          isRead: false,
        },
      };
    }
    if (statusUpper === 'CONFIRMED') {
      return {
        shouldSurface: true,
        soundVariant: null,
        alert: {
          id: `${eventKey}-${Date.now()}`,
          eventKey,
          category: 'BOOKING',
          severity: 'success',
          badgeText: 'Confirmed',
          title: `Confirmed · ${clientName} (${timeLabel})`,
          body: `${serviceName}${stylistName ? ` with ${stylistName}` : ''}`,
          appointmentId: appt?.id,
          customerPhone: phone,
          stylistName,
          createdAt,
          isRead: false,
        },
      };
    }
    if (statusUpper === 'COMPLETED') {
      return {
        shouldSurface: true,
        soundVariant: null,
        alert: {
          id: `${eventKey}-${Date.now()}`,
          eventKey,
          category: 'FLOOR',
          severity: 'success',
          badgeText: 'Completed',
          title: `Chair Freed · ${clientName}`,
          body: `Completed ${serviceName}${pricePart}`,
          appointmentId: appt?.id,
          customerPhone: phone,
          stylistName,
          createdAt,
          isRead: false,
        },
      };
    }
  }

  if (type === 'APPOINTMENT_UPDATED' && appt?.clientEtaStatus) {
    const eta = String(appt.clientEtaStatus).toUpperCase();
    const isUrgentEta =
      eta === 'RUNNING_LATE_10M' ||
      eta === 'RUNNING_LATE_20M' ||
      eta === 'CANCEL_REQUESTED';
    if (isUrgentEta) {
      const label =
        eta === 'RUNNING_LATE_20M'
          ? 'Running ~20m Late'
          : eta === 'RUNNING_LATE_10M'
            ? 'Running ~10m Late'
            : 'Requested Cancel';
      const eventKey = `eta:${appt?.id || createdAt}:${eta}`;
      return {
        shouldSurface: true,
        soundVariant: 'alert',
        toastTone: 'info',
        toastMessage: `${clientName}: ${label}`,
        alert: {
          id: `${eventKey}-${Date.now()}`,
          eventKey,
          category: 'FLOOR',
          severity: 'warning',
          badgeText: label,
          title: `ETA Update · ${clientName}`,
          body: `${label} for ${timeLabel} (${serviceName})`,
          appointmentId: appt?.id,
          customerPhone: phone,
          stylistName,
          createdAt,
          isRead: false,
        },
      };
    }
  }

  return { shouldSurface: false, soundVariant: null };
}

function buildStatusFeedMetadata(params: {
  statusRaw: string;
  client: string;
  timeStr: string;
  svcs: string;
  stylist?: string | null;
  price?: number;
  cancellationReason?: string | null;
}) {
  const status = normalizeAppointmentStatus(params.statusRaw);
  const stylistPart = params.stylist ? ` with ${params.stylist}` : '';

  let badgeText = 'Booked';
  let category: AlertFeedItem['category'] = 'BOOKING';
  let severity: AlertFeedItem['severity'] = 'info';
  let title = `${params.client} · ${params.timeStr}`;
  let body = `${params.svcs}${stylistPart}`;

  if (
    status === AppointmentStatus.CANCELLED ||
    status === AppointmentStatus.REJECTED
  ) {
    badgeText = status === AppointmentStatus.REJECTED ? 'Declined' : 'Cancelled';
    category = 'CANCELLATION';
    severity = 'danger';
    title = `${badgeText} · ${params.client}`;
    const friendlyReason = formatCancellationReason(params.cancellationReason);
    body = `${params.timeStr} · ${params.svcs}${friendlyReason ? ` (${friendlyReason})` : ''}`;
  } else if (status === AppointmentStatus.COMPLETED) {
    badgeText = 'Completed';
    category = 'FLOOR';
    severity = 'success';
    title = `Visit Completed · ${params.client}`;
    body = `${params.svcs} · ₹${params.price ?? 0}`;
  } else if (status === AppointmentStatus.SEATED_IN_CHAIR) {
    badgeText = 'In Chair';
    category = 'FLOOR';
    severity = 'success';
    title = `Seated in Chair · ${params.client}`;
    body = `${params.timeStr} · ${params.svcs}${stylistPart}`;
  } else if (status === AppointmentStatus.CHECKED_IN) {
    badgeText = 'Checked In';
    category = 'FLOOR';
    severity = 'warning';
    title = `Checked In · ${params.client}`;
    body = `${params.timeStr} · ${params.svcs}${stylistPart}`;
  } else if (status === AppointmentStatus.ON_THE_WAY) {
    badgeText = 'On The Way';
    category = 'FLOOR';
    severity = 'info';
    title = `On The Way · ${params.client}`;
    body = `${params.timeStr} · ${params.svcs}${stylistPart}`;
  } else if (status === AppointmentStatus.PENDING_ACCEPTANCE) {
    badgeText = 'Quick Request';
    category = 'BOOKING';
    severity = 'urgent';
    title = `Quick Request · ${params.client}`;
    body = `${params.timeStr} · ${params.svcs}${stylistPart}`;
  } else if (status === AppointmentStatus.PENDING_RESCHEDULE) {
    badgeText = 'Rescheduling';
    category = 'BOOKING';
    severity = 'warning';
    title = `Reschedule Proposed · ${params.client}`;
    body = `${params.timeStr} · ${params.svcs}${stylistPart}`;
  } else if (status === AppointmentStatus.CONFIRMED) {
    badgeText = 'Confirmed';
    category = 'BOOKING';
    severity = 'success';
    title = `Confirmed · ${params.client} (${params.timeStr})`;
    body = `${params.svcs}${stylistPart}`;
  }

  return { status, badgeText, category, severity, title, body };
}

export function mapServerFeedToAlerts(
  serverFeed: BackendNotificationFeedItem[],
): AlertFeedItem[] {
  return serverFeed.map((item) => {
    const svcs = formatServiceNamesSummary(item.services.map((s) => s.name));
    const timeStr = formatSlotTimeLabel(item.startAt) || 'Today';
    const meta = buildStatusFeedMetadata({
      statusRaw: item.status,
      client: item.customerName || 'Client',
      timeStr,
      svcs,
      stylist: item.stylistName,
      price: item.price,
      cancellationReason: item.cancellationReason,
    });

    return {
      id: item.id,
      eventKey: item.eventKey,
      category: meta.category,
      severity: meta.severity,
      badgeText: meta.badgeText,
      title: meta.title,
      body: meta.body,
      appointmentId: item.appointmentId,
      customerPhone: item.customerPhone,
      stylistName: item.stylistName || undefined,
      createdAt: item.eventAt || item.startAt,
      isRead: item.isRead,
    };
  });
}

/**
 * Computes live unresolved items requiring front-desk attention from queue bookings
 * and unresolved WhatsApp delivery failures.
 */
export function buildActionRequiredItems(params: {
  queueItems: QueueItem[];
  quickRequests: QueueItem[];
  whatsappLogs: WhatsAppLogEntry[];
  whatsappFailures?: BackendWhatsAppFailure[];
  dismissedLogIds?: Set<string>;
  nowMs?: number;
}): ActionRequiredItem[] {
  const nowMs = params.nowMs ?? Date.now();
  const seenAppts = new Set<string>();
  const allAppts: QueueItem[] = [];
  for (const item of [...params.quickRequests, ...params.queueItems]) {
    if (!item?.id || seenAppts.has(item.id)) continue;
    seenAppts.add(item.id);
    allAppts.push(item);
  }

  const actions: ActionRequiredItem[] = [];

  for (const b of allAppts) {
    const status = normalizeAppointmentStatus(b.status);
    const svcs = formatServiceNamesSummary(
      b.services?.map((s) => s.name) ?? [],
    );
    const timeStr = formatSlotTimeLabel(b.startAt);
    const clock = resolveNextActionClock(b, nowMs);

    if (status === AppointmentStatus.PENDING_ACCEPTANCE) {
      actions.push({
        id: `quick-${b.id}`,
        kind: 'QUICK_REQUEST',
        priority: 1,
        title: `Quick Request · ${b.customer?.name || 'Client'}`,
        subtitle: `${svcs}${b.stylist?.name ? ` with ${b.stylist.name}` : ''} at ${timeStr}`,
        badgeLabel: 'Quick Request',
        countdownText: clock.countdownText,
        tone: 'amber',
        appointmentId: b.id,
        customerName: b.customer?.name,
        customerPhone: b.customer?.phone,
        serviceSummary: svcs,
        stylistName: b.stylist?.name,
        createdAt: b.createdAt || b.startAt,
      });
      continue;
    }

    if (clock.urgent && clock.isCutoffAlert) {
      const bypass = getCutoffBypassAction(b.status, clock.actionType);
      actions.push({
        id: `cutoff-${b.id}`,
        kind: 'CUTOFF_IMMINENT',
        priority: 0,
        title: `${clock.badgeLabel} · ${b.customer?.name || 'Client'}`,
        subtitle: `${svcs} at ${timeStr} — client hasn’t confirmed on WhatsApp`,
        badgeLabel: clock.countdownText ? `Auto-cancel in ${clock.countdownText}` : 'Due Now',
        countdownText: clock.countdownText,
        tone: 'rose',
        appointmentId: b.id,
        customerName: b.customer?.name,
        customerPhone: b.customer?.phone,
        serviceSummary: svcs,
        stylistName: b.stylist?.name,
        nextBypassStatus: bypass?.nextStatus,
        nextBypassLabel: bypass?.label,
        nextBypassReason: bypass?.reason,
        createdAt: b.updatedAt || b.startAt,
      });
      continue;
    }

    const eta = String(b.clientEtaStatus || '').toUpperCase();
    if (
      !isTerminalAppointmentStatus(status) &&
      (eta === 'RUNNING_LATE_10M' ||
        eta === 'RUNNING_LATE_20M' ||
        eta === 'CANCEL_REQUESTED')
    ) {
      const etaLabel =
        eta === 'RUNNING_LATE_20M'
          ? 'Running ~20m Late'
          : eta === 'RUNNING_LATE_10M'
            ? 'Running ~10m Late'
            : 'Cancel Requested';
      actions.push({
        id: `eta-${b.id}`,
        kind: 'CLIENT_DELAY_OR_CANCEL',
        priority: 2,
        title: `${etaLabel} · ${b.customer?.name || 'Client'}`,
        subtitle: `${svcs} (${timeStr})${b.stylist?.name ? ` · ${b.stylist.name}` : ''}`,
        badgeLabel: etaLabel,
        tone: eta === 'CANCEL_REQUESTED' ? 'rose' : 'amber',
        appointmentId: b.id,
        customerName: b.customer?.name,
        customerPhone: b.customer?.phone,
        serviceSummary: svcs,
        stylistName: b.stylist?.name,
        createdAt: b.updatedAt || b.startAt,
      });
      continue;
    }

    if (status === AppointmentStatus.PENDING_RESCHEDULE) {
      actions.push({
        id: `resched-${b.id}`,
        kind: 'RESCHEDULE_PENDING',
        priority: 3,
        title: `Awaiting Reschedule Reply · ${b.customer?.name || 'Client'}`,
        subtitle: `${svcs} · Waiting for client to confirm new WhatsApp slot`,
        badgeLabel: 'Reschedule Sent',
        countdownText: clock.countdownText,
        tone: 'sky',
        appointmentId: b.id,
        customerName: b.customer?.name,
        customerPhone: b.customer?.phone,
        serviceSummary: svcs,
        stylistName: b.stylist?.name,
        createdAt: b.updatedAt || b.startAt,
      });
    }
  }

  // Prefer server-resolved, auto-cleaned WhatsApp failure records when provided
  if (params.whatsappFailures !== undefined) {
    const activeFailures = params.whatsappFailures.filter(
      (f) => !params.dismissedLogIds?.has(f.id),
    );
    const accountFailures = activeFailures.filter((f) => f.isAccountIssue);
    const clientFailures = activeFailures.filter((f) => !f.isAccountIssue);

    if (accountFailures.length > 0) {
      const sample = accountFailures[0];
      actions.push({
        id: 'wa-fail-account',
        kind: 'WHATSAPP_FAILED',
        priority: 2,
        title: 'WhatsApp Connection Needs Attention',
        subtitle:
          'Automated booking reminders could not deliver — check WhatsApp setup or call upcoming guests.',
        badgeLabel: 'Reconnect Needed',
        tone: 'rose',
        isAccountIssue: true,
        appointmentId: sample.appointmentId || undefined,
        customerName: sample.customerName || undefined,
        customerPhone: accountFailures.length === 1 ? sample.phone : undefined,
        errorDetails: sample.errorSummary,
        failedLogIds: accountFailures.map((f) => f.id),
        createdAt: sample.createdAt,
      });
    }

    // Group remaining per-client failures by client phone so each affected client gets rich context
    const byPhone = new Map<string, BackendWhatsAppFailure[]>();
    for (const f of clientFailures) {
      const list = byPhone.get(f.phone) || [];
      list.push(f);
      byPhone.set(f.phone, list);
    }

    for (const [phone, group] of byPhone.entries()) {
      const sample = group[0];
      const slotLabel = formatSlotTimeLabel(sample.appointmentStartAt);
      const who = sample.customerName || phone;
      const contextBits = [
        slotLabel ? `${slotLabel} visit` : null,
        sample.serviceSummary,
      ].filter(Boolean);

      actions.push({
        id: `wa-fail-${sample.id}`,
        kind: 'WHATSAPP_FAILED',
        priority: 3,
        title: `WhatsApp Update Didn’t Reach ${who}`,
        subtitle:
          contextBits.length > 0
            ? `${contextBits.join(' · ')} — automated reminder failed; confirm by phone.`
            : 'Automated booking reminder couldn’t deliver — please confirm by phone.',
        badgeLabel: 'Call to Confirm',
        tone: 'amber',
        appointmentId: sample.appointmentId || undefined,
        customerName: sample.customerName || undefined,
        customerPhone: phone,
        errorDetails: sample.errorSummary,
        failedLogIds: group.map((g) => g.id),
        createdAt: sample.createdAt,
      });
    }

    return actions.sort((a, b) => a.priority - b.priority);
  }

  // Fallback path (when server inbox isn't provided, e.g. isolated unit tests)
  const dayAgoMs = nowMs - 24 * 60 * 60 * 1000;
  const recentFailedLogs = params.whatsappLogs.filter((log) => {
    if (log.status !== 'FAILED') return false;
    if (params.dismissedLogIds?.has(log.id)) return false;
    const t = new Date(log.createdAt).getTime();
    return Number.isNaN(t) || t >= dayAgoMs;
  });

  if (recentFailedLogs.length > 0) {
    const sample = recentFailedLogs[0];
    const uniquePhones = new Set(recentFailedLogs.map((l) => l.phone)).size;

    actions.push({
      id: 'wa-fail-group',
      kind: 'WHATSAPP_FAILED',
      priority: 3,
      title:
        uniquePhones === 1
          ? 'WhatsApp Update Didn’t Reach Client'
          : `${uniquePhones} Clients Missed WhatsApp Updates Today`,
      subtitle:
        uniquePhones === 1
          ? 'Automated booking reminder couldn’t deliver — please confirm by phone.'
          : 'Automated reminders couldn’t deliver today — please call upcoming clients directly to confirm.',
      badgeLabel: 'Call to Confirm',
      tone: 'amber',
      customerPhone: uniquePhones === 1 ? sample.phone : undefined,
      errorDetails: humanizeWhatsAppError(sample.errorMessage, sample.errorCode),
      failedLogIds: recentFailedLogs.map((l) => l.id),
      createdAt: sample.createdAt,
    });
  }

  return actions.sort((a, b) => a.priority - b.priority);
}

/**
 * Parses raw Meta/WhatsApp API JSON error payloads into plain human English.
 */
export function humanizeWhatsAppError(
  rawError?: string | null,
  errorCode?: number | null,
): string {
  let code = errorCode ?? null;
  let message = String(rawError || '').trim();

  if (message.startsWith('{')) {
    try {
      const parsed = JSON.parse(message) as {
        error?: { message?: string; code?: number; type?: string };
        message?: string;
        code?: number;
      };
      const inner = parsed.error || parsed;
      if (inner.code && !code) code = Number(inner.code);
      if (inner.message) message = String(inner.message);
    } catch {
      // Keep string fallback cleanly truncated below
    }
  }

  const lower = message.toLowerCase();
  if (
    code === 190 ||
    lower.includes('oauthexception') ||
    lower.includes('authentication error') ||
    lower.includes('access token') ||
    lower.includes('session has expired')
  ) {
    return 'WhatsApp access token expired — reconnect WhatsApp account';
  }
  if (code === 131026 || lower.includes('undeliverable')) {
    return 'Client number is not reachable on WhatsApp';
  }
  if (code === 131047 || lower.includes('re-engagement')) {
    return 'Outside 24h customer WhatsApp window (requires approved template)';
  }
  if (code === 131030 || lower.includes('allowed list')) {
    return 'Recipient phone is not in WhatsApp sandbox test list';
  }

  const clean = message.replace(/[{}"]/g, '').trim();
  if (!clean) return 'WhatsApp API could not deliver this message';
  return clean.length > 90 ? `${clean.slice(0, 87)}...` : clean;
}

/**
 * Upserts a live SSE alert into state so each booking reflects its latest state cleanly.
 */
export function upsertRealtimeAlert(
  prev: AlertFeedItem[],
  next: AlertFeedItem,
  maxItems = 80,
): AlertFeedItem[] {
  const withoutStale = prev.filter(
    (item) =>
      item.eventKey !== next.eventKey &&
      (!next.appointmentId || item.appointmentId !== next.appointmentId),
  );
  return [next, ...withoutStale].slice(0, maxItems);
}

/**
 * Derives clean today-activity feed entries from live appointments when
 * needed and updates older status entries for the same appointment cleanly.
 */
export function deriveActivityFromQueue(
  queueItems: QueueItem[],
  existingAlerts: AlertFeedItem[],
  clearedBeforeAt?: string | null,
): AlertFeedItem[] {
  const clearedMs = clearedBeforeAt ? new Date(clearedBeforeAt).getTime() : null;
  const byApptId = new Map<string, AlertFeedItem>();
  const nonApptAlerts: AlertFeedItem[] = [];

  for (const existing of existingAlerts) {
    if (existing.appointmentId) {
      byApptId.set(existing.appointmentId, existing);
    } else {
      nonApptAlerts.push(existing);
    }
  }

  for (const b of queueItems) {
    if (!b?.id) continue;
    const rawEventTs =
      b.cancelledAt || b.updatedAt || b.createdAt || b.startAt || new Date().toISOString();
    const rawEventMs = new Date(rawEventTs).getTime();
    if (
      clearedMs !== null &&
      !Number.isNaN(clearedMs) &&
      !Number.isNaN(rawEventMs) &&
      rawEventMs <= clearedMs
    ) {
      continue;
    }

    const svcs = formatServiceNamesSummary(b.services?.map((s) => s.name) ?? []);
    const timeStr = formatSlotTimeLabel(b.startAt);
    const meta = buildStatusFeedMetadata({
      statusRaw: b.status,
      client: b.customer?.name || 'Client',
      timeStr,
      svcs,
      stylist: b.stylist?.name,
      price: b.totalPrice,
      cancellationReason: b.cancellationReason,
    });

    const expectedEventKey = `appt:${b.id}:${meta.status}`;
    const existing = byApptId.get(b.id);
    if (existing && existing.eventKey.startsWith(expectedEventKey)) {
      continue;
    }

    const safeCreatedAt =
      !Number.isNaN(rawEventMs) && rawEventMs <= Date.now()
        ? new Date(rawEventMs).toISOString()
        : b.createdAt || new Date().toISOString();

    byApptId.set(b.id, {
      id: existing?.id || `queue-act-${b.id}`,
      eventKey: expectedEventKey,
      category: meta.category,
      severity: meta.severity,
      badgeText: meta.badgeText,
      title: meta.title,
      body: meta.body,
      appointmentId: b.id,
      customerPhone: b.customer?.phone,
      stylistName: b.stylist?.name,
      createdAt: safeCreatedAt,
      isRead: existing ? existing.isRead : true,
    });
  }

  return [...Array.from(byApptId.values()), ...nonApptAlerts].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

/**
 * Cleans markdown and Google Maps URLs from WhatsApp logs for readable previews.
 */
export function formatWaLogPreview(rawText = ''): string {
  if (!rawText) return 'Interactive button / template message';
  const clean = String(rawText)
    .replace(/https?:\/\/www\.google\.com\/maps\/dir\/\S+/gi, '[Google Maps Directions]')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.length > 170 ? `${clean.slice(0, 167)}...` : clean;
}

export function formatRelativeTime(isoDate: string, nowMs = Date.now()): string {
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return 'Just now';
  const diffSecs = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSecs < 45) return 'Just now';
  const mins = Math.floor(diffSecs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}
