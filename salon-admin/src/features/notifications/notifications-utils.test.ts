import { describe, expect, it } from 'vitest';
import {
  buildActionRequiredItems,
  deriveActivityFromQueue,
  formatServiceNamesSummary,
  formatWaLogPreview,
  humanizeWhatsAppError,
  mapSseEventToAlert,
  upsertRealtimeAlert,
} from '@/features/notifications/utils/notification-mappers';
import type { QueueItem } from '@/features/desk/types';
import type { WhatsAppLogEntry } from '@/features/notifications/types';

describe('notifications SSE mappers, action required builder, and WA log helpers', () => {
  it('maps booking, arrival, cancellation, and silent sync SSE events accurately', () => {
    const newBooking = mapSseEventToAlert({
      type: 'NEW_BOOKING',
      timestamp: '2026-12-26T10:00:00.000Z',
      data: {
        id: 'appt-1',
        status: 'PENDING_ACCEPTANCE',
        customer: { name: 'Riya Sharma', phone: '+919876543210' },
        services: [{ name: 'Hair Spa' }],
        totalPrice: 999,
      },
    });
    expect(newBooking.shouldSurface).toBe(true);
    expect(newBooking.soundVariant).toBe('alert');
    expect(newBooking.alert?.severity).toBe('urgent');
    expect(newBooking.alert?.title).toContain('Riya Sharma');

    const checkin = mapSseEventToAlert({
      type: 'STATUS_UPDATED',
      data: {
        id: 'appt-2',
        status: 'CHECKED_IN',
        customer: { name: 'Aman' },
        serviceNameSnapshot: 'Haircut',
      },
    });
    expect(checkin.shouldSurface).toBe(true);
    expect(checkin.soundVariant).toBe('checkin');
    expect(checkin.alert?.category).toBe('FLOOR');

    const staffSync = mapSseEventToAlert({ type: 'STAFF_UPDATED', data: {} });
    expect(staffSync.shouldSurface).toBe(false);
    expect(staffSync.soundVariant).toBeNull();
  });

  it('collapses multiple failed WA logs into one clean alert, humanizes JSON errors, and derives today activity', () => {
    const now = new Date('2026-12-26T10:00:00.000Z').getTime();

    const quickReq: QueueItem = {
      id: 'q1',
      appointmentNumber: '101',
      status: 'PENDING_ACCEPTANCE',
      source: 'QUICK_BOOK',
      startAt: '2026-12-26T11:00:00.000Z',
      endAt: '2026-12-26T11:30:00.000Z',
      expiresAt: '2026-12-26T10:08:00.000Z',
      nextActionType: 'QUICK_EXPIRE',
      nextActionAt: '2026-12-26T10:08:00.000Z',
      customer: { id: 'c1', name: 'Neha', phone: '+919999888877' },
      stylist: { id: 's1', name: 'Vishnu' },
      services: [
        { id: 'sv1', serviceId: 'sv1', name: 'Blowdry', durationMinutes: 30, price: 400 },
      ],
      totalDurationMinutes: 30,
      totalPrice: 400,
    };

    const imminentCutoff: QueueItem = {
      ...quickReq,
      id: 'q2',
      appointmentNumber: '102',
      status: 'CONFIRMED',
      nextActionType: 'CUTOFF_10M',
      nextActionAt: '2026-12-26T10:02:00.000Z',
      customer: { id: 'c2', name: 'Priya', phone: '+918888777766' },
    };

    const failedLogs: WhatsAppLogEntry[] = [
      {
        id: 'wa-1',
        salonId: 'salon-1',
        phone: '+917777666655',
        direction: 'OUTBOUND',
        messageText: '*Reminder:* Your visit is at 3 PM',
        status: 'FAILED',
        errorCode: 190,
        errorMessage: '{"error":{"message":"Authentication Error","code":190,"type":"OAuthException"}}',
        hasRawPayload: false,
        createdAt: '2026-12-26T09:30:00.000Z',
      },
      {
        id: 'wa-2',
        salonId: 'salon-1',
        phone: '+917777666656',
        direction: 'OUTBOUND',
        messageText: 'Auto-canceled',
        status: 'FAILED',
        errorCode: 190,
        errorMessage: 'OAuthException',
        hasRawPayload: false,
        createdAt: '2026-12-26T09:40:00.000Z',
      },
    ];

    expect(
      humanizeWhatsAppError(failedLogs[0].errorMessage, failedLogs[0].errorCode),
    ).toContain('WhatsApp access token expired');

    const actions = buildActionRequiredItems({
      queueItems: [imminentCutoff],
      quickRequests: [quickReq],
      whatsappLogs: failedLogs,
      nowMs: now,
    });

    expect(actions.map((a) => a.kind)).toEqual([
      'CUTOFF_IMMINENT',
      'QUICK_REQUEST',
      'WHATSAPP_FAILED',
    ]);
    expect(actions[2].failedLogIds).toEqual(['wa-1', 'wa-2']);
    expect(actions[2].title).toContain('Missed WhatsApp Updates');
    expect(actions[2].badgeLabel).toBe('Call to Confirm');
    expect(actions[2].subtitle).not.toMatch(/token|OAuth|auth/i);

    // Dismissing both failed logs clears the grouped warning cleanly
    const afterDismiss = buildActionRequiredItems({
      queueItems: [],
      quickRequests: [],
      whatsappLogs: failedLogs,
      dismissedLogIds: new Set(['wa-1', 'wa-2']),
      nowMs: now,
    });
    expect(afterDismiss).toHaveLength(0);

    const feed = deriveActivityFromQueue([imminentCutoff, quickReq], []);
    expect(feed).toHaveLength(2);
    expect(feed[0].isRead).toBe(true);
  });

  it('cleans markdown and Google Maps URLs in WhatsApp message previews', () => {
    const cleaned = formatWaLogPreview(
      '*Booking Confirmed* at MP09! Directions: https://www.google.com/maps/dir/?api=1&destination=22.7,75.8',
    );
    expect(cleaned).toBe(
      'Booking Confirmed at MP09! Directions: [Google Maps Directions]',
    );
  });

  it('deduplicates repeated services, upserts stale status alerts, and enriches server WhatsApp failures', () => {
    expect(formatServiceNamesSummary(['Hair Cut', 'Hair Cut'])).toBe('2× Hair Cut');

    const initial = mapSseEventToAlert({
      type: 'NEW_BOOKING',
      timestamp: '2026-12-27T07:30:00.000Z',
      data: {
        id: 'appt-9',
        status: 'BOOKED',
        customer: { name: 'Trilok' },
        services: [{ name: 'Hair Cut' }, { name: 'Hair Cut' }],
      },
    });
    expect(initial.alert?.body).toContain('2× Hair Cut');

    const updated = mapSseEventToAlert({
      type: 'STATUS_UPDATED',
      timestamp: '2026-12-27T07:45:00.000Z',
      data: {
        id: 'appt-9',
        status: 'SEATED_IN_CHAIR',
        customer: { name: 'Trilok' },
        services: [{ name: 'Hair Cut' }, { name: 'Hair Cut' }],
      },
    });
    const upserted = upsertRealtimeAlert([initial.alert!], updated.alert!);
    expect(upserted).toHaveLength(1);
    expect(upserted[0].badgeText).toBe('In Chair');

    const actions = buildActionRequiredItems({
      queueItems: [],
      quickRequests: [],
      whatsappLogs: [],
      whatsappFailures: [
        {
          id: 'wa-f1',
          phone: '+917747032315',
          customerName: 'Trilok Shivhare',
          appointmentId: 'appt-9',
          appointmentNumber: 'BK-909',
          appointmentStartAt: '2026-12-27T09:45:00.000Z',
          serviceSummary: 'Hair Cut',
          errorCode: 131026,
          errorSummary: 'Client number is not reachable on WhatsApp',
          isAccountIssue: false,
          createdAt: '2026-12-27T07:46:00.000Z',
        },
      ],
    });
    expect(actions).toHaveLength(1);
    expect(actions[0].title).toContain('Trilok Shivhare');
    expect(actions[0].appointmentId).toBe('appt-9');
    expect(actions[0].errorDetails).toBe(
      'Client number is not reachable on WhatsApp',
    );
  });
});
