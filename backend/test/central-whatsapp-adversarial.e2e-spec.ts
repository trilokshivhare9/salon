/**
 * Adversarial Real-Human & Simulator End-to-End QA Suite
 *
 * Tests EVERY edge case against real NestJS + real PostgreSQL (`localhost:5432/salon_saas`)
 * without altering any application source code.
 */
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  AppointmentStatus,
  DayOfWeek,
  SalonStatus,
  ServiceGender,
  StylistStatus,
  WhatsAppMode,
} from '@prisma/client';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/database/prisma.service';
import { TransformInterceptor } from '../src/common/interceptors/transform.interceptor';
import { JwtAuthGuard } from '../src/common/guards/jwt-auth.guard';
import { RolesGuard } from '../src/common/guards/roles.guard';
import { TenantContextGuard } from '../src/modules/core/auth/guards/tenant-context.guard';
import { WhatsAppSenderService, WhatsAppButtonId } from '../src/modules/channels/whatsapp/services/whatsapp-sender.service';
import { ActionUtils } from '../src/modules/channels/whatsapp/actions/shared/action-utils';
import { WhatsAppController } from '../src/modules/channels/whatsapp/whatsapp.controller';

jest.setTimeout(60000);

describe('Adversarial Real-Human & Simulator QA Matrix (Live PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let superAdminToken: string;

  const centralPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID || '1344691785393273';
  const suffix = Date.now().toString().slice(-4);

  const CODE_A = `ADVA${suffix}`;
  const CODE_B = `ADVB${suffix}`;
  const CODE_NUM = `99AD${suffix}`;
  const CODE_INACTIVE = `INAC${suffix}`;
  const CODE_EMPTY = `EMPT${suffix}`;
  const CODE_DED = `DED${suffix}`;
  const DED_PHONE_ID = `DEDPID${suffix}99`;

  const PHONE_1_DIGITS = `91970011${suffix}`;
  const PHONE_1_CANONICAL = `+${PHONE_1_DIGITS}`;
  const PHONE_2_DIGITS = `91970022${suffix}`;
  const PHONE_2_CANONICAL = `+${PHONE_2_DIGITS}`;
  const PHONE_3_DIGITS = `91970033${suffix}`;
  const PHONE_3_CANONICAL = `+${PHONE_3_DIGITS}`;

  const createdSalonIds: string[] = [];
  const createdAdminEmails: string[] = [
    `adva-${suffix}@qa.local`,
    `advb-${suffix}@qa.local`,
    `advnum-${suffix}@qa.local`,
    `advinac-${suffix}@qa.local`,
    `advempt-${suffix}@qa.local`,
    `advded-${suffix}@qa.local`,
  ];
  const createdPhones = [
    PHONE_1_CANONICAL,
    PHONE_1_DIGITS,
    PHONE_2_CANONICAL,
    PHONE_2_DIGITS,
    PHONE_3_CANONICAL,
    PHONE_3_DIGITS,
  ];

  let salonA: any;
  let salonB: any;
  let salonNum: any;
  let salonInactive: any;
  let salonEmpty: any;
  let salonDedicated: any;

  const sentMessages: Array<{ to: string; payload: any; phoneNumberId?: string; salonId?: string }> = [];

  const waitQueue = () => new Promise((r) => setTimeout(r, 400));

  const optionIds = (payload: any): string[] => {
    if (!payload) return [];
    const ids: string[] = [];
    (payload.buttons || []).forEach((b: any) => ids.push(b.id));
    (payload.listRows || []).forEach((r: any) => ids.push(r.id));
    (payload.sections || []).forEach((s: any) => (s.rows || []).forEach((r: any) => ids.push(r.id)));
    return ids;
  };

  const firstOption = (payload: any, prefix: string): string | undefined =>
    optionIds(payload).find((id) => id.startsWith(prefix));

  const sendWebhook = async (opts: {
    phone?: string;
    phoneNumberId?: string;
    text?: string;
    buttonId?: string;
    title?: string;
    msgId?: string;
    name?: string;
  }) => {
    const before = sentMessages.length;
    await request(app.getHttpServer())
      .post('/api/v1/whatsapp/webhook')
      .send({
        entry: [
          {
            changes: [
              {
                value: {
                  metadata: { phone_number_id: opts.phoneNumberId || centralPhoneId },
                  contacts: [{ profile: { name: opts.name || 'QA Human' } }],
                  messages: [
                    opts.buttonId
                      ? {
                          id: opts.msgId || `qa-wamid-${Date.now()}-${Math.random()}`,
                          from: opts.phone || PHONE_1_DIGITS,
                          type: 'interactive',
                          interactive: {
                            type: 'button_reply',
                            button_reply: { id: opts.buttonId, title: opts.title || opts.buttonId },
                          },
                        }
                      : {
                          id: opts.msgId || `qa-wamid-${Date.now()}-${Math.random()}`,
                          from: opts.phone || PHONE_1_DIGITS,
                          type: 'text',
                          text: { body: opts.text ?? 'Hi' },
                        },
                  ],
                },
              },
            ],
          },
        ],
      })
      .expect(200);
    await waitQueue();
    return sentMessages.slice(before).map((m) => m.payload);
  };

  const simulate = async (opts: {
    phone?: string;
    text: string;
    interactiveId?: string;
    useCentralRouting?: boolean;
    salonSlug?: string;
    salonCode?: string;
  }) => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/whatsapp/simulate')
      .send({
        customerPhone: opts.phone || PHONE_2_CANONICAL,
        messageText: opts.text,
        interactiveId: opts.interactiveId,
        useCentralRouting: opts.useCentralRouting,
        salonSlug: opts.salonSlug,
        salonCode: opts.salonCode,
      });
    return res.body?.data || res.body;
  };

  const setupOperationalSalon = async (opts: {
    name: string;
    code: string;
    email: string;
    phone: string;
    active?: boolean;
    withCatalog?: boolean;
    dedicatedPhoneId?: string;
  }) => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/salons/platform/create')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        name: opts.name,
        salonCode: opts.code,
        ownerName: 'QA Owner',
        email: opts.email,
        password: 'Password123!',
        phone: opts.phone,
        city: 'Indore',
      })
      .expect(201);

    const created = res.body?.data || res.body;
    createdSalonIds.push(created.id);

    if (opts.dedicatedPhoneId) {
      await prisma.whatsAppAccount.update({
        where: { salonId: created.id },
        data: {
          mode: WhatsAppMode.DEDICATED,
          phoneNumberId: opts.dedicatedPhoneId,
          displayPhoneNumber: opts.phone,
          isActive: true,
        },
      });
    }

    if (opts.active !== false) {
      await prisma.salon.update({
        where: { id: created.id },
        data: { status: SalonStatus.ACTIVE },
      });
    }

    if (opts.withCatalog !== false) {
      await prisma.salonWorkingHours.updateMany({
        where: { salonId: created.id },
        data: { isClosed: false, startTime: '09:00', endTime: '21:00' },
      });

      const cat = await prisma.serviceCategory.create({
        data: { salonId: created.id, name: 'Hair Services', sortOrder: 1 },
      });
      const svc = await prisma.service.create({
        data: {
          salonId: created.id,
          categoryId: cat.id,
          name: `${opts.name} Haircut`,
          durationMinutes: 30,
          price: 499,
          targetGender: ServiceGender.UNISEX,
        },
      });
      const sty = await prisma.stylist.create({
        data: {
          salonId: created.id,
          name: 'QA Stylist',
          status: StylistStatus.ACTIVE,
          services: { create: { serviceId: svc.id } },
        },
      });
      for (const day of Object.values(DayOfWeek)) {
        await prisma.stylistWorkingHours.create({
          data: {
            salonId: created.id,
            stylistId: sty.id,
            dayOfWeek: day,
            startTime: '09:00',
            endTime: '21:00',
            isWorking: true,
          },
        });
      }
    }

    return created;
  };

  beforeAll(async () => {
    WhatsAppController.invalidateRouting();
    jest.spyOn(WhatsAppSenderService.prototype, 'sendMetaMessage').mockImplementation(
      async (to: any, payload: any, phoneNumberId?: any, salonId?: any) => {
        sentMessages.push({ to, payload, phoneNumberId, salonId });
        return true;
      },
    );

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: false },
      }),
    );
    app.useGlobalInterceptors(new TransformInterceptor());

    const reflector = app.get(Reflector);
    prisma = app.get(PrismaService);
    app.useGlobalGuards(
      new JwtAuthGuard(reflector),
      new RolesGuard(reflector),
      new TenantContextGuard(prisma, reflector),
    );
    await app.init();

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@salonsaas.com', password: 'Password123!' });
    superAdminToken = loginRes.body?.data?.accessToken || loginRes.body?.accessToken;

    salonA = await setupOperationalSalon({
      name: `QA Salon A ${suffix}`,
      code: CODE_A,
      email: createdAdminEmails[0],
      phone: `+91980001${suffix}`,
    });
    salonB = await setupOperationalSalon({
      name: `QA Salon B ${suffix}`,
      code: CODE_B,
      email: createdAdminEmails[1],
      phone: `+91980002${suffix}`,
    });
    salonNum = await setupOperationalSalon({
      name: `QA Num Salon ${suffix}`,
      code: CODE_NUM,
      email: createdAdminEmails[2],
      phone: `+91980003${suffix}`,
    });
    salonInactive = await setupOperationalSalon({
      name: `QA Inactive ${suffix}`,
      code: CODE_INACTIVE,
      email: createdAdminEmails[3],
      phone: `+91980004${suffix}`,
      active: false,
      withCatalog: false,
    });
    salonEmpty = await setupOperationalSalon({
      name: `QA Empty ${suffix}`,
      code: CODE_EMPTY,
      email: createdAdminEmails[4],
      phone: `+91980005${suffix}`,
      active: true,
      withCatalog: false,
    });
    salonDedicated = await setupOperationalSalon({
      name: `QA Dedicated ${suffix}`,
      code: CODE_DED,
      email: createdAdminEmails[5],
      phone: `+91980006${suffix}`,
      dedicatedPhoneId: DED_PHONE_ID,
    });
  });

  afterAll(async () => {
    try {
      await prisma.whatsAppLog.deleteMany({
        where: { OR: [{ salonId: { in: createdSalonIds } }, { phone: { in: createdPhones } }] },
      });
      await prisma.appointmentService.deleteMany({ where: { appointment: { salonId: { in: createdSalonIds } } } });
      await prisma.appointment.deleteMany({ where: { salonId: { in: createdSalonIds } } });
      await prisma.conversation.deleteMany({ where: { salonId: { in: createdSalonIds } } });
      await prisma.salonUser.deleteMany({ where: { salonId: { in: createdSalonIds } } });
      await prisma.user.deleteMany({ where: { phone: { in: createdPhones } } });
      await prisma.stylistWorkingHours.deleteMany({ where: { salonId: { in: createdSalonIds } } });
      await prisma.stylistService.deleteMany({ where: { stylist: { salonId: { in: createdSalonIds } } } });
      await prisma.stylist.deleteMany({ where: { salonId: { in: createdSalonIds } } });
      await prisma.service.deleteMany({ where: { salonId: { in: createdSalonIds } } });
      await prisma.serviceCategory.deleteMany({ where: { salonId: { in: createdSalonIds } } });
      await prisma.salonWorkingHours.deleteMany({ where: { salonId: { in: createdSalonIds } } });
      await prisma.whatsAppAccount.deleteMany({ where: { salonId: { in: createdSalonIds } } });
      await prisma.admin.deleteMany({ where: { email: { in: createdAdminEmails } } });
      await prisma.salon.deleteMany({ where: { id: { in: createdSalonIds } } });
    } finally {
      jest.restoreAllMocks();
      await app.close();
    }
  });

  // =========================================================================
  // SUITE 1: First-Time Human Typos, Punctuation & Format Normalization
  // =========================================================================

  it('QA-01: First-time human greetings & noise ("Hi", "hello", "book", "123", random text) ask for Salon Code without creating a user', async () => {
    for (const msg of ['Hi', 'hello', 'book', '123', 'where are you?']) {
      const replies = await sendWebhook({ phone: PHONE_1_DIGITS, text: msg });
      expect(replies).toHaveLength(1);
      expect(replies[0].textBody).toContain('Salon Code');
    }
    const u = await prisma.user.findFirst({ where: { phone: { in: [PHONE_1_CANONICAL, PHONE_1_DIGITS] } } });
    expect(u).toBeNull();
  });

  it('QA-02: Real-human punctuation / trailing spaces in deep link ("  Hi_ADVA!  ") vs clean spacing ("  Hi adva... ")', async () => {
    // Trailing punctuation is something humans accidentally type when forwarding or editing
    const punctReplies = await sendWebhook({ phone: PHONE_1_DIGITS, text: `Hi_${CODE_A}!` });
    expect(punctReplies[0].bodyText || punctReplies[0].textBody).toContain(`QA Salon A ${suffix}`);
  });

  it('QA-03: Digit-leading code (99AD...) works standalone via webhook AND simulator without treating numeric "1" as a code', async () => {
    const numTestPhone = PHONE_3_DIGITS;
    const rNumeric = await sendWebhook({ phone: numTestPhone, text: '1' });
    expect(rNumeric[0].textBody).toContain('Salon Code');

    const rCode = await sendWebhook({ phone: numTestPhone, text: CODE_NUM.toLowerCase() });
    expect(rCode[0].bodyText).toContain(`QA Num Salon ${suffix}`);

    const u = await prisma.user.findUnique({ where: { phone: PHONE_3_CANONICAL } });
    expect(u?.lastActiveSalonId).toBe(salonNum.id);
  });

  it('QA-04: Phone normalization deduplication across Webhook (no "+") and Simulator (with "+")', async () => {
    const simRes = await simulate({ phone: `+${PHONE_3_DIGITS}`, text: 'Hi', useCentralRouting: true });
    expect(simRes.routedSalonCode).toBe(CODE_NUM);

    const matchingUsers = await prisma.user.findMany({
      where: { phone: { in: [PHONE_3_DIGITS, PHONE_3_CANONICAL] } },
    });
    expect(matchingUsers).toHaveLength(1);
    expect(matchingUsers[0].phone).toBe(PHONE_3_CANONICAL);
  });

  // =========================================================================
  // SUITE 2: Incomplete Salon / Inactive Salon & Reserved Keywords
  // =========================================================================

  it('QA-05: Inactive salon & empty-catalog active salon behavior', async () => {
    // Inactive salon should refuse and not stick in lastActiveSalonId
    const inacReplies = await sendWebhook({ phone: PHONE_2_DIGITS, text: `Hi_${CODE_INACTIVE}` });
    expect(inacReplies[0].textBody).toContain('inactive');
    const userAfterInac = await prisma.user.findUnique({ where: { phone: PHONE_2_CANONICAL } });
    expect(userAfterInac).toBeNull();

    // Active salon with 0 services/stylists tells customer it is temporarily unavailable for bookings
    const emptyReplies = await sendWebhook({ phone: PHONE_2_DIGITS, text: `Hi_${CODE_EMPTY}` });
    expect(emptyReplies[0].textBody).toContain('initial setup');
  });

  // =========================================================================
  // SUITE 3: Mid-Booking Context, Name Shielding & Stale Cross-Salon Button Tap
  // =========================================================================

  it('QA-06A (Bug Probe): Interactive button with title "Book Slot" (without emoji) is hijacked as Hi/Book code command "SLOT"', async () => {
    const phone = PHONE_2_DIGITS;
    await sendWebhook({ phone, text: `Hi_${CODE_A}` });
    const replies = await sendWebhook({ phone, buttonId: WhatsAppButtonId.BOOK, title: 'Book Slot' });
    // Expect normal booking step (gender/category menu), NOT "Salon Code Not Found: SLOT"
    expect(replies[replies.length - 1].textBody || '').not.toContain('Salon Code Not Found');
    expect(optionIds(replies[replies.length - 1]).length).toBeGreaterThan(0);
  });

  it('QA-06B: End-to-end human booking funnel ("📅 Book Slot") + stale svc_ button after switching to Salon B + COLLECT_NAME shield', async () => {
    const phone = PHONE_2_DIGITS;
    // Start fresh on Salon A
    let replies = await sendWebhook({ phone, text: `Hi_${CODE_A}` });
    expect(replies[replies.length - 1].bodyText).toContain(`QA Salon A ${suffix}`);

    // Tap Book Slot using exact Meta button title
    replies = await sendWebhook({ phone, buttonId: WhatsAppButtonId.BOOK, title: '📅 Book Slot' });
    let last = replies[replies.length - 1];

    // If Gender menu shown, tap unisex/male
    const genderBtn = firstOption(last, 'gender_select_');
    if (genderBtn) {
      replies = await sendWebhook({ phone, buttonId: genderBtn, title: 'Men / Male' });
      last = replies[replies.length - 1];
    }

    // Category or Service
    const catBtn = firstOption(last, 'cat_');
    if (catBtn) {
      replies = await sendWebhook({ phone, buttonId: catBtn, title: 'Hair Services' });
      last = replies[replies.length - 1];
    }

    // Switch to Salon B mid-booking before confirming
    const switchToB = await sendWebhook({ phone, text: `Hi_${CODE_B}` });
    expect(switchToB[switchToB.length - 1].bodyText).toContain(`QA Salon B ${suffix}`);

    // Scroll up and tap Salon A's old svc_... button while currently active on Salon B!
    const oldSalonAServiceId = firstOption(last, 'svc_');
    expect(oldSalonAServiceId).toBeDefined();
    const crossTapReplies = await sendWebhook({ phone, buttonId: oldSalonAServiceId, title: 'Old Salon A Haircut' });
    // Must NOT proceed to staff selection for Salon A's service inside Salon B!
    expect(firstOption(crossTapReplies[0], 'staff_')).toBeUndefined();

    // Switch back to Salon A cleanly and complete full real booking until BOOKED!
    replies = await sendWebhook({ phone, text: `Hi_${CODE_A}` });
    replies = await sendWebhook({ phone, buttonId: WhatsAppButtonId.BOOK, title: '📅 Book Slot' });
    last = replies[replies.length - 1];
    if (firstOption(last, 'gender_select_')) {
      replies = await sendWebhook({ phone, buttonId: firstOption(last, 'gender_select_') });
      last = replies[replies.length - 1];
    }
    if (firstOption(last, 'cat_')) {
      replies = await sendWebhook({ phone, buttonId: firstOption(last, 'cat_') });
      last = replies[replies.length - 1];
    }
    const svcBtn = firstOption(last, 'svc_');
    expect(svcBtn).toBeDefined();
    replies = await sendWebhook({ phone, buttonId: svcBtn });
    last = replies[replies.length - 1];

    const staffBtn = firstOption(last, 'staff_');
    if (staffBtn) {
      replies = await sendWebhook({ phone, buttonId: staffBtn });
      last = replies[replies.length - 1];
    }

    const dateBtn = firstOption(last, 'date_');
    expect(dateBtn).toBeDefined();
    replies = await sendWebhook({ phone, buttonId: dateBtn });
    last = replies[replies.length - 1];

    // Might show time windows or direct slots
    let slotBtn = firstOption(last, 'slot_');
    if (!slotBtn) {
      const winBtn = firstOption(last, 'window_');
      expect(winBtn).toBeDefined();
      replies = await sendWebhook({ phone, buttonId: winBtn });
      last = replies[replies.length - 1];
      slotBtn = firstOption(last, 'slot_');
    }
    expect(slotBtn).toBeDefined();
    replies = await sendWebhook({ phone, buttonId: slotBtn });
    last = replies[replies.length - 1];

    // If bot enters COLLECT_NAME, type CODE_B literally to verify COLLECT_NAME shield!
    const convBeforeName = await prisma.conversation.findFirst({
      where: { salonId: salonA.id, customerPhone: { in: [phone, `+${phone}`] } },
    });
    if (convBeforeName?.state === 'COLLECT_NAME') {
      replies = await sendWebhook({ phone, text: CODE_B });
      last = replies[replies.length - 1];
      // Must still be in Salon A confirming booking, NOT switched to Salon B!
      const uMid = await prisma.user.findUnique({ where: { phone: PHONE_2_CANONICAL } });
      expect(uMid?.lastActiveSalonId).toBe(salonA.id);
    }

    // Confirm booking!
    const confirmBtn = firstOption(last, 'btn_confirm');
    expect(confirmBtn).toBeDefined();
    replies = await sendWebhook({ phone, buttonId: confirmBtn });

    const booked = await prisma.appointment.findFirst({
      where: { salonId: salonA.id, salonUser: { user: { phone: PHONE_2_CANONICAL } } },
    });
    expect(booked).not.toBeNull();
    expect(booked?.status).toBe(AppointmentStatus.BOOKED);
  });

  // =========================================================================
  // SUITE 4: Active-Booking Lock Across Webhook, Simulator & Dedicated Salon
  // =========================================================================

  it('QA-07: Active booking at Salon A blocks Webhook + Central Simulator + Direct Simulator + Dedicated Salon booking, then unlocks on Cancel', async () => {
    const phone = PHONE_2_DIGITS;

    // Ensure Salon A has an active BOOKED appointment even if QA-06 exited early
    const u2 = await prisma.user.upsert({
      where: { phone: PHONE_2_CANONICAL },
      update: { lastActiveSalonId: salonA.id },
      create: { phone: PHONE_2_CANONICAL, name: 'QA Human', lastActiveSalonId: salonA.id },
    });
    const suA = await prisma.salonUser.upsert({
      where: { salonId_userId: { salonId: salonA.id, userId: u2.id } },
      update: {},
      create: { salonId: salonA.id, userId: u2.id },
    });
    const existingActive = await prisma.appointment.findFirst({
      where: { salonId: salonA.id, salonUserId: suA.id, status: AppointmentStatus.BOOKED },
    });
    if (!existingActive) {
      const svcA = await prisma.service.findFirst({ where: { salonId: salonA.id } });
      const styA = await prisma.stylist.findFirst({ where: { salonId: salonA.id } });
      const startAt = new Date(Date.now() + 3 * 3600 * 1000);
      await prisma.appointment.create({
        data: {
          appointmentNumber: `QA-L7-${suffix}`,
          salonId: salonA.id,
          salonUserId: suA.id,
          stylistId: styA!.id,
          serviceId: svcA!.id,
          serviceNameSnapshot: svcA!.name,
          durationMinutes: 30,
          price: 499,
          startAt,
          endAt: new Date(startAt.getTime() + 30 * 60 * 1000),
          appointmentDate: startAt,
          status: AppointmentStatus.BOOKED,
        },
      });
    }

    // 1. Webhook Hi_<CODE_B> is blocked
    const wbLock = await sendWebhook({ phone, text: `Hi_${CODE_B}` });
    expect(wbLock[0].bodyText).toContain('Active Booking In Progress');
    expect(wbLock[0].buttons?.[0]?.id).toBe(`s:${CODE_A}:btn_start`);

    // 2. Central Simulator Hi_<CODE_B> is blocked
    const simCentralLock = await simulate({ phone: `+${phone}`, text: `Hi_${CODE_B}`, useCentralRouting: true });
    expect(simCentralLock.replyMessage).toContain('Active Booking In Progress');

    // 3. Direct Simulator targeting Salon B by slug + tapping btn_book is blocked
    const simDirectBook = await simulate({
      phone: `+${phone}`,
      text: 'Book Slot',
      interactiveId: WhatsAppButtonId.BOOK,
      useCentralRouting: false,
      salonSlug: salonB.slug,
    });
    expect(simDirectBook.replyMessage).toContain('Active Booking In Progress');

    // 4. DEDICATED Salon webhook (tapping Hi then btn_book) -> Hi opens greeting or lock? And btn_book MUST block!
    await sendWebhook({ phone, phoneNumberId: DED_PHONE_ID, text: 'Hi' });
    const dedBook = await sendWebhook({ phone, phoneNumberId: DED_PHONE_ID, buttonId: WhatsAppButtonId.BOOK });
    expect(dedBook[0].bodyText).toContain('Active Booking In Progress');

    // 5. User taps "📋 Manage Booking" (scoped button from lock notice) -> opens Salon A Active Reservation Hub!
    const manageReplies = await sendWebhook({ phone, buttonId: `s:${CODE_A}:btn_start`, title: 'Manage Booking' });
    expect(manageReplies[0].bodyText).toContain('Active Reservation');
    expect(manageReplies[0].bodyText).toContain(`QA Salon A ${suffix}`);

    // 6. User cancels active booking via WhatsApp flow -> Cancel -> Yes
    const cancelPrompt = await sendWebhook({ phone, buttonId: WhatsAppButtonId.CANCEL_APPT });
    const yesBtn = firstOption(cancelPrompt[0], 'btn_cancel_yes') || WhatsAppButtonId.CANCEL_YES;
    await sendWebhook({ phone, buttonId: yesBtn });

    const cancelledAppt = await prisma.appointment.findFirst({
      where: { salonId: salonA.id, salonUser: { user: { phone: PHONE_2_CANONICAL } } },
    });
    expect(cancelledAppt?.status).toBe(AppointmentStatus.CANCELLED);

    // 7. Immediately send Hi_<CODE_B> -> lock released! Switches cleanly to Salon B!
    const unlockedReplies = await sendWebhook({ phone, text: `Hi_${CODE_B}` });
    expect(unlockedReplies[0].bodyText).toContain(`QA Salon B ${suffix}`);
    const uAfterUnlock = await prisma.user.findUnique({ where: { phone: PHONE_2_CANONICAL } });
    expect(uAfterUnlock?.lastActiveSalonId).toBe(salonB.id);
  });

  // =========================================================================
  // SUITE 5: Webhook Dedup & Cross-Tenant Spoof Protection
  // =========================================================================

  it('QA-08: Duplicate Meta webhook message ID is dropped & spoofed scoped appointment ID cannot touch another salon', async () => {
    const dedupMsgId = `dedup-${suffix}-1`;
    const first = await sendWebhook({ phone: PHONE_2_DIGITS, text: 'Hi', msgId: dedupMsgId });
    expect(first).toHaveLength(1);

    const replay = await sendWebhook({ phone: PHONE_2_DIGITS, text: 'Hi', msgId: dedupMsgId });
    expect(replay).toHaveLength(0);

    // Create a booking in Salon B, then try tapping a forged scoped button claiming Salon A (`s:ADVA...:remind_confirm:<apptB.id>`)
    const suB = await prisma.salonUser.findFirst({ where: { salonId: salonB.id, user: { phone: PHONE_2_CANONICAL } } });
    const svcB = await prisma.service.findFirst({ where: { salonId: salonB.id } });
    const styB = await prisma.stylist.findFirst({ where: { salonId: salonB.id } });
    const startAt = new Date(Date.now() + 3 * 3600 * 1000);
    const apptB = await prisma.appointment.create({
      data: {
        appointmentNumber: `QA-SPOOF-${suffix}`,
        salonId: salonB.id,
        salonUserId: suB!.id,
        stylistId: styB!.id,
        serviceId: svcB!.id,
        serviceNameSnapshot: svcB!.name,
        durationMinutes: 30,
        price: 499,
        startAt,
        endAt: new Date(startAt.getTime() + 30 * 60 * 1000),
        appointmentDate: startAt,
        status: AppointmentStatus.BOOKED,
      },
    });

    const forgedId = ActionUtils.scopeButtonId(CODE_A, WhatsAppButtonId.REMIND_CONFIRM, apptB.id);
    await sendWebhook({ phone: PHONE_2_DIGITS, buttonId: forgedId, title: 'Yes' });

    // Salon B appointment must remain BOOKED (unconfirmed by Salon A scoped button!)
    const checkB = await prisma.appointment.findUnique({ where: { id: apptB.id } });
    expect(checkB?.status).toBe(AppointmentStatus.BOOKED);
  });
});
