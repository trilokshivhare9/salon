/**
 * Central Shared WhatsApp Architecture - Unit Test Suite
 *
 * Verifies:
 * 1. Brand-new user messaging central SHARED number with "Hi" is asked strictly for Salon Code.
 * 2. Deep-link "Hi_<CODE>" or standalone "<CODE>" sets User.lastActiveSalonId (canonical + phone)
 *    and routes subsequent "Hi" strictly to lastActiveSalonId (no Switch Salon button).
 * 3. Scoped reminder button (s:<CODE>:<buttonId>:<apptId>) routes to the originating salon
 *    even when lastActiveSalonId points to a different salon, and leaves lastActiveSalonId untouched.
 * 4. DEDICATED phoneNumberId routes directly to its salon; unknown phoneNumberId is ignored.
 * 5. SalonsService uppercase code suggestion/availability & SHARED creation + welcome message.
 * 6. ReportsService isolates WhatsAppLog queries strictly by salonId (no null/WABA leak).
 */
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { DateTime } from 'luxon';
import { AppointmentStatus, ConversationState, SalonStatus, ServiceGender, WhatsAppMode } from '@prisma/client';
import { PrismaService } from '../../../../src/database/prisma.service';
import { WhatsAppController } from '../../../../src/modules/channels/whatsapp/whatsapp.controller';
import { WhatsAppService } from '../../../../src/modules/channels/whatsapp/whatsapp.service';
import { WhatsAppSenderService, WhatsAppButtonId } from '../../../../src/modules/channels/whatsapp/services/whatsapp-sender.service';
import { WhatsAppWebhookQueue } from '../../../../src/modules/channels/whatsapp/queues/whatsapp-webhook.queue';
import { AvailabilityService } from '../../../../src/modules/salon-admin/availability/availability.service';
import { AppointmentsService } from '../../../../src/modules/salon-admin/appointments/appointments.service';
import { CancellationService } from '../../../../src/modules/salon-admin/appointments/cancellation/cancellation.service';
import { RescheduleService } from '../../../../src/modules/salon-admin/appointments/reschedule/reschedule.service';
import { QuickCodeService } from '../../../../src/modules/salon-admin/quick-booking/quick-code.service';
import { QuickBookingService } from '../../../../src/modules/salon-admin/quick-booking/quick-booking.service';
import { SalonsService } from '../../../../src/modules/salon-admin/salons/salons.service';
import { ServicesService } from '../../../../src/modules/salon-admin/services/services.service';
import { StaffService } from '../../../../src/modules/salon-admin/staff/staff.service';
import { ReportsService } from '../../../../src/modules/salon-admin/reports/reports.service';
import { StylistStatusEngine } from '../../../../src/modules/salon-admin/staff/engines/stylist-status.engine';
import { ActionUtils, ACTIVE_LOCK_BOOKING_STATUSES } from '../../../../src/modules/channels/whatsapp/actions/shared/action-utils';
import { InMemoryPrisma } from './harness/in-memory-prisma';

const CENTRAL_PHONE_ID = '1344691785393273';
const CENTRAL_DISPLAY_PHONE = '+919900001111';
const DEDICATED_PHONE_ID = '998877665544332';

const SALON_A_ID = 'salon-glamo-a';
const SALON_B_ID = 'salon-royal-b';
const SALON_DED_ID = 'salon-ded-c';
const CUSTOMER_WA_DIGITS = '919876543210';
const CUSTOMER_CANONICAL = '+919876543210';

const buildSalons = () => [
  {
    id: SALON_A_ID,
    name: 'Glamour Studio',
    slug: 'glamour-studio',
    salonCode: 'GLAMO01',
    phone: '+919811111111',
    address: '10 MG Road',
    city: 'Indore',
    status: SalonStatus.ACTIVE,
    timezone: 'Asia/Kolkata',
    cancelWindowHours: 2,
    serviceCategories: [{ id: 'cat-a', name: 'Hair', sortOrder: 1 }],
    services: [
      {
        id: 'svc-a',
        name: 'Haircut',
        serviceCategoryId: 'cat-a',
        price: 500,
        durationMinutes: 30,
        gender: ServiceGender.UNISEX,
        status: 'ACTIVE',
      },
    ],
    stylists: [{ id: 'sty-a', name: 'Riya', status: 'ACTIVE', services: [{ serviceId: 'svc-a' }] }],
  },
  {
    id: SALON_B_ID,
    name: 'Royal Cuts',
    slug: 'royal-cuts',
    salonCode: 'ROYAL01',
    phone: '+919822222222',
    address: '20 AB Road',
    city: 'Bhopal',
    status: SalonStatus.ACTIVE,
    timezone: 'Asia/Kolkata',
    cancelWindowHours: 2,
    serviceCategories: [{ id: 'cat-b', name: 'Hair', sortOrder: 1 }],
    services: [
      {
        id: 'svc-b',
        name: 'Beard Trim',
        serviceCategoryId: 'cat-b',
        price: 300,
        durationMinutes: 20,
        gender: ServiceGender.UNISEX,
        status: 'ACTIVE',
      },
    ],
    stylists: [{ id: 'sty-b', name: 'Kabir', status: 'ACTIVE', services: [{ serviceId: 'svc-b' }] }],
  },
  {
    id: SALON_DED_ID,
    name: 'Crown Dedicated',
    slug: 'crown-dedicated',
    salonCode: 'CROWN01',
    phone: '+919833333333',
    address: '30 Ring Road',
    city: 'Mumbai',
    status: SalonStatus.ACTIVE,
    timezone: 'Asia/Kolkata',
    cancelWindowHours: 2,
    serviceCategories: [],
    services: [],
    stylists: [],
  },
];

const webhookBody = (opts: {
  phoneNumberId?: string;
  from?: string;
  name?: string;
  msgId?: string;
  text?: string;
  buttonId?: string;
  buttonTitle?: string;
}) => ({
  entry: [
    {
      changes: [
        {
          value: {
            metadata: { phone_number_id: opts.phoneNumberId || CENTRAL_PHONE_ID },
            contacts: [{ profile: { name: opts.name || 'Aarav' } }],
            messages: [
              opts.buttonId
                ? {
                    id: opts.msgId || `wamid.${Math.random()}`,
                    from: opts.from || CUSTOMER_WA_DIGITS,
                    type: 'interactive',
                    interactive: {
                      type: 'button_reply',
                      button_reply: { id: opts.buttonId, title: opts.buttonTitle || opts.buttonId },
                    },
                  }
                : {
                    id: opts.msgId || `wamid.${Math.random()}`,
                    from: opts.from || CUSTOMER_WA_DIGITS,
                    type: 'text',
                    text: { body: opts.text ?? 'Hi' },
                  },
            ],
          },
        },
      ],
    },
  ],
});

const createMockRes = () => {
  const res: any = {
    statusCode: 200,
    body: undefined as any,
    status: jest.fn((code: number) => {
      res.statusCode = code;
      return res;
    }),
    send: jest.fn((data: any) => {
      res.body = data;
      return res;
    }),
    json: jest.fn((data: any) => {
      res.body = data;
      return res;
    }),
  };
  return res;
};

describe('Central Shared WhatsApp Architecture & Routing', () => {
  beforeEach(() => {
    WhatsAppController.invalidateRouting();
  });

  async function buildStack(seed: { users?: any[]; salonUsers?: any[]; appointments?: any[]; conversations?: any[] } = {}) {
    const prisma = new InMemoryPrisma({
      salons: buildSalons(),
      whatsappAccounts: [
        { id: 'wa-a', salonId: SALON_A_ID, mode: WhatsAppMode.SHARED, phoneNumberId: null, displayPhoneNumber: null, isActive: true },
        { id: 'wa-b', salonId: SALON_B_ID, mode: WhatsAppMode.SHARED, phoneNumberId: null, displayPhoneNumber: null, isActive: true },
        { id: 'wa-c', salonId: SALON_DED_ID, mode: WhatsAppMode.DEDICATED, phoneNumberId: DEDICATED_PHONE_ID, displayPhoneNumber: '+919833333333', isActive: true },
      ],
      users: seed.users || [],
      salonUsers: seed.salonUsers || [],
      appointments: seed.appointments || [],
      conversations: seed.conversations || [],
    });

    const configValues: Record<string, string> = {
      'whatsapp.phoneNumberId': CENTRAL_PHONE_ID,
      'whatsapp.displayPhone': CENTRAL_DISPLAY_PHONE,
      'whatsapp.accessToken': 'test-central-token',
      'whatsapp.verifyToken': 'test-verify-token',
    };

    const modifier = { modifyStatus: jest.fn(async () => true) };
    const appointmentsMock = {
      getAppointmentById: jest.fn(async (_s: string, id: string) => prisma.appointment.findUnique({ where: { id } })),
      getModifierService: jest.fn(() => modifier),
      updateEtaStatus: jest.fn(async () => true),
      emitSalonEvent: jest.fn(),
      updateStatus: jest.fn(async () => true),
      createAppointment: jest.fn(),
    };

    const pendingTasks: Promise<any>[] = [];
    const enqueue = jest.fn((key: string, _payload: any, task: () => Promise<any>) => {
      const p = Promise.resolve().then(() => task());
      pendingTasks.push(p);
      return p;
    });
    const flushQueue = async () => {
      while (pendingTasks.length > 0) {
        const batch = pendingTasks.splice(0, pendingTasks.length);
        await Promise.all(batch);
      }
      await new Promise((r) => setImmediate(r));
    };

    const handleSpy = jest.spyOn(WhatsAppService.prototype, 'handleIncomingMessage');

    const moduleRef = await Test.createTestingModule({
      controllers: [WhatsAppController],
      providers: [
        WhatsAppService,
        { provide: PrismaService, useValue: prisma },
        { provide: ConfigService, useValue: { get: jest.fn((k: string) => configValues[k]) } },
        { provide: WhatsAppWebhookQueue, useValue: { enqueue } },
        {
          provide: AvailabilityService,
          useValue: {
            getQualifiedStylists: jest.fn(async () => []),
            findAvailableDates: jest.fn(async () => []),
            getAvailableSlots: jest.fn(async () => ({ availableSlots: [] })),
            isQuickBookingOperationalToday: jest.fn(async () => true),
            invalidateSalonScheduleCache: jest.fn(),
          },
        },
        { provide: AppointmentsService, useValue: appointmentsMock },
        { provide: CancellationService, useValue: { cancelBooking: jest.fn(), checkCancellationPenalty: jest.fn() } },
        { provide: RescheduleService, useValue: { rescheduleAppointment: jest.fn(), validateRescheduleEligibility: jest.fn() } },
        { provide: QuickCodeService, useValue: { verifyCode: jest.fn(), getOrCreateTodayCode: jest.fn() } },
        { provide: QuickBookingService, useValue: { confirmQuickBooking: jest.fn(), findNextAvailableSlot: jest.fn(), getOperatingStatus: jest.fn() } },
      ],
    }).compile();

    const controller = moduleRef.get(WhatsAppController);
    const whatsAppService = moduleRef.get(WhatsAppService);
    const sender: WhatsAppSenderService = (whatsAppService as any).whatsAppSenderService;

    const sent: Array<{ to: string; payload: any; phoneNumberId?: string; salonId?: string }> = [];
    jest.spyOn(sender, 'sendMetaMessage').mockImplementation(async (to: any, payload: any, pid?: any, sid?: any) => {
      sent.push({ to, payload, phoneNumberId: pid, salonId: sid });
      return true;
    });

    return { controller, whatsAppService, sender, prisma, sent, enqueue, flushQueue, handleSpy, modifier };
  }

  it('TC-CWA-01: Brand-new user sending "Hi" to central number is asked strictly for Salon Code', async () => {
    const { controller, sent, prisma, enqueue, flushQueue } = await buildStack();

    const res = createMockRes();
    await controller.handleWebhook(webhookBody({ text: 'Hi' }), res);
    await flushQueue();

    expect(res.statusCode).toBe(200);
    expect(res.body).toBe('EVENT_RECEIVED');
    expect(enqueue).not.toHaveBeenCalled();
    expect(prisma.tables.user).toHaveLength(0);
    expect(sent).toHaveLength(1);
    expect(sent[0].payload.textBody).toContain('Salon Code');
    expect(sent[0].phoneNumberId).toBe(CENTRAL_PHONE_ID);
  });

  it('TC-CWA-02: "Hi_GLAMO01" binds User.lastActiveSalonId (canonical + phone) and plain "Hi" keeps routing to Salon A', async () => {
    const { controller, sent, prisma, enqueue, flushQueue, handleSpy } = await buildStack();

    // 1. Deep-link message from Wa.me link
    await controller.handleWebhook(webhookBody({ text: 'Hi_GLAMO01' }), createMockRes());
    await flushQueue();
    expect(enqueue).toHaveBeenCalledWith(CUSTOMER_WA_DIGITS, expect.any(Object), expect.any(Function));
    expect(handleSpy).toHaveBeenCalledWith(
      SALON_A_ID,
      CUSTOMER_WA_DIGITS,
      'Hi_GLAMO01',
      undefined,
      CENTRAL_PHONE_ID,
      expect.any(String),
    );

    const user = prisma.tables.user.find((u) => u.phone === CUSTOMER_CANONICAL);
    expect(user).toBeDefined();
    expect(user!.lastActiveSalonId).toBe(SALON_A_ID);

    // Greeting sent back must NOT include any Switch Salon button
    const greeting = sent[sent.length - 1].payload;
    expect(greeting.bodyText).toContain('Glamour Studio');
    const buttonIds = (greeting.buttons || []).map((b: any) => b.id);
    expect(buttonIds).toContain(WhatsAppButtonId.BOOK);
    expect(buttonIds).not.toContain('switch_salon');

    // 2. Subsequent plain "Hi" without code routes strictly to lastActiveSalonId (Salon A)
    sent.length = 0;
    await controller.handleWebhook(webhookBody({ text: 'Hi' }), createMockRes());
    await flushQueue();
    expect(handleSpy).toHaveBeenLastCalledWith(
      SALON_A_ID,
      CUSTOMER_WA_DIGITS,
      'Hi',
      undefined,
      CENTRAL_PHONE_ID,
      expect.any(String),
    );
    expect(sent[sent.length - 1].payload.bodyText).toContain('Glamour Studio');
  });

  it('TC-CWA-03: Standalone uppercase code switches lastActiveSalonId to Salon B unless conversation is in COLLECT_NAME', async () => {
    const { controller, prisma, flushQueue, handleSpy } = await buildStack({
      users: [{ id: 'u1', phone: CUSTOMER_CANONICAL, name: 'Aarav', lastActiveSalonId: SALON_A_ID }],
    });

    // Simulate user currently answering COLLECT_NAME in Salon A with text that happens to look like a word
    prisma.tables.conversation.push({
      id: 'conv-collect',
      salonId: SALON_A_ID,
      customerPhone: CUSTOMER_WA_DIGITS,
      state: ConversationState.COLLECT_NAME,
      updatedAt: new Date(),
    });

    // Even if user typed a salon code word during COLLECT_NAME, stay in Salon A
    await controller.handleWebhook(webhookBody({ text: 'ROYAL01' }), createMockRes());
    await flushQueue();
    expect(handleSpy).toHaveBeenLastCalledWith(
      SALON_A_ID,
      CUSTOMER_WA_DIGITS,
      'ROYAL01',
      undefined,
      CENTRAL_PHONE_ID,
      expect.any(String),
    );
    expect(prisma.tables.user[0].lastActiveSalonId).toBe(SALON_A_ID);

    // Move conversation back to START, then send standalone ROYAL01 -> switches lastActiveSalonId to Salon B
    prisma.tables.conversation[0].state = ConversationState.START;
    await controller.handleWebhook(webhookBody({ text: 'royal01' }), createMockRes());
    await flushQueue();
    expect(prisma.tables.user[0].lastActiveSalonId).toBe(SALON_B_ID);
    expect(handleSpy).toHaveBeenLastCalledWith(
      SALON_B_ID,
      CUSTOMER_WA_DIGITS,
      'royal01',
      undefined,
      CENTRAL_PHONE_ID,
      expect.any(String),
    );
  });

  it('TC-CWA-04: Scoped reminder button s:GLAMO01:remind_confirm:<apptId> routes to Salon A without overwriting lastActiveSalonId (Salon B)', async () => {
    const apptAId = 'appt-salon-a-1';
    const { controller, prisma, flushQueue, handleSpy, modifier } = await buildStack({
      users: [{ id: 'u1', phone: CUSTOMER_CANONICAL, name: 'Aarav', lastActiveSalonId: SALON_B_ID }],
      salonUsers: [{ id: 'su-a1', salonId: SALON_A_ID, userId: 'u1', isBookingBlocked: false }],
      appointments: [
        {
          id: apptAId,
          salonId: SALON_A_ID,
          salonUserId: 'su-a1',
          serviceId: 'svc-a',
          stylistId: 'sty-a',
          status: AppointmentStatus.BOOKED,
          startAt: new Date(Date.now() + 90 * 60 * 1000),
          appointmentNumber: 'APT-A1',
        },
      ],
    });

    const scopedId = ActionUtils.scopeButtonId('GLAMO01', WhatsAppButtonId.REMIND_CONFIRM, apptAId);
    await controller.handleWebhook(webhookBody({ buttonId: scopedId, buttonTitle: 'Yes' }), createMockRes());
    await flushQueue();

    expect(handleSpy).toHaveBeenCalledWith(
      SALON_A_ID,
      CUSTOMER_WA_DIGITS,
      'Yes',
      scopedId,
      CENTRAL_PHONE_ID,
      expect.any(String),
    );
    expect(modifier.modifyStatus).toHaveBeenCalledWith(
      SALON_A_ID,
      apptAId,
      { status: AppointmentStatus.CONFIRMED },
    );
    // Active sticky salon MUST remain Salon B
    expect(prisma.tables.user[0].lastActiveSalonId).toBe(SALON_B_ID);
  });

  it('TC-CWA-05: DEDICATED phoneNumberId routes directly without code; unknown phoneNumberId is ignored', async () => {
    const { controller, enqueue, flushQueue, handleSpy } = await buildStack();

    await controller.handleWebhook(
      webhookBody({ phoneNumberId: DEDICATED_PHONE_ID, text: 'Hi' }),
      createMockRes(),
    );
    await flushQueue();
    expect(handleSpy).toHaveBeenCalledWith(
      SALON_DED_ID,
      CUSTOMER_WA_DIGITS,
      'Hi',
      undefined,
      DEDICATED_PHONE_ID,
      expect.any(String),
    );

    enqueue.mockClear();
    handleSpy.mockClear();
    await controller.handleWebhook(
      webhookBody({ phoneNumberId: '000000000000000', text: 'Hi' }),
      createMockRes(),
    );
    await flushQueue();
    expect(enqueue).not.toHaveBeenCalled();
    expect(handleSpy).not.toHaveBeenCalled();
  });

  it('TC-CWA-06: SalonsService enforces uppercase codes, defaults to SHARED (null phoneNumberId), and resolves central welcome sender', async () => {
    const fakeSalons: any[] = [{ id: 's1', salonCode: 'GLAMO01', slug: 'glamour-studio' }];
    const mockPrisma: any = {
      admin: {
        findUnique: jest.fn(async () => null),
        findFirst: jest.fn(async () => null),
        create: jest.fn(async ({ data }: any) => ({ id: 'admin-new', ...data })),
      },
      salon: {
        findUnique: jest.fn(async ({ where }: any) =>
          fakeSalons.find(
            (s) =>
              (where?.salonCode !== undefined && s.salonCode === where.salonCode) ||
              (where?.slug !== undefined && s.slug === where.slug) ||
              (where?.id !== undefined && s.id === where.id),
          ) || null,
        ),
        create: jest.fn(async ({ data }: any) => {
          const created = { id: 'new-salon-id', ...data };
          fakeSalons.push(created);
          return created;
        }),
      },
      whatsAppAccount: {
        create: jest.fn(async ({ data }: any) => ({ id: 'wa-new', ...data })),
      },
      salonWorkingHours: {
        create: jest.fn(async ({ data }: any) => ({ id: `wh-${Math.random()}`, ...data })),
        createMany: jest.fn(async () => ({ count: 7 })),
      },
      masterCategory: { findMany: jest.fn(async () => []) },
      $transaction: jest.fn(async (cb: any) => cb(mockPrisma)),
    };

    const configMap: Record<string, string> = {
      'whatsapp.phoneNumberId': CENTRAL_PHONE_ID,
      'whatsapp.displayPhone': CENTRAL_DISPLAY_PHONE,
      'whatsapp.accessToken': 'central-token',
    };
    const senderService = new WhatsAppSenderService(
      { whatsAppAccount: { findFirst: jest.fn(async () => ({ mode: WhatsAppMode.SHARED, isActive: true, phoneNumberId: null })) }, whatsAppLog: { create: jest.fn() } } as any,
      { get: jest.fn((k: string) => configMap[k]) } as any,
    );

    const mockWhatsAppService: any = {
      resolveCentralDisplayPhone: jest.fn(async () => CENTRAL_DISPLAY_PHONE),
      buildSalonWhatsAppBookingUrl: jest.fn(async (s: any) => ({
        mode: WhatsAppMode.SHARED,
        displayPhoneNumber: CENTRAL_DISPLAY_PHONE,
        whatsappBookingUrl: s?.salonCode ? `https://wa.me/919900001111?text=Hi_${s.salonCode}` : null,
      })),
      sendMetaMessage: jest.fn(async () => true),
      invalidateAccountCache: jest.fn(),
    };

    const mockMailService: any = {
      sendSalonOnboardingCredentials: jest.fn(async ({ toEmail }: any) => ({
        sent: true,
        recipient: toEmail,
      })),
    };

    const salonsService = new SalonsService(
      mockPrisma,
      { get: jest.fn((k: string) => (k === 'frontendUrl' || k === 'FRONTEND_URL' ? 'https://styleslot.test' : undefined)) } as any,
      mockWhatsAppService,
      { emitSalonCreated: jest.fn() } as any,
      mockMailService,
    );

    const suggestion = await salonsService.suggestSalonCode('Glamour Studio');
    expect(suggestion.suggestedCode).toBe('GLAMO02');
    expect(suggestion.suggestedCode).toMatch(/^[A-Z0-9]+$/);

    const checkLower = await salonsService.checkSalonCodeAvailability('glamo01');
    expect(checkLower.code).toBe('GLAMO01');
    expect(checkLower.available).toBe(false);

    const target = await (senderService as any).resolveOutboundTarget('any-shared-salon');
    expect(target).toEqual({
      allowed: true,
      phoneId: CENTRAL_PHONE_ID,
      accessToken: 'central-token',
    });

    const created = await salonsService.createSalonBySuperAdmin('super-admin-1', {
      name: 'Velvet Edge',
      salonCode: 'velvet1',
      ownerName: 'Dev',
      email: 'dev@velvet.com',
      password: 'Password123!',
      phone: '9876543210',
      city: 'Delhi',
    });

    expect(created.salonCode).toBe('VELVET1');
    expect(created.whatsappMode).toBe(WhatsAppMode.SHARED);
    expect(created.whatsappBookingUrl).toBe('https://wa.me/919900001111?text=Hi_VELVET1');
    expect(created.onboardingEmail).toEqual({ sent: true, recipient: 'dev@velvet.com' });
    expect(mockPrisma.whatsAppAccount.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        mode: WhatsAppMode.SHARED,
        phoneNumberId: null,
        displayPhoneNumber: null,
      }),
    });
    expect(mockWhatsAppService.sendMetaMessage).not.toHaveBeenCalled();
    expect(mockMailService.sendSalonOnboardingCredentials).toHaveBeenCalledWith(
      expect.objectContaining({
        toEmail: 'dev@velvet.com',
        salonCode: 'VELVET1',
        password: 'Password123!',
        portalUrl: 'https://styleslot.test/#login',
      }),
    );
  });

  it('TC-CWA-07: ReportsService isolates WhatsAppLog queries strictly by salonId', async () => {
    const mockPrisma: any = {
      salon: { findUnique: jest.fn(async () => ({ id: SALON_A_ID, whatsappAccount: { wabaId: 'shared-waba', mode: WhatsAppMode.SHARED } })) },
      whatsAppLog: { findMany: jest.fn(async () => [{ phone: '+919811111111' }, { phone: '+919822222222' }]) },
    };
    const reportsService = new ReportsService(mockPrisma, {} as StylistStatusEngine);

    const quota = await (reportsService as any).fetchAndCacheQuota(SALON_A_ID, 'Asia/Kolkata', DateTime.now().setZone('Asia/Kolkata'));

    expect(quota.localConversationCount).toBe(2);
    expect(mockPrisma.whatsAppLog.findMany).toHaveBeenCalledTimes(1);
    const whereArg = mockPrisma.whatsAppLog.findMany.mock.calls[0][0].where;
    expect(whereArg.salonId).toBe(SALON_A_ID);
    expect(whereArg.OR).toBeUndefined();
  });

  it('TC-CWA-08: SalonsService rejects reserved WhatsApp bot keywords as Salon Codes', async () => {
    const mockPrisma: any = {
      admin: { findUnique: jest.fn(async () => null) },
      salon: { findUnique: jest.fn(async () => null) },
    };
    const salonsService = new SalonsService(
      mockPrisma,
      { get: jest.fn() } as any,
      { buildSalonWhatsAppBookingUrl: jest.fn() } as any,
      {} as any,
    );

    const avail = await salonsService.checkSalonCodeAvailability('start');
    expect(avail.available).toBe(false);
    expect(avail.reason).toContain('reserved');

    await expect(
      salonsService.createSalonBySuperAdmin('super-admin-1', {
        name: 'Start Salon',
        salonCode: 'MENU',
        ownerName: 'Dev',
        email: 'dev@start.com',
        password: 'Password123!',
        phone: '9876543210',
        city: 'Delhi',
      }),
    ).rejects.toThrow(/reserved/i);
  });

  it('TC-CWA-09: Digit-leading standalone code (1GLAM) routes properly while numeric strings (123) do not trigger code lookup', async () => {
    const { controller, prisma, sent, enqueue, flushQueue, handleSpy } = await buildStack();
    prisma.tables.salon[0].salonCode = '1GLAM';

    // Pure numeric input from new user does NOT trigger salon lookup; asks for Salon Code
    await controller.handleWebhook(webhookBody({ text: '123' }), createMockRes());
    await flushQueue();
    expect(enqueue).not.toHaveBeenCalled();
    expect(sent[0].payload.textBody).toContain('Salon Code');

    // Digit-leading alphanumeric code switches & binds cleanly
    await controller.handleWebhook(webhookBody({ text: '1glam' }), createMockRes());
    await flushQueue();
    expect(handleSpy).toHaveBeenCalledWith(
      SALON_A_ID,
      CUSTOMER_WA_DIGITS,
      '1glam',
      undefined,
      CENTRAL_PHONE_ID,
      expect.any(String),
    );
    expect(prisma.tables.user[0].lastActiveSalonId).toBe(SALON_A_ID);
  });

  it('TC-CWA-10: QUICK_BOOK_CODE state shields free-text check-in input from triggering standalone salon switch', async () => {
    const { controller, prisma, flushQueue, handleSpy } = await buildStack({
      users: [{ id: 'u1', phone: CUSTOMER_CANONICAL, name: 'Aarav', lastActiveSalonId: SALON_A_ID }],
    });
    prisma.tables.conversation.push({
      id: 'conv-qb',
      salonId: SALON_A_ID,
      customerPhone: CUSTOMER_WA_DIGITS,
      state: ConversationState.QUICK_BOOK_CODE,
      updatedAt: new Date(),
    });

    await controller.handleWebhook(webhookBody({ text: 'ROYAL01' }), createMockRes());
    await flushQueue();
    expect(handleSpy).toHaveBeenLastCalledWith(
      SALON_A_ID,
      CUSTOMER_WA_DIGITS,
      'ROYAL01',
      undefined,
      CENTRAL_PHONE_ID,
      expect.any(String),
    );
    expect(prisma.tables.user[0].lastActiveSalonId).toBe(SALON_A_ID);
  });

  it('TC-CWA-11: Stale scoped button for unknown code or deleted appointment fails closed without falling back to lastActiveSalonId', async () => {
    const { controller, sent, enqueue, flushQueue, prisma } = await buildStack({
      users: [{ id: 'u1', phone: CUSTOMER_CANONICAL, name: 'Aarav', lastActiveSalonId: SALON_B_ID }],
    });

    const staleScopedId = ActionUtils.scopeButtonId('DELETED99', WhatsAppButtonId.REMIND_CONFIRM, 'missing-appt');
    await controller.handleWebhook(webhookBody({ buttonId: staleScopedId, buttonTitle: 'Yes' }), createMockRes());
    await flushQueue();

    expect(enqueue).not.toHaveBeenCalled();
    expect(sent).toHaveLength(1);
    expect(sent[0].payload.textBody).toContain('expired');
    expect(prisma.tables.user[0].lastActiveSalonId).toBe(SALON_B_ID);
  });

  it('TC-CWA-12: WhatsAppActionHandlerService validates Hi_<CODE> strictly on direct/simulator calls instead of blindly opening current salon', async () => {
    const { whatsAppService, sent, prisma } = await buildStack({
      users: [{ id: 'u1', phone: CUSTOMER_CANONICAL, name: 'Aarav', lastActiveSalonId: SALON_A_ID }],
    });

    // 1. Unknown code passed directly to Salon A -> returns Salon Code Not Found, not Salon A greeting
    const badResult = await whatsAppService.handleIncomingMessage(
      SALON_A_ID,
      CUSTOMER_WA_DIGITS,
      'Hi_NOPE999',
      undefined,
      'simulator',
      'Aarav',
    );
    expect(badResult.replyMessage).toContain('Salon Code Not Found');
    expect(sent).toHaveLength(1);
    expect(sent[0].payload.textBody).toContain('NOPE999');

    // 2. Valid cross-salon code Hi_ROYAL01 passed directly while on Salon A -> switches & greets Salon B
    const switchResult = await whatsAppService.handleIncomingMessage(
      SALON_A_ID,
      CUSTOMER_WA_DIGITS,
      'Hi_ROYAL01',
      undefined,
      'simulator',
      'Aarav',
    );
    expect(switchResult.replyMessage).toContain('Royal Cuts');
    expect(prisma.tables.user[0].lastActiveSalonId).toBe(SALON_B_ID);
  });

  it('TC-CWA-13: Active booking at Salon A blocks switching to Salon B until completed/cancelled, while same-salon Hi_GLAMO01 & Manage Booking work', async () => {
    const startAt = new Date(Date.now() + 2 * 3600 * 1000);
    const { controller, sent, prisma, enqueue, flushQueue, handleSpy } = await buildStack({
      users: [{ id: 'u1', phone: CUSTOMER_CANONICAL, name: 'Aarav', lastActiveSalonId: SALON_A_ID }],
      salonUsers: [{ id: 'su-a1', salonId: SALON_A_ID, userId: 'u1', isBookingBlocked: false }],
      appointments: [
        {
          id: 'appt-lock-1',
          salonId: SALON_A_ID,
          salonUserId: 'su-a1',
          serviceId: 'svc-a',
          stylistId: 'sty-a',
          status: AppointmentStatus.BOOKED,
          startAt,
          appointmentNumber: 'APT-L1',
        },
      ],
    });

    // 1. Attempt to switch to Salon B via Hi_ROYAL01 -> blocked, lastActiveSalonId unchanged
    await controller.handleWebhook(webhookBody({ text: 'Hi_ROYAL01' }), createMockRes());
    await flushQueue();
    expect(enqueue).not.toHaveBeenCalled();
    expect(prisma.tables.user[0].lastActiveSalonId).toBe(SALON_A_ID);
    expect(sent).toHaveLength(1);
    expect(sent[0].payload.bodyText).toContain('Active Booking In Progress');
    expect(sent[0].payload.bodyText).toContain('Glamour Studio');
    expect(sent[0].payload.buttons[0].id).toBe('s:GLAMO01:btn_start');

    // 2. Attempt standalone ROYAL01 -> also blocked
    sent.length = 0;
    await controller.handleWebhook(webhookBody({ text: 'ROYAL01' }), createMockRes());
    await flushQueue();
    expect(enqueue).not.toHaveBeenCalled();
    expect(prisma.tables.user[0].lastActiveSalonId).toBe(SALON_A_ID);

    // 3. Same-salon Hi_GLAMO01 is NOT blocked
    await controller.handleWebhook(webhookBody({ text: 'Hi_GLAMO01' }), createMockRes());
    await flushQueue();
    expect(handleSpy).toHaveBeenCalledWith(
      SALON_A_ID,
      CUSTOMER_WA_DIGITS,
      'Hi_GLAMO01',
      undefined,
      CENTRAL_PHONE_ID,
      expect.any(String),
    );
  });

  it('TC-CWA-14: Completing or cancelling the active booking immediately unlocks switching to Salon B', async () => {
    const { controller, prisma, flushQueue, handleSpy } = await buildStack({
      users: [{ id: 'u1', phone: CUSTOMER_CANONICAL, name: 'Aarav', lastActiveSalonId: SALON_A_ID }],
      salonUsers: [{ id: 'su-a1', salonId: SALON_A_ID, userId: 'u1', isBookingBlocked: false }],
      appointments: [
        {
          id: 'appt-lock-2',
          salonId: SALON_A_ID,
          salonUserId: 'su-a1',
          serviceId: 'svc-a',
          stylistId: 'sty-a',
          status: AppointmentStatus.BOOKED,
          startAt: new Date(Date.now() + 2 * 3600 * 1000),
        },
      ],
    });

    // Mark appointment COMPLETED -> lock clears immediately
    prisma.tables.appointment[0].status = AppointmentStatus.COMPLETED;

    await controller.handleWebhook(webhookBody({ text: 'Hi_ROYAL01' }), createMockRes());
    await flushQueue();
    expect(prisma.tables.user[0].lastActiveSalonId).toBe(SALON_B_ID);
    expect(handleSpy).toHaveBeenCalledWith(
      SALON_B_ID,
      CUSTOMER_WA_DIGITS,
      'Hi_ROYAL01',
      undefined,
      CENTRAL_PHONE_ID,
      expect.any(String),
    );
  });

  it('TC-CWA-15: Active booking at an INACTIVE salon does not trap the customer from switching salons', async () => {
    const { controller, prisma, flushQueue } = await buildStack({
      users: [{ id: 'u1', phone: CUSTOMER_CANONICAL, name: 'Aarav', lastActiveSalonId: SALON_A_ID }],
      salonUsers: [{ id: 'su-a1', salonId: SALON_A_ID, userId: 'u1', isBookingBlocked: false }],
      appointments: [
        {
          id: 'appt-inactive-1',
          salonId: SALON_A_ID,
          salonUserId: 'su-a1',
          serviceId: 'svc-a',
          stylistId: 'sty-a',
          status: AppointmentStatus.BOOKED,
          startAt: new Date(Date.now() + 2 * 3600 * 1000),
        },
      ],
    });
    prisma.tables.salon[0].status = SalonStatus.INACTIVE;

    await controller.handleWebhook(webhookBody({ text: 'Hi_ROYAL01' }), createMockRes());
    await flushQueue();
    expect(prisma.tables.user[0].lastActiveSalonId).toBe(SALON_B_ID);
  });

  it('TC-CWA-16: DEDICATED salon booking attempt and simulator Hi_<CODE> enforce the same cross-salon active-booking lock', async () => {
    const { whatsAppService, prisma } = await buildStack({
      users: [{ id: 'u1', phone: CUSTOMER_CANONICAL, name: 'Aarav', lastActiveSalonId: SALON_A_ID }],
      salonUsers: [{ id: 'su-a1', salonId: SALON_A_ID, userId: 'u1', isBookingBlocked: false }],
      appointments: [
        {
          id: 'appt-pending-1',
          salonId: SALON_A_ID,
          salonUserId: 'su-a1',
          serviceId: 'svc-a',
          stylistId: 'sty-a',
          status: AppointmentStatus.PENDING_ACCEPTANCE,
          startAt: new Date(Date.now() + 30 * 60 * 1000),
        },
      ],
    });
    // Give Salon DED at least 1 active service & stylist so it passes operational check
    prisma.tables.salon[2].services = [
      { id: 'svc-c', name: 'Cut', price: 400, durationMinutes: 30, gender: ServiceGender.UNISEX, status: 'ACTIVE' },
    ];
    prisma.tables.salon[2].stylists = [
      { id: 'sty-c', name: 'Zoya', status: 'ACTIVE', services: [{ serviceId: 'svc-c' }] },
    ];

    // 1. Simulator Hi_ROYAL01 while PENDING_ACCEPTANCE exists at Salon A
    const simLock = await whatsAppService.handleIncomingMessage(
      SALON_A_ID,
      CUSTOMER_WA_DIGITS,
      'Hi_ROYAL01',
      undefined,
      'simulator',
      'Aarav',
    );
    expect(simLock.replyMessage).toContain('Active Booking In Progress');
    expect(prisma.tables.user[0].lastActiveSalonId).toBe(SALON_A_ID);

    // 2. Customer taps Book Slot on DEDICATED Salon C while active booking exists at Salon A
    const dedLock = await whatsAppService.handleIncomingMessage(
      SALON_DED_ID,
      CUSTOMER_WA_DIGITS,
      'Book Slot',
      WhatsAppButtonId.BOOK,
      DEDICATED_PHONE_ID,
      'Aarav',
    );
    expect(dedLock.replyMessage).toContain('Active Booking In Progress');
    expect(dedLock.state).toBe(ConversationState.START);
  });

  it('TC-CWA-17: Strict validation ignores interactive button titles ("Book Slot"), allows edge punctuation ("Hi_GLAMO01!"), and rejects malformed "Hi_@@!"', async () => {
    const { controller, sent, prisma, flushQueue, handleSpy } = await buildStack();

    // 1. Malformed explicit code "Hi_@@!" -> reported as code not found (NOT generic welcome greeting)
    await controller.handleWebhook(webhookBody({ text: 'Hi_@@!' }), createMockRes());
    await flushQueue();
    expect(sent[0].payload.textBody).toContain('Salon Code Not Found');

    // 2. Typed "book slot" by brand-new user -> does NOT trigger explicit `with code *SLOT*`
    sent.length = 0;
    await controller.handleWebhook(webhookBody({ text: 'book slot' }), createMockRes());
    await flushQueue();
    expect(sent[0].payload.textBody).not.toContain('with code *SLOT*');
    expect(sent[0].payload.textBody).toContain('Salon Code');

    // 3. Edge punctuation "Hi_GLAMO01!" binds Salon A cleanly
    sent.length = 0;
    await controller.handleWebhook(webhookBody({ text: 'Hi_GLAMO01!' }), createMockRes());
    await flushQueue();
    expect(prisma.tables.user[0].lastActiveSalonId).toBe(SALON_A_ID);
    expect(sent[sent.length - 1].payload.bodyText).toContain('Glamour Studio');

    // 3B. Typed "book slot" while bound to Salon A routes cleanly into Salon A (never triggers Salon Code Not Found)
    handleSpy.mockClear();
    await controller.handleWebhook(webhookBody({ text: 'book slot' }), createMockRes());
    await flushQueue();
    expect(handleSpy).toHaveBeenCalledWith(
      SALON_A_ID,
      CUSTOMER_WA_DIGITS,
      'book slot',
      undefined,
      CENTRAL_PHONE_ID,
      expect.any(String),
    );

    // 4. Button tap with title "Book Slot" (without emoji) runs btn_book instead of code lookup for "SLOT"
    handleSpy.mockClear();
    await controller.handleWebhook(
      webhookBody({ buttonId: WhatsAppButtonId.BOOK, buttonTitle: 'Book Slot' }),
      createMockRes(),
    );
    await flushQueue();
    expect(handleSpy).toHaveBeenCalledWith(
      SALON_A_ID,
      CUSTOMER_WA_DIGITS,
      'Book Slot',
      WhatsAppButtonId.BOOK,
      CENTRAL_PHONE_ID,
      expect.any(String),
    );
  });

  it('TC-CWA-18: Rejects binding central WHATSAPP_PHONE_NUMBER_ID as DEDICATED across SalonsService & WhatsAppService', async () => {
    const { whatsAppService, prisma } = await buildStack();
    const prismaWithAdmin: any = Object.create(prisma);
    prismaWithAdmin.admin = { findUnique: jest.fn(async () => null) };
    const configStub: any = {
      get: jest.fn((k: string) => (k === 'whatsapp.phoneNumberId' ? CENTRAL_PHONE_ID : undefined)),
    };
    const salonsService = new SalonsService(
      prismaWithAdmin,
      configStub,
      whatsAppService,
      { emitSalonCreated: jest.fn() } as any,
    );

    await expect(
      salonsService.createSalonBySuperAdmin('super-1', {
        name: 'Conflict Salon',
        email: 'conflict@test.com',
        phone: '+919911223344',
        ownerName: 'Owner',
        salonCode: 'CONF01',
        whatsappMode: 'DEDICATED',
        whatsappPhoneNumberId: CENTRAL_PHONE_ID,
      } as any),
    ).rejects.toThrow(/platform central WhatsApp Phone Number ID/i);

    await expect(salonsService.linkSalonWhatsAppAccount(SALON_A_ID, CENTRAL_PHONE_ID)).rejects.toThrow(
      /platform central WhatsApp Phone Number ID/i,
    );

    await expect(
      salonsService.updateSalonWhatsAppConfig(SALON_A_ID, { phoneNumberId: CENTRAL_PHONE_ID }),
    ).rejects.toThrow(/platform central WhatsApp Phone Number ID/i);

    await expect(
      whatsAppService.connectSalonWhatsApp(SALON_A_ID, { phoneNumberId: CENTRAL_PHONE_ID }),
    ).rejects.toThrow(/platform central WhatsApp Phone Number ID/i);
  });

  it('TC-CWA-19: Legacy DB row holding central phoneNumberId in DEDICATED mode (even DEACTIVATED) never locks out Central routing or Hi_<CODE>', async () => {
    const { controller, sent, prisma, flushQueue } = await buildStack();

    // Inject corrupt legacy state: Salon A accidentally marked DEDICATED on CENTRAL_PHONE_ID & DEACTIVATED
    prisma.tables.whatsAppAccount[0].mode = WhatsAppMode.DEDICATED;
    prisma.tables.whatsAppAccount[0].phoneNumberId = CENTRAL_PHONE_ID;
    prisma.tables.salon[0].status = SalonStatus.DEACTIVATED;

    // 1. Brand-new customer sending "Hi" to central number STILL receives code prompt (never deactivated lockout!)
    await controller.handleWebhook(webhookBody({ text: 'Hi' }), createMockRes());
    await flushQueue();
    expect(sent[0].payload.textBody).toContain('Salon Code');
    expect(sent[0].payload.textBody).not.toContain('temporarily inactive');

    // 2. Customer scanning/sending "Hi_ROYAL01" routes cleanly to Salon B
    sent.length = 0;
    await controller.handleWebhook(webhookBody({ text: 'Hi_ROYAL01' }), createMockRes());
    await flushQueue();
    expect(prisma.tables.user[0].lastActiveSalonId).toBe(SALON_B_ID);
    expect(sent[sent.length - 1].payload.bodyText).toContain('Royal Cuts');
  });

  it('TC-CWA-20: Unready (0 services/stylists), deactivated, or deleted lastActiveSalon clears stale link without emitting "Our salon Notice" and lets Hi_ROYAL01 switch immediately', async () => {
    const { controller, whatsAppService, sent, prisma, flushQueue } = await buildStack({
      users: [{ id: 'u1', phone: CUSTOMER_CANONICAL, name: 'Aarav', lastActiveSalonId: SALON_A_ID }],
    });

    // 1. Salon A becomes unready (0 services) even though DB status is still ACTIVE -> clears lastActiveSalonId cleanly
    prisma.tables.salon[0].services = [];
    await controller.handleWebhook(webhookBody({ text: 'Hi' }), createMockRes());
    await flushQueue();
    expect(prisma.tables.user[0].lastActiveSalonId).toBeNull();
    expect(sent[0].payload.textBody).not.toContain('Our salon Notice');
    expect(sent[0].payload.textBody).toContain('Salon Code');

    // 2. Direct/stale cache invocation when salon no longer exists in DB NEVER outputs "Our salon Notice" and switches via Hi_ROYAL01
    sent.length = 0;
    prisma.tables.user[0].lastActiveSalonId = 'deleted-salon-id';
    const deletedFallback = await whatsAppService.handleIncomingMessage(
      'deleted-salon-id',
      CUSTOMER_WA_DIGITS,
      'Hi',
      undefined,
      CENTRAL_PHONE_ID,
      'Aarav',
    );
    expect(deletedFallback.replyMessage).not.toContain('Our salon Notice');
    expect(deletedFallback.replyMessage).toContain('Salon Code');
    expect(prisma.tables.user[0].lastActiveSalonId).toBeNull();

    // 3. Switching directly via Hi_ROYAL01 out of missing/unready salon opens Royal Cuts seamlessly
    const switched = await whatsAppService.handleIncomingMessage(
      'deleted-salon-id',
      CUSTOMER_WA_DIGITS,
      'Hi_ROYAL01',
      undefined,
      CENTRAL_PHONE_ID,
      'Aarav',
    );
    expect(switched.replyMessage).toContain('Royal Cuts');
  });

  it('TC-CWA-21: Inactive-appointment button tap clears lastActiveSalonId only when it matches that dead salon', async () => {
    const { controller, sent, prisma, flushQueue } = await buildStack({
      users: [{ id: 'u1', phone: CUSTOMER_CANONICAL, name: 'Aarav', lastActiveSalonId: SALON_A_ID }],
      salonUsers: [{ id: 'su-a1', salonId: SALON_A_ID, userId: 'u1', isBookingBlocked: false }],
      appointments: [
        {
          id: 'appt-dead-a',
          salonId: SALON_A_ID,
          salonUserId: 'su-a1',
          status: AppointmentStatus.CONFIRMED,
        },
      ],
    });
    prisma.tables.salon[0].status = SalonStatus.DEACTIVATED;

    await controller.handleWebhook(
      webhookBody({ buttonId: 'propose_accept_appt-dead-a', buttonTitle: 'Accept' }),
      createMockRes(),
    );
    await flushQueue();
    expect(sent[0].payload.textBody).toContain('currently inactive');
    expect(prisma.tables.user[0].lastActiveSalonId).toBeNull();
  });

  it('TC-CWA-22: Truly DEDICATED channel blocks cross-salon Hi_GLAMO01 leakage, and its deactivation does not disturb Central SHARED salons', async () => {
    const { controller, whatsAppService, sent, prisma, flushQueue } = await buildStack();
    prisma.tables.salon[2].services = [
      { id: 'svc-c', name: 'Cut', price: 400, durationMinutes: 30, gender: ServiceGender.UNISEX, status: 'ACTIVE' },
    ];
    prisma.tables.salon[2].stylists = [
      { id: 'sty-c', name: 'Zoya', status: 'ACTIVE', services: [{ serviceId: 'svc-c' }] },
    ];

    // 1. Customer messaging Salon C's DEDICATED phoneNumberId with "Hi_GLAMO01" must NOT leak Glamour Studio's menu
    const isolated = await whatsAppService.handleIncomingMessage(
      SALON_DED_ID,
      CUSTOMER_WA_DIGITS,
      'Hi_GLAMO01',
      undefined,
      DEDICATED_PHONE_ID,
      'Aarav',
    );
    expect(isolated.replyMessage).toContain('exclusively for *Crown Dedicated*');
    expect(isolated.replyMessage).not.toContain('Book Salon');

    // 2. Deactivating DEDICATED Salon C only stops Salon C's DEDICATED number; Central Hi_GLAMO01 still works cleanly
    sent.length = 0;
    prisma.tables.salon[2].status = SalonStatus.DEACTIVATED;
    WhatsAppController.invalidateRouting(DEDICATED_PHONE_ID);

    await controller.handleWebhook(webhookBody({ phoneNumberId: DEDICATED_PHONE_ID, text: 'Hi' }), createMockRes());
    await flushQueue();
    expect(sent[0].payload.textBody).toContain('Crown Dedicated Status Update');

    sent.length = 0;
    await controller.handleWebhook(webhookBody({ phoneNumberId: CENTRAL_PHONE_ID, text: 'Hi_GLAMO01' }), createMockRes());
    await flushQueue();
    expect(sent[sent.length - 1].payload.bodyText).toContain('Glamour Studio');
  });

  it('TC-CWA-23: WhatsAppSenderService fails closed when DEDICATED account has null or central phoneNumberId', async () => {
    const centralSender = new WhatsAppSenderService(
      {
        whatsAppAccount: {
          findFirst: jest.fn(async () => ({
            mode: WhatsAppMode.DEDICATED,
            phoneNumberId: CENTRAL_PHONE_ID,
            isActive: true,
          })),
        },
        whatsAppLog: { create: jest.fn() },
      } as any,
      {
        get: jest.fn((k: string) =>
          k === 'whatsapp.phoneNumberId'
            ? CENTRAL_PHONE_ID
            : k === 'whatsapp.accessToken'
              ? 'central-token'
              : undefined,
        ),
      } as any,
    );

    const fetchSpy = jest.spyOn(global as any, 'fetch').mockImplementation(async () => ({ ok: true, json: async () => ({}) }));
    try {
      const ok = await centralSender.sendMetaMessage(CUSTOMER_WA_DIGITS, { textBody: 'Test' }, undefined, SALON_DED_ID);
      expect(ok).toBe(false);
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('TC-CWA-24: Deactivation cancels PENDING_ACCEPTANCE & PENDING_RESCHEDULE, clears lastActiveSalonId, invalidates caches, and Services/Staff never override DEACTIVATED', async () => {
    const mockCancel = jest.fn(async () => true);
    const invalidateStateSpy = jest.fn();
    const invalidateCatalogSpy = jest.fn();

    const mockPrisma: any = {
      salon: {
        findUnique: jest.fn(async () => ({
          id: SALON_A_ID,
          name: 'Glamour Studio',
          status: SalonStatus.ACTIVE,
          timezone: 'Asia/Kolkata',
          whatsappAccount: { phoneNumberId: DEDICATED_PHONE_ID },
        })),
        update: jest.fn(async ({ data }: any) => ({ id: SALON_A_ID, ...data })),
      },
      appointment: {
        findMany: jest.fn(async ({ where }: any) => {
          expect(where.status.in).toEqual(ACTIVE_LOCK_BOOKING_STATUSES);
          return [{ id: 'appt-quick-1', status: AppointmentStatus.PENDING_ACCEPTANCE }];
        }),
      },
      user: { updateMany: jest.fn(async () => ({ count: 1 })) },
      stylist: { count: jest.fn(async () => 1) },
      service: { count: jest.fn(async () => 1) },
    };

    const salonsService = new SalonsService(
      mockPrisma,
      { get: jest.fn() } as any,
      { invalidateSalonState: invalidateStateSpy, assertNotCentralPhoneId: jest.fn() } as any,
      { cancelBooking: mockCancel } as any,
    );

    await salonsService.toggleSalonStatus(SALON_A_ID, true);
    expect(mockCancel).toHaveBeenCalledWith(SALON_A_ID, 'appt-quick-1', expect.any(Object));
    expect(mockPrisma.user.updateMany).toHaveBeenCalledWith({
      where: { lastActiveSalonId: SALON_A_ID },
      data: { lastActiveSalonId: null },
    });
    expect(invalidateStateSpy).toHaveBeenCalledWith(SALON_A_ID, [DEDICATED_PHONE_ID]);

    // Now simulate salon status is DEACTIVATED and a service/stylist sync runs
    mockPrisma.salon.findUnique.mockResolvedValue({ id: SALON_A_ID, status: SalonStatus.DEACTIVATED });
    mockPrisma.salon.update.mockClear();

    const servicesService = new ServicesService(
      mockPrisma,
      { emitSalonEvent: jest.fn() } as any,
      { invalidateSalonCatalog: invalidateCatalogSpy } as any,
    );
    await (servicesService as any).syncSalonActiveStatus(SALON_A_ID);
    expect(mockPrisma.salon.update).not.toHaveBeenCalled();
    expect(invalidateCatalogSpy).toHaveBeenCalledWith(SALON_A_ID);

    invalidateCatalogSpy.mockClear();
    const staffService = new StaffService(
      mockPrisma,
      { emitSalonEvent: jest.fn() } as any,
      new StylistStatusEngine(mockPrisma),
      { invalidateSalonCatalog: invalidateCatalogSpy } as any,
    );
    await (staffService as any).syncSalonActiveStatus(SALON_A_ID);
    expect(mockPrisma.salon.update).not.toHaveBeenCalled();
    expect(invalidateCatalogSpy).toHaveBeenCalledWith(SALON_A_ID);
  });
});
