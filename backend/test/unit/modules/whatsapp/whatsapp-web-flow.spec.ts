import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
} from '@nestjs/common';
import {
  AppointmentStatus,
  BookingSource,
  ConversationState,
  SalonStatus,
  ServiceGender,
} from '@prisma/client';
import { DateTime } from 'luxon';
import { HttpException, HttpStatus } from '@nestjs/common';
import { of, lastValueFrom } from 'rxjs';
import { WhatsAppWebFlowSessionService } from '../../../../src/modules/channels/whatsapp/web-flow/session/whatsapp-web-flow-session.service';
import { WhatsAppWebFlowSessionStore } from '../../../../src/modules/channels/whatsapp/web-flow/session/whatsapp-web-flow-session.store';
import {
  hashSessionToken,
  maskTokenForLogs,
} from '../../../../src/modules/channels/whatsapp/web-flow/session/whatsapp-web-flow-token.util';
import { WhatsAppWebFlowRateLimitGuard } from '../../../../src/modules/channels/whatsapp/web-flow/guards/whatsapp-web-flow-rate-limit.guard';
import { WhatsAppWebFlowHeadersInterceptor } from '../../../../src/modules/channels/whatsapp/web-flow/guards/whatsapp-web-flow-headers.interceptor';
import { WhatsAppWebFlowService } from '../../../../src/modules/channels/whatsapp/web-flow/whatsapp-web-flow.service';
import { BookingAction } from '../../../../src/modules/channels/whatsapp/actions/booking.action';
import { WhatsAppActionHandlerService } from '../../../../src/modules/channels/whatsapp/services/whatsapp-action-handler.service';

const SALON_ID = 'salon-wf-1';
const PHONE = '919876543210';
const PHONE_NUMBER_ID = 'pn-id-123';
const CONV_ID = 'conv-wf-1';
const TZ = 'Asia/Kolkata';

function createConfigMock(values: Record<string, any> = {}) {
  return {
    get: jest.fn((key: string) => values[key]),
  } as any;
}

function createRedisMock(ready = false) {
  const store = new Map<string, string>();
  return {
    store,
    isReady: jest.fn(() => ready),
    client: {
      get: jest.fn(async (k: string) => store.get(k) ?? null),
      set: jest.fn(async (k: string, v: string, ...rest: any[]) => {
        if (rest.includes('NX') && store.has(k)) {
          return null;
        }
        store.set(k, v);
        return 'OK';
      }),
      del: jest.fn(async (...keys: string[]) => {
        let count = 0;
        for (const k of keys) {
          if (store.delete(k)) count += 1;
        }
        return count;
      }),
      incr: jest.fn(async (k: string) => {
        const next = Number(store.get(k) || '0') + 1;
        store.set(k, String(next));
        return next;
      }),
      expire: jest.fn(async () => 1),
    },
  } as any;
}

function buildSalonRecord() {
  return {
    id: SALON_ID,
    name: 'Luxury Studio',
    slug: 'luxury-studio',
    city: 'Indore',
    address: 'Vijay Nagar',
    phone: '+919999900000',
    logoUrl: null,
    timezone: TZ,
    status: SalonStatus.ACTIVE,
    maxAdvanceDays: 3,
    allowSpecificStylist: true,
    whatsappAccount: { phoneNumberId: PHONE_NUMBER_ID, displayPhoneNumber: '+917999817743' },
    serviceCategories: [{ id: 'cat-hair', name: 'Hair & Styling' }],
    services: [
      {
        id: 'svc-haircut',
        name: 'Haircut',
        description: 'Classic cut',
        price: 300,
        durationMinutes: 30,
        category: 'Hair & Styling',
        categoryId: 'cat-hair',
        targetGender: ServiceGender.MALE,
        serviceCategory: { id: 'cat-hair', name: 'Hair & Styling' },
      },
      {
        id: 'svc-beard',
        name: 'Beard Trim',
        description: null,
        price: 200,
        durationMinutes: 20,
        category: 'Hair & Styling',
        categoryId: 'cat-hair',
        targetGender: ServiceGender.MALE,
        serviceCategory: { id: 'cat-hair', name: 'Hair & Styling' },
      },
    ],
    stylists: [
      {
        id: 'stylist-1',
        name: 'Aarav',
        profileImageUrl: null,
        services: [{ serviceId: 'svc-haircut' }, { serviceId: 'svc-beard' }],
      },
    ],
    staff: [
      { id: 'stylist-1', name: 'Aarav' },
    ],
  };
}

describe('WhatsApp Web-Flow Booking System', () => {
  const prevEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...prevEnv };
    jest.restoreAllMocks();
  });

  describe('WhatsAppWebFlowSessionService (AES-256-GCM & Receipts)', () => {
    it('encrypts and verifies a 24h session token with intact customerPhone & salonId', () => {
      const sessionSvc = new WhatsAppWebFlowSessionService(
        createConfigMock({ 'whatsapp.webFlowSecret': 'test-web-flow-secret-123' }),
        createRedisMock(false),
      );

      const { token, payload } = sessionSvc.createToken({
        salonId: SALON_ID,
        salonSlug: 'luxury-studio',
        customerPhone: PHONE,
        phoneNumberId: PHONE_NUMBER_ID,
        conversationId: CONV_ID,
      });

      expect(token.split('.')).toHaveLength(3);
      const decoded = sessionSvc.verifyToken(token);
      expect(decoded.salonId).toBe(SALON_ID);
      expect(decoded.customerPhone).toBe(PHONE);
      expect(decoded.nonce).toBe(payload.nonce);
      expect(decoded.exp - Date.now()).toBeGreaterThan(23 * 60 * 60 * 1000);
    });

    it('rejects tampered or malformed tokens cleanly', () => {
      const sessionSvc = new WhatsAppWebFlowSessionService(
        createConfigMock({ 'whatsapp.webFlowSecret': 'test-web-flow-secret-123' }),
        createRedisMock(false),
      );

      const { token } = sessionSvc.createToken({
        salonId: SALON_ID,
        salonSlug: 'luxury-studio',
        customerPhone: PHONE,
        phoneNumberId: PHONE_NUMBER_ID,
        conversationId: CONV_ID,
      });

      const tampered = `${token.slice(0, -3)}xxx`;
      expect(() => sessionSvc.verifyToken(tampered)).toThrow(BadRequestException);
      expect(() => sessionSvc.verifyToken('invalid-token')).toThrow(BadRequestException);
    });

    it('rejects expired tokens (>24h) with GoneException', () => {
      const sessionSvc = new WhatsAppWebFlowSessionService(
        createConfigMock({ 'whatsapp.webFlowSecret': 'test-web-flow-secret-123' }),
        createRedisMock(false),
      );

      const realNow = Date.now;
      jest.spyOn(Date, 'now').mockReturnValue(realNow() - 25 * 60 * 60 * 1000);
      const { token } = sessionSvc.createToken({
        salonId: SALON_ID,
        salonSlug: 'luxury-studio',
        customerPhone: PHONE,
        phoneNumberId: PHONE_NUMBER_ID,
        conversationId: CONV_ID,
      });
      jest.restoreAllMocks();

      expect(() => sessionSvc.verifyToken(token)).toThrow(GoneException);
    });

    it('enforces single-flight lock & stores 24h receipt idempotently', async () => {
      const sessionSvc = new WhatsAppWebFlowSessionService(
        createConfigMock({ 'whatsapp.webFlowSecret': 'test-secret' }),
        createRedisMock(false),
      );

      await sessionSvc.assertLockOrThrow('nonce-1');
      await expect(sessionSvc.assertLockOrThrow('nonce-1')).rejects.toThrow(ConflictException);
      await sessionSvc.releaseSubmitLock('nonce-1');
      await expect(sessionSvc.assertLockOrThrow('nonce-1')).resolves.toBeUndefined();

      const receipt = { appointmentId: 'apt-1', appointmentNumber: 'APT-01' } as any;
      await sessionSvc.markConsumedWithReceipt('nonce-1', receipt);
      await expect(sessionSvc.getReceipt('nonce-1')).resolves.toEqual(receipt);
    });
  });

  describe('WhatsAppWebFlowService & BookingAction Opt-In', () => {
    function setupService(options: {
      enabled?: string;
      salonUser?: any;
      user?: any;
      activeApt?: any;
      createdApt?: any;
      services?: any[];
      stylists?: any[];
    } = {}) {
      const config = createConfigMock({
        'whatsapp.webFlowEnabled': options.enabled ?? 'false',
        'whatsapp.webFlowBaseUrl': 'https://styleslot.ngrok.dev',
        'whatsapp.webFlowSecret': 'unit-test-secret',
      });
      const sessionEngine = new WhatsAppWebFlowSessionService(config, createRedisMock(false));
      const salon = buildSalonRecord();
      if (options.services) salon.services = options.services;
      if (options.stylists) salon.stylists = options.stylists;

      const prisma = {
        salon: { findUnique: jest.fn(async () => salon) },
        user: {
          findFirst: jest.fn(async () => options.user ?? { id: 'usr-1', name: 'Valued Client', phone: PHONE }),
          update: jest.fn(async ({ data }: any) => ({ id: 'usr-1', ...data })),
        },
        salonUser: {
          findUnique: jest.fn(async () => options.salonUser ?? { id: 'su-1', gender: ServiceGender.MALE, isBookingBlocked: false, yearlyNoShowCount: 0 }),
          update: jest.fn(async ({ data }: any) => ({ id: 'su-1', ...data })),
        },
        appointment: {
          findFirst: jest.fn(async () => options.activeApt ?? null),
        },
      } as any;

      const availabilityService = {
        getQualifiedStylists: jest.fn(async () => [salon.stylists[0]]),
        getAvailableSlots: jest.fn(async () => ({
          date: '2026-12-23',
          salonTimezone: TZ,
          serviceDurationMinutes: 50,
          status: 'OPEN',
          availableSlots: [{ startTime: '14:00', endTime: '14:50', availableStaffCount: 1, eligibleStaffIds: ['stylist-1'] }],
        })),
      } as any;

      const defaultCreated = options.createdApt ?? {
        id: 'apt-created-1',
        appointmentNumber: 'APT-2026-009',
        status: AppointmentStatus.CONFIRMED,
        durationMinutes: 50,
        price: 500,
        startTime: DateTime.now().setZone(TZ).plus({ days: 1 }).set({ hour: 14, minute: 0 }).toJSDate(),
        stylist: { id: 'stylist-1', name: 'Aarav' },
        services: [
          { serviceNameSnapshot: 'Haircut' },
          { serviceNameSnapshot: 'Beard Trim' },
        ],
      };

      const appointmentsService = {
        createAppointment: jest.fn(async () => defaultCreated),
      } as any;

      const sender = {
        sendMetaMessage: jest.fn(async () => true),
      } as any;

      const templates = {
        buildBookingSuccessReply: jest.fn(() => ({ interactiveType: 'button', bodyText: 'Booking Confirmed!', buttons: [] })),
        buildQuickBookPendingReply: jest.fn(() => ({ interactiveType: 'button', bodyText: 'Express Pending!', buttons: [] })),
      } as any;

      const waSession = {
        updateConversationState: jest.fn(async () => ({})),
      } as any;

      const whatsAppService = {
        sendMetaMessage: jest.fn(async () => true),
      } as any;

      const service = new WhatsAppWebFlowService(
        prisma,
        config,
        sessionEngine,
        availabilityService,
        appointmentsService,
        sender,
        templates,
        waSession,
        whatsAppService,
      );

      return {
        service,
        sessionEngine,
        prisma,
        appointmentsService,
        templates,
        waSession,
        whatsAppService,
        salon,
      };
    }

    it('isEnabled defaults to false and returns true only when WHATSAPP_WEB_FLOW_ENABLED=true', () => {
      delete process.env.WHATSAPP_WEB_FLOW_ENABLED;
      const disabled = setupService({ enabled: undefined });
      expect(disabled.service.isEnabled()).toBe(false);

      const enabled = setupService({ enabled: 'true' });
      expect(enabled.service.isEnabled()).toBe(true);
    });

    it('sendWebFlowBookingPrompt dispatches a cta_url WhatsApp button with 24h encrypted token', async () => {
      const { service, whatsAppService, waSession, salon } = setupService({ enabled: 'true' });

      const result = await service.sendWebFlowBookingPrompt({
        cleanNumber: PHONE,
        phoneNumberId: PHONE_NUMBER_ID,
        salonId: SALON_ID,
        salon,
        conversation: { id: CONV_ID } as any,
      } as any);

      expect(result.state).toBe(ConversationState.START);
      expect(waSession.updateConversationState).toHaveBeenCalledWith(
        CONV_ID,
        ConversationState.START,
        undefined,
        expect.any(Object),
      );
      expect(whatsAppService.sendMetaMessage).toHaveBeenCalledWith(
        PHONE,
        expect.objectContaining({
          interactiveType: 'cta_url',
          ctaUrl: expect.objectContaining({
            displayText: 'Book Appointment',
            url: expect.stringMatching(
              /^https:\/\/styleslot\.ngrok\.dev\/book\/luxury-studio\/bk_[A-Za-z0-9_-]{20,}$/,
            ),
          }),
        }),
        PHONE_NUMBER_ID,
        SALON_ID,
      );
    });

    it('confirmBooking books multi-service appointment using locked token phone, saves profile preferences, sends WhatsApp receipt & enforces one-time consumption', async () => {
      const { service, sessionEngine, appointmentsService, templates, whatsAppService, prisma, waSession } = setupService({
        enabled: 'true',
      });

      const { token } = sessionEngine.createToken({
        salonId: SALON_ID,
        salonSlug: 'luxury-studio',
        customerPhone: PHONE,
        phoneNumberId: PHONE_NUMBER_ID,
        conversationId: CONV_ID,
      });

      const activeState = await service.getSessionState(token);
      expect(activeState.status).toBe('ACTIVE');
      expect(activeState.savedGender).toBe(ServiceGender.MALE);
      expect(activeState.maskedPhone).toContain('3210');

      const tomorrow = DateTime.now().setZone(TZ).plus({ days: 1 }).toISODate()!;
      const receipt = await service.confirmBooking({
        token,
        serviceIds: ['svc-haircut', 'svc-beard'],
        date: tomorrow,
        startTime: '14:00',
        customerName: 'Rahul Sharma',
        gender: ServiceGender.MALE,
      });

      expect(receipt.appointmentNumber).toBe('APT-2026-009');
      expect(receipt.serviceNames).toEqual(['Haircut', 'Beard Trim']);
      expect(receipt.items).toEqual([
        { name: 'Haircut', price: 300, durationMinutes: 30 },
        { name: 'Beard Trim', price: 200, durationMinutes: 20 },
      ]);
      expect(receipt.isPendingAcceptance).toBe(false);

      expect(appointmentsService.createAppointment).toHaveBeenCalledWith(
        SALON_ID,
        expect.objectContaining({
          customerPhone: PHONE,
          customerName: 'Rahul Sharma',
          serviceIds: ['svc-haircut', 'svc-beard'],
          source: BookingSource.WHATSAPP,
        }),
        undefined,
        { candidateStepMinutes: 30 },
      );
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'usr-1' },
        data: { name: 'Rahul Sharma' },
      });
      expect(prisma.salonUser.update).toHaveBeenCalledWith({
        where: { id: 'su-1' },
        data: { gender: ServiceGender.MALE },
      });
      expect(templates.buildBookingSuccessReply).toHaveBeenCalled();
      expect(whatsAppService.sendMetaMessage).toHaveBeenCalledWith(
        PHONE,
        expect.objectContaining({ bodyText: 'Booking Confirmed!' }),
        PHONE_NUMBER_ID,
        SALON_ID,
      );
      expect(waSession.updateConversationState).toHaveBeenCalledWith(
        CONV_ID,
        ConversationState.START,
        'apt-created-1',
        expect.any(Object),
      );

      // Reopening consumed link returns stored receipt instead of allowing duplicate booking
      const reopened = await service.getSessionState(token);
      expect(reopened.status).toBe('CONSUMED');
      expect(reopened.receipt?.appointmentNumber).toBe('APT-2026-009');
    });

    it('creates express PENDING_ACCEPTANCE booking for urgent slots (<15m) and dispatches quick-book pending WhatsApp reply', async () => {
      const soon = DateTime.now().setZone(TZ).plus({ minutes: 8 });
      const dateStr = soon.toISODate()!;
      const timeStr = soon.toFormat('HH:mm');

      const { service, sessionEngine, appointmentsService, templates } = setupService({
        enabled: 'true',
        createdApt: {
          id: 'apt-urgent-1',
          appointmentNumber: 'APT-URG-1',
          status: AppointmentStatus.PENDING_ACCEPTANCE,
          durationMinutes: 30,
          price: 300,
          startTime: soon.toJSDate(),
          stylist: { id: 'stylist-1', name: 'Aarav' },
          services: [{ serviceNameSnapshot: 'Haircut' }],
        },
      });

      const { token } = sessionEngine.createToken({
        salonId: SALON_ID,
        salonSlug: 'luxury-studio',
        customerPhone: PHONE,
        phoneNumberId: PHONE_NUMBER_ID,
        conversationId: CONV_ID,
      });

      const receipt = await service.confirmBooking({
        token,
        serviceIds: ['svc-haircut'],
        date: dateStr,
        startTime: timeStr,
        customerName: 'Express Guest',
      });

      expect(receipt.isPendingAcceptance).toBe(true);
      expect(appointmentsService.createAppointment).toHaveBeenCalledWith(
        SALON_ID,
        expect.objectContaining({
          customerPhone: PHONE,
          source: BookingSource.QUICK_BOOK,
        }),
        undefined,
        {
          initialStatus: AppointmentStatus.PENDING_ACCEPTANCE,
          candidateStepMinutes: 30,
        },
      );
      expect(templates.buildQuickBookPendingReply).toHaveBeenCalled();
    });

    it('rejects blocked customers in both session check and confirmBooking', async () => {
      const { service, sessionEngine } = setupService({
        enabled: 'true',
        salonUser: { id: 'su-1', isBookingBlocked: true, yearlyNoShowCount: 3 },
      });

      const { token } = sessionEngine.createToken({
        salonId: SALON_ID,
        salonSlug: 'luxury-studio',
        customerPhone: PHONE,
        phoneNumberId: PHONE_NUMBER_ID,
        conversationId: CONV_ID,
      });

      const state = await service.getSessionState(token);
      expect(state.status).toBe('BLOCKED');

      const tomorrow = DateTime.now().setZone(TZ).plus({ days: 1 }).toISODate()!;
      await expect(
        service.confirmBooking({
          token,
          serviceIds: ['svc-haircut'],
          date: tomorrow,
          startTime: '14:00',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('enforces Men / Women / Kids audiences, UNISEX inclusion rules, joint specialist & advance date bounds', async () => {
      const multiServices = [
        {
          id: 'svc-men-beard',
          name: 'Beard Styling',
          price: 200,
          durationMinutes: 20,
          category: 'Hair & Grooming',
          categoryId: 'cat-1',
          targetGender: ServiceGender.MALE,
        },
        {
          id: 'svc-women-cut',
          name: 'Women Layer Cut',
          price: 700,
          durationMinutes: 45,
          category: 'Hair & Grooming',
          categoryId: 'cat-1',
          targetGender: ServiceGender.FEMALE,
        },
        {
          id: 'svc-unisex-spa',
          name: 'Detox Hair Spa',
          price: 900,
          durationMinutes: 40,
          category: 'Hair & Grooming',
          categoryId: 'cat-1',
          targetGender: ServiceGender.UNISEX,
        },
        {
          id: 'svc-kids-trim',
          name: 'Kids Trim',
          price: 250,
          durationMinutes: 25,
          category: 'Kids',
          categoryId: 'cat-2',
          targetGender: ServiceGender.KIDS,
        },
      ];
      const stylists = [
        {
          id: 'st-all',
          name: 'Riya',
          profileImageUrl: null,
          services: [
            { serviceId: 'svc-men-beard' },
            { serviceId: 'svc-women-cut' },
            { serviceId: 'svc-unisex-spa' },
            { serviceId: 'svc-kids-trim' },
          ],
        },
      ];

      const { service, sessionEngine } = setupService({
        enabled: 'true',
        services: multiServices,
        stylists,
        salonUser: { id: 'su-1', gender: ServiceGender.UNISEX, isBookingBlocked: false, yearlyNoShowCount: 0 },
      });

      const { token } = sessionEngine.createToken({
        salonId: SALON_ID,
        salonSlug: 'luxury-studio',
        customerPhone: PHONE,
        phoneNumberId: PHONE_NUMBER_ID,
        conversationId: CONV_ID,
      });

      const state = await service.getSessionState(token);
      expect(state.salon?.availableGenders).toEqual([
        ServiceGender.MALE,
        ServiceGender.FEMALE,
        ServiceGender.KIDS,
      ]);
      expect(state.salon?.requireGenderSelection).toBe(true);
      expect(state.savedGender).toBeNull(); // UNISEX never pre-populates as customer audience

      const tomorrow = DateTime.now().setZone(TZ).plus({ days: 1 }).toISODate()!;
      const tooFarDate = DateTime.now().setZone(TZ).plus({ days: 10 }).toISODate()!;

      // Rejects UNISEX as customer booking gender
      await expect(
        service.confirmBooking({
          token,
          serviceIds: ['svc-unisex-spa'],
          date: tomorrow,
          startTime: '14:00',
          gender: ServiceGender.UNISEX,
        }),
      ).rejects.toThrow(BadRequestException);

      // Rejects missing gender when salon serves multiple audiences
      await expect(
        service.confirmBooking({
          token,
          serviceIds: ['svc-unisex-spa'],
          date: tomorrow,
          startTime: '14:00',
        }),
      ).rejects.toThrow(BadRequestException);

      // Rejects Men-only service submitted under Women audience
      await expect(
        service.confirmBooking({
          token,
          serviceIds: ['svc-men-beard'],
          date: tomorrow,
          startTime: '14:00',
          gender: ServiceGender.FEMALE,
        }),
      ).rejects.toThrow(BadRequestException);

      // Rejects adult UNISEX service submitted under Kids audience
      await expect(
        service.confirmBooking({
          token,
          serviceIds: ['svc-unisex-spa'],
          date: tomorrow,
          startTime: '14:00',
          gender: ServiceGender.KIDS,
        }),
      ).rejects.toThrow(BadRequestException);

      // Rejects date beyond maxAdvanceDays
      await expect(
        service.confirmBooking({
          token,
          serviceIds: ['svc-women-cut', 'svc-unisex-spa'],
          date: tooFarDate,
          startTime: '14:00',
          gender: ServiceGender.FEMALE,
        }),
      ).rejects.toThrow(BadRequestException);

      // Allows Women + UNISEX shared service seamlessly
      const validReceipt = await service.confirmBooking({
        token,
        serviceIds: ['svc-women-cut', 'svc-unisex-spa'],
        date: tomorrow,
        startTime: '14:00',
        customerName: 'Ananya',
        gender: ServiceGender.FEMALE,
      });
      expect(validReceipt.appointmentNumber).toBe('APT-2026-009');
    });

    it('BookingAction delegates handleStartBooking to webFlowService ONLY when isEnabled() is true', async () => {
      const webFlowEnabledMock = {
        isEnabled: jest.fn(() => true),
        sendWebFlowBookingPrompt: jest.fn(async () => ({
          replyMessage: 'Web link sent',
          state: ConversationState.START,
        })),
      } as any;

      const sender = { sendMetaMessage: jest.fn(async () => true) } as any;
      const actionWithWebFlow = new BookingAction(
        {} as any,
        sender,
        {} as any,
        { updateConversationState: jest.fn() } as any,
        {} as any,
        {} as any,
        {} as any,
        undefined,
        webFlowEnabledMock,
      );

      const res = await (actionWithWebFlow as any).handleStartBooking({
        cleanNumber: PHONE,
        phoneNumberId: PHONE_NUMBER_ID,
        salonId: SALON_ID,
        salon: buildSalonRecord(),
        conversation: { id: CONV_ID },
      });

      expect(webFlowEnabledMock.sendWebFlowBookingPrompt).toHaveBeenCalledTimes(1);
      expect(res.replyMessage).toBe('Web link sent');
      expect(sender.sendMetaMessage).not.toHaveBeenCalled();

      // Classic mode check when disabled
      const webFlowDisabledMock = {
        isEnabled: jest.fn(() => false),
        sendWebFlowBookingPrompt: jest.fn(),
      } as any;
      const sessionDisabled = { updateConversationState: jest.fn(async () => ({})) } as any;
      const senderClassic = { sendMetaMessage: jest.fn(async () => true) } as any;
      const templatesClassic = {
        buildCategoryMenu: jest.fn(() => ({ interactiveType: 'list', bodyText: 'Choose category' })),
        buildGenderMenu: jest.fn(() => ({ interactiveType: 'button', bodyText: 'Choose gender' })),
      } as any;
      const actionClassic = new BookingAction(
        { salonUser: { findUnique: jest.fn(async () => null) } } as any,
        senderClassic,
        templatesClassic,
        sessionDisabled,
        {} as any,
        {} as any,
        {} as any,
        undefined,
        webFlowDisabledMock,
      );

      await (actionClassic as any).handleStartBooking({
        cleanNumber: PHONE,
        phoneNumberId: PHONE_NUMBER_ID,
        salonId: SALON_ID,
        salon: { ...buildSalonRecord(), whatsappAccount: {} },
        conversation: { id: CONV_ID },
        userId: 'usr-1',
      });

      expect(webFlowDisabledMock.sendWebFlowBookingPrompt).not.toHaveBeenCalled();
      expect(senderClassic.sendMetaMessage).toHaveBeenCalledTimes(1);
    });

    it('WhatsAppActionHandlerService keeps the 3-button main menu on Hi and routes typed "quick" to quickBookingAction', async () => {
      const salon = buildSalonRecord();
      const prisma = {
        appointment: {
          findFirst: jest.fn(async () => null),
          findMany: jest.fn(async () => []),
          findUnique: jest.fn(async () => null),
        },
        user: { updateMany: jest.fn(async () => ({})) },
      } as any;
      const sender = {
        cleanPhone: jest.fn((p: string) => p.replace(/\D/g, '')),
        getCentralConfig: jest.fn(() => ({ phoneNumberId: 'central-pn' })),
        sendMetaMessage: jest.fn(async () => true),
      } as any;
      const templates = {
        buildWelcomeMessage: jest.fn(() => ({
          interactiveType: 'button',
          bodyText: 'Classic Welcome Menu',
          buttons: [
            { id: 'btn_book', title: '📅 Book Slot' },
            { id: 'btn_quick_book', title: '⚡ Quick Book' },
            { id: 'btn_info', title: '📍 Salon Info' },
          ],
        })),
      } as any;
      const session = {
        getOrCreateSession: jest.fn(async () => ({
          user: { id: 'usr-1', phone: PHONE },
          salonUser: { id: 'su-1', isBookingBlocked: false, yearlyNoShowCount: 0 },
          conversation: { id: CONV_ID, state: ConversationState.START, activeAppointmentId: null },
        })),
        updateConversationState: jest.fn(async () => ({})),
        linkActiveAppointment: jest.fn(async () => ({})),
        determineLifecycleStage: jest.fn(() => 'IDLE'),
        isActionValidForLifecycle: jest.fn(() => true),
      } as any;
      const catalogCache = {
        getCachedSalon: jest.fn(async () => salon),
        invalidateSalonCatalog: jest.fn(),
      } as any;
      const quickBookingAction = {
        startQuickBook: jest.fn(async () => ({ replyMessage: 'Quick Flow', state: ConversationState.SELECT_SERVICE })),
      } as any;
      const bookingAction = {
        handle: jest.fn(async () => ({ replyMessage: 'Fallback handled', state: ConversationState.START })),
      } as any;
      const availabilityService = {
        isQuickBookingOperationalToday: jest.fn(async () => true),
      } as any;

      const handler = new WhatsAppActionHandlerService(
        prisma,
        sender,
        templates,
        session,
        catalogCache,
        {} as any,
        {} as any,
        {} as any,
        quickBookingAction,
        bookingAction,
        undefined,
        availabilityService,
      );

      const hiRes = await handler.handleIncomingAction(SALON_ID, PHONE, 'Hi', undefined, PHONE_NUMBER_ID, 'Trilok');
      expect(hiRes.replyMessage).toBe('Classic Welcome Menu');
      expect(templates.buildWelcomeMessage).toHaveBeenCalledTimes(1);

      const quickRes = await handler.handleIncomingAction(SALON_ID, PHONE, 'quick', undefined, PHONE_NUMBER_ID, 'Trilok');
      expect(quickRes.replyMessage).toBe('Quick Flow');
      expect(quickBookingAction.startQuickBook).toHaveBeenCalledTimes(1);
    });
  });

  describe('Hardened Opaque Booking Sessions, Dual Store & Security Guards', () => {
    it('issues short bk_ tokens, stores only SHA-256 tokenHash in DB/Redis, and enforces slug binding', async () => {
      const redis = createRedisMock(true);
      const dbRows = new Map<string, any>();

      const prismaMock = {
        whatsAppWebSession: {
          findMany: jest.fn(async ({ where }: any) =>
            Array.from(dbRows.values()).filter(
              (r) =>
                r.salonId === where.salonId &&
                r.customerPhone === where.customerPhone &&
                r.status === where.status,
            ),
          ),
          updateMany: jest.fn(async ({ where, data }: any) => {
            let count = 0;
            for (const row of dbRows.values()) {
              const idMatch = where.id?.in ? where.id.in.includes(row.id) : row.id === where.id;
              const statusMatch = !where.status || row.status === where.status;
              if (idMatch && statusMatch) {
                Object.assign(row, data);
                count += 1;
              }
            }
            return { count };
          }),
          create: jest.fn(async ({ data }: any) => {
            const row = { id: `sess-${dbRows.size + 1}`, ...data };
            dbRows.set(row.tokenHash, row);
            return row;
          }),
          findUnique: jest.fn(async ({ where }: any) => dbRows.get(where.tokenHash) ?? null),
          update: jest.fn(async ({ where, data }: any) => {
            const row = Array.from(dbRows.values()).find((r) => r.id === where.id);
            if (row) Object.assign(row, data);
            return row;
          }),
        },
      } as any;

      const store = new WhatsAppWebFlowSessionStore(prismaMock, redis);
      const sessionSvc = new WhatsAppWebFlowSessionService(createConfigMock({}), redis, store);

      const { token, record } = await sessionSvc.issueSession({
        salonId: SALON_ID,
        salonSlug: 'luxury-studio',
        customerPhone: PHONE,
        phoneNumberId: PHONE_NUMBER_ID,
        conversationId: CONV_ID,
        intent: 'BOOK',
      });

      expect(token).toMatch(/^bk_[A-Za-z0-9_-]{24}$/);
      expect(record.tokenHash).toBe(hashSessionToken(token));
      expect(record.tokenHash).not.toContain(token);
      expect(maskTokenForLogs(token)).not.toBe(token);
      expect(dbRows.has(record.tokenHash)).toBe(true);
      expect(redis.store.has(`wa:webflow:sess:${record.tokenHash}`)).toBe(true);

      // Enforces strict slug match
      await expect(sessionSvc.resolveSession(token, 'wrong-salon')).rejects.toThrow(
        BadRequestException,
      );
      const valid = await sessionSvc.resolveSession(token, 'luxury-studio');
      expect(valid.salonId).toBe(SALON_ID);

      // Redis miss cleanly falls back to PostgreSQL and re-warms Redis
      redis.store.delete(`wa:webflow:sess:${record.tokenHash}`);
      const fromDb = await sessionSvc.resolveSession(token, 'luxury-studio');
      expect(fromDb.id).toBe(record.id);
      expect(redis.store.has(`wa:webflow:sess:${record.tokenHash}`)).toBe(true);

      // Issuing a new session automatically revokes prior open ACTIVE session
      const second = await sessionSvc.issueSession({
        salonId: SALON_ID,
        salonSlug: 'luxury-studio',
        customerPhone: PHONE,
        phoneNumberId: PHONE_NUMBER_ID,
        conversationId: CONV_ID,
      });
      expect(second.token).not.toBe(token);
      await expect(sessionSvc.resolveSession(token, 'luxury-studio')).rejects.toThrow(GoneException);

      // Atomic consumption rejects concurrent second consume on DB count === 0
      const receipt = { appointmentId: 'apt-99', appointmentNumber: 'APT-099' } as any;
      await sessionSvc.consumeSession(second.record, 'apt-99', receipt);
      await expect(sessionSvc.consumeSession(second.record, 'apt-100', receipt)).rejects.toThrow(
        ConflictException,
      );

      // Consumed session stays intact even if user opens a 3rd fresh booking link
      const third = await sessionSvc.issueSession({
        salonId: SALON_ID,
        salonSlug: 'luxury-studio',
        customerPhone: PHONE,
        phoneNumberId: PHONE_NUMBER_ID,
        conversationId: CONV_ID,
      });
      expect(third.token).not.toBe(second.token);
      const consumedReceipt = await sessionSvc.resolveSession(second.token, 'luxury-studio');
      expect(consumedReceipt.status).toBe('CONSUMED');
      expect(consumedReceipt.receipt?.appointmentNumber).toBe('APT-099');
    });

    it('WhatsAppWebFlowRateLimitGuard enforces per-IP limits with HTTP 429', async () => {
      const redis = createRedisMock(true);
      const reflector = {
        get: jest.fn(() => ({ bucket: 'confirm', limit: 2, windowSec: 60 })),
      } as any;
      const guard = new WhatsAppWebFlowRateLimitGuard(reflector, redis);
      const ctx = {
        switchToHttp: () => ({
          getRequest: () => ({
            ip: '203.0.113.10',
            headers: {},
          }),
        }),
        getHandler: () => ({}),
      } as any;

      await expect(guard.canActivate(ctx)).resolves.toBe(true);
      await expect(guard.canActivate(ctx)).resolves.toBe(true);
      await expect(guard.canActivate(ctx)).rejects.toThrow(HttpException);
      try {
        await guard.canActivate(ctx);
      } catch (err: any) {
        expect(err.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
      }
    });

    it('WhatsAppWebFlowHeadersInterceptor injects no-referrer, no-store & noindex headers', async () => {
      const headers: Record<string, string> = {};
      const interceptor = new WhatsAppWebFlowHeadersInterceptor();
      const ctx = {
        switchToHttp: () => ({
          getResponse: () => ({
            setHeader: (k: string, v: string) => {
              headers[k] = v;
            },
          }),
        }),
      } as any;

      await lastValueFrom(interceptor.intercept(ctx, { handle: () => of({ ok: true }) } as any));
      expect(headers['Referrer-Policy']).toBe('no-referrer');
      expect(headers['Cache-Control']).toContain('no-store');
      expect(headers['X-Robots-Tag']).toBe('noindex, nofollow');
    });
  });
});

