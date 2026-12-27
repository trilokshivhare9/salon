import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { NotificationsService } from '../../../../src/modules/salon-admin/notifications/notifications.service';
import {
  DismissWhatsAppFailuresDto,
  GetNotificationsQueryDto,
} from '../../../../src/modules/salon-admin/notifications/dto/notifications.dto';
import { PrismaService } from '../../../../src/database/prisma.service';
import { AppointmentEventsService } from '../../../../src/modules/salon-admin/appointments/events/appointment-events.service';

describe('NotificationsService & DTO Validation', () => {
  let service: NotificationsService;
  let prisma: any;
  let eventsService: any;

  const salonId = 'salon-1';

  beforeEach(async () => {
    prisma = {
      salonNotificationState: {
        findUnique: jest.fn(),
        upsert: jest.fn(),
      },
      appointment: {
        findMany: jest.fn(),
      },
      whatsAppLog: {
        findMany: jest.fn(),
      },
    };

    eventsService = {
      emitSalonEvent: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        { provide: PrismaService, useValue: prisma },
        { provide: AppointmentEventsService, useValue: eventsService },
      ],
    }).compile();

    service = module.get<NotificationsService>(NotificationsService);
  });

  describe('getInbox', () => {
    it('auto-resolves recovered or inactive WhatsApp failures and enriches active client failures', async () => {
      const now = Date.now();

      prisma.salonNotificationState.findUnique.mockResolvedValue({
        salonId,
        lastReadAt: new Date(now - 20 * 60 * 1000),
        clearedBeforeAt: new Date(now - 2 * 60 * 60 * 1000),
        readAlertKeys: [],
        dismissedWaLogIds: ['wa-dismissed'],
      });

      // First call = recentAppointments, second call = activeAppointments
      prisma.appointment.findMany
        .mockResolvedValueOnce([
          {
            id: 'appt-active',
            appointmentNumber: 'BK-101',
            status: 'BOOKED',
            source: 'WHATSAPP',
            startAt: new Date(now + 2 * 60 * 60 * 1000),
            createdAt: new Date(now - 10 * 60 * 1000),
            updatedAt: new Date(now - 5 * 60 * 1000),
            cancelledAt: null,
            cancellationReason: null,
            price: 400,
            salonUser: { user: { name: 'Riya Sharma', phone: '+919826011111' } },
            stylist: { id: 'st1', name: 'Vishnu' },
            service: { id: 's1', name: 'Hair Cut' },
            services: [
              { id: 'as1', serviceNameSnapshot: 'Hair Cut', price: 200, service: { name: 'Hair Cut' } },
              { id: 'as2', serviceNameSnapshot: 'Hair Cut', price: 200, service: { name: 'Hair Cut' } },
            ],
          },
          {
            id: 'appt-old-cleared',
            appointmentNumber: 'BK-100',
            status: 'COMPLETED',
            source: 'WALK_IN',
            startAt: new Date(now - 4 * 60 * 60 * 1000),
            createdAt: new Date(now - 4 * 60 * 60 * 1000),
            updatedAt: new Date(now - 3 * 60 * 60 * 1000),
            cancelledAt: null,
            cancellationReason: null,
            price: 200,
            salonUser: { user: { name: 'Old Guest', phone: '+919826099999' } },
            stylist: null,
            service: { id: 's1', name: 'Hair Cut' },
            services: [],
          },
        ])
        .mockResolvedValueOnce([
          {
            id: 'appt-active',
            appointmentNumber: 'BK-101',
            status: 'BOOKED',
            startAt: new Date(now + 2 * 60 * 60 * 1000),
            serviceNameSnapshot: 'Hair Cut',
            salonUser: { user: { name: 'Riya Sharma', phone: '+919826011111' } },
            service: { name: 'Hair Cut' },
            services: [{ serviceNameSnapshot: 'Hair Cut', service: { name: 'Hair Cut' } }],
          },
        ]);

      prisma.whatsAppLog.findMany.mockResolvedValue([
        // Dismissed -> ignored
        {
          id: 'wa-dismissed',
          phone: '+919826011111',
          status: 'FAILED',
          errorCode: 131026,
          errorMessage: 'undeliverable',
          createdAt: new Date(now - 30 * 60 * 1000),
        },
        // Active failure matched to Riya Sharma -> retained & enriched
        {
          id: 'wa-active-fail',
          phone: '+919826011111',
          status: 'FAILED',
          errorCode: 131026,
          errorMessage: '{"error":{"code":131026,"message":"Message undeliverable"}}',
          createdAt: new Date(now - 3 * 60 * 1000),
        },
        // Recovered phone failure (older than SENT for same phone) -> auto-resolved
        {
          id: 'wa-recovered-fail',
          phone: '+919826022222',
          status: 'FAILED',
          errorCode: 131047,
          errorMessage: 're-engagement',
          createdAt: new Date(now - 45 * 60 * 1000),
        },
        {
          id: 'wa-recovered-ok',
          phone: '+919826022222',
          status: 'SENT',
          errorCode: null,
          errorMessage: null,
          createdAt: new Date(now - 10 * 60 * 1000),
        },
        // Finished/cancelled phone without active booking -> auto-resolved
        {
          id: 'wa-stale-guest',
          phone: '+919826099999',
          status: 'FAILED',
          errorCode: 131026,
          errorMessage: 'undeliverable',
          createdAt: new Date(now - 30 * 60 * 1000),
        },
      ]);

      const inbox = await service.getInbox(salonId, 50);

      // Old cleared appointment excluded; active unread appointment preserved
      expect(inbox.feed).toHaveLength(1);
      expect(inbox.feed[0].id).toBe('notif-appt-active-BOOKED');
      expect(inbox.feed[0].isRead).toBe(false);

      // Only the genuine unresolved active failure surfaces with client context
      expect(inbox.whatsappFailures).toHaveLength(1);
      expect(inbox.whatsappFailures[0]).toMatchObject({
        id: 'wa-active-fail',
        phone: '+919826011111',
        customerName: 'Riya Sharma',
        appointmentId: 'appt-active',
        serviceSummary: 'Hair Cut',
        errorSummary: 'Client number is not reachable on WhatsApp',
        isAccountIssue: false,
      });
    });

    it('auto-resolves earlier #190 token outage once a newer salon SENT log succeeds', async () => {
      const now = Date.now();
      prisma.salonNotificationState.findUnique.mockResolvedValue(null);
      prisma.appointment.findMany.mockResolvedValue([]);
      prisma.whatsAppLog.findMany.mockResolvedValue([
        {
          id: 'wa-newer-ok',
          phone: '+919826000001',
          status: 'SENT',
          createdAt: new Date(now - 5 * 60 * 1000),
        },
        {
          id: 'wa-old-token-fail',
          phone: '+919826000002',
          status: 'FAILED',
          errorCode: 190,
          errorMessage: 'OAuthException session has expired',
          createdAt: new Date(now - 30 * 60 * 1000),
        },
      ]);

      const inbox = await service.getInbox(salonId, 50);
      expect(inbox.whatsappFailures).toHaveLength(0);
    });
  });

  describe('state mutations & SSE emit', () => {
    it('persists markRead, clearInbox, and dismissWhatsAppFailures cleanly and emits SSE', async () => {
      prisma.salonNotificationState.findUnique.mockResolvedValue({
        salonId,
        readAlertKeys: ['k1'],
        dismissedWaLogIds: ['wa-0'],
      });
      prisma.salonNotificationState.upsert.mockImplementation(
        async ({ create }: any) => create,
      );

      const readRes = await service.markRead(salonId, { alertKeys: ['k2'] });
      expect(readRes.readAlertKeys).toEqual(['k1', 'k2']);

      await service.clearInbox(salonId);
      const dismissRes = await service.dismissWhatsAppFailures(salonId, ['wa-1']);
      expect(dismissRes.dismissedWaLogIds).toEqual(['wa-0', 'wa-1']);

      expect(eventsService.emitSalonEvent).toHaveBeenCalledWith(
        salonId,
        'NOTIFICATIONS_UPDATED',
        expect.objectContaining({ action: 'DISMISSED_WA_FAILURES' }),
      );
    });
  });

  describe('DTO ValidationPipe', () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    });

    it('rejects invalid limit or empty logIds array', async () => {
      await expect(
        pipe.transform(
          { limit: 999 },
          { type: 'query', metatype: GetNotificationsQueryDto },
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        pipe.transform(
          { logIds: [] },
          { type: 'body', metatype: DismissWhatsAppFailuresDto },
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
