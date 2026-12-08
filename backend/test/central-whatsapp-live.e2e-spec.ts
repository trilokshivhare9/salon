import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AppointmentStatus, DayOfWeek, SalonStatus, ServiceGender, StylistStatus, WhatsAppMode } from '@prisma/client';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/database/prisma.service';
import { TransformInterceptor } from '../src/common/interceptors/transform.interceptor';
import { JwtAuthGuard } from '../src/common/guards/jwt-auth.guard';
import { RolesGuard } from '../src/common/guards/roles.guard';
import { TenantContextGuard } from '../src/modules/core/auth/guards/tenant-context.guard';
import { WhatsAppSenderService } from '../src/modules/channels/whatsapp/services/whatsapp-sender.service';
import { ActionUtils } from '../src/modules/channels/whatsapp/actions/shared/action-utils';
import { WhatsAppButtonId } from '../src/modules/channels/whatsapp/services/whatsapp-sender.service';

jest.setTimeout(30000);

describe('Central Shared WhatsApp Live Integration (E2E against Local PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accessToken: string;

  const centralPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID || '1344691785393273';
  const suffix = Date.now().toString().slice(-4);
  const codeA = `GLAME${suffix}`;
  const codeB = `ROYLE${suffix}`;
  const dedCode = `CROWN${suffix}`;
  const custDigits = `91977700${suffix}`;
  const custCanonical = `+${custDigits}`;

  const createdSalonIds: string[] = [];
  const createdAdminEmails: string[] = [
    `e2ea-${suffix}@salontest.com`,
    `e2eb-${suffix}@salontest.com`,
    `e2ed1-${suffix}@salontest.com`,
    `e2ed2-${suffix}@salontest.com`,
  ];

  const sentMessages: Array<{ to: string; payload: any; phoneNumberId?: string; salonId?: string }> = [];

  const waitForAsyncWebhook = () => new Promise((r) => setTimeout(r, 350));

  beforeAll(async () => {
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

    if (loginRes.status !== 200 && loginRes.status !== 201) {
      throw new Error(`Super Admin login failed (${loginRes.status}): ${JSON.stringify(loginRes.body)}`);
    }
    accessToken = loginRes.body?.data?.accessToken || loginRes.body?.accessToken;
    expect(accessToken).toBeTruthy();
  });

  afterAll(async () => {
    try {
      await prisma.whatsAppLog.deleteMany({
        where: { OR: [{ salonId: { in: createdSalonIds } }, { phone: { contains: custDigits.slice(-6) } }] },
      });
      await prisma.appointment.deleteMany({ where: { salonId: { in: createdSalonIds } } });
      await prisma.conversation.deleteMany({ where: { salonId: { in: createdSalonIds } } });
      await prisma.salonUser.deleteMany({ where: { salonId: { in: createdSalonIds } } });
      await prisma.user.deleteMany({ where: { phone: { in: [custCanonical, custDigits] } } });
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

  it('1. Super Admin code suggestion, reserved keyword rejection, and multi-SHARED onboarding', async () => {
    const suggestRes = await request(app.getHttpServer())
      .get('/api/v1/salons/platform/suggest-code?name=Glamour%20Studio')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    const suggested = suggestRes.body?.data?.suggestedCode || suggestRes.body?.suggestedCode;
    expect(suggested).toMatch(/^[A-Z0-9]{3,20}$/);

    const reservedRes = await request(app.getHttpServer())
      .get('/api/v1/salons/platform/check-code?code=start')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    const reservedBody = reservedRes.body?.data || reservedRes.body;
    expect(reservedBody.available).toBe(false);

    // Create Salon A (SHARED default)
    const createA = await request(app.getHttpServer())
      .post('/api/v1/salons/platform/create')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: `Glam E2E ${suffix}`,
        salonCode: codeA.toLowerCase(),
        ownerName: 'Owner A',
        email: createdAdminEmails[0],
        password: 'Password123!',
        phone: `+91981101${suffix}`,
        city: 'Indore',
      })
      .expect(201);

    const salonA = createA.body?.data || createA.body;
    createdSalonIds.push(salonA.id);
    expect(salonA.salonCode).toBe(codeA);
    expect(salonA.whatsappMode).toBe(WhatsAppMode.SHARED);

    // Create Salon B (SHARED default — proves multiple SHARED phoneNumberId = NULL rows allowed)
    const createB = await request(app.getHttpServer())
      .post('/api/v1/salons/platform/create')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: `Royal E2E ${suffix}`,
        salonCode: codeB,
        ownerName: 'Owner B',
        email: createdAdminEmails[1],
        password: 'Password123!',
        phone: `+91982201${suffix}`,
        city: 'Bhopal',
      })
      .expect(201);

    const salonB = createB.body?.data || createB.body;
    createdSalonIds.push(salonB.id);
    expect(salonB.salonCode).toBe(codeB);
    expect(salonB.whatsappMode).toBe(WhatsAppMode.SHARED);

    const waRows = await prisma.whatsAppAccount.findMany({
      where: { salonId: { in: [salonA.id, salonB.id] } },
    });
    expect(waRows).toHaveLength(2);
    expect(waRows.every((r) => r.mode === WhatsAppMode.SHARED && r.phoneNumberId === null)).toBe(true);

    // Make both salons operationally active with 1 service & 1 stylist each
    for (const sid of [salonA.id, salonB.id]) {
      await prisma.salon.update({ where: { id: sid }, data: { status: SalonStatus.ACTIVE } });
      const cat = await prisma.serviceCategory.create({
        data: { salonId: sid, name: 'Hair Care', sortOrder: 1 },
      });
      const svc = await prisma.service.create({
        data: {
          salonId: sid,
          categoryId: cat.id,
          name: 'Haircut',
          durationMinutes: 30,
          price: 500,
          targetGender: ServiceGender.UNISEX,
        },
      });
      await prisma.stylist.create({
        data: {
          salonId: sid,
          name: 'Alex',
          status: StylistStatus.ACTIVE,
          services: { create: { serviceId: svc.id } },
        },
      });
    }
  });

  it('2. Postgres partial unique index rejects duplicate DEDICATED phoneNumberId only', async () => {
    const admin = await prisma.admin.findUnique({ where: { email: 'admin@salonsaas.com' } });
    const dedSalon1 = await prisma.salon.create({
      data: {
        createdByAdminId: admin!.id,
        name: `Ded Salon 1 ${suffix}`,
        slug: `ded-salon-1-${suffix}`,
        salonCode: dedCode,
        phone: `+91983301${suffix}`,
        email: createdAdminEmails[2],
      },
    });
    const dedSalon2 = await prisma.salon.create({
      data: {
        createdByAdminId: admin!.id,
        name: `Ded Salon 2 ${suffix}`,
        slug: `ded-salon-2-${suffix}`,
        salonCode: `D2${dedCode}`,
        phone: `+91984401${suffix}`,
        email: createdAdminEmails[3],
      },
    });
    createdSalonIds.push(dedSalon1.id, dedSalon2.id);

    const sharedDedPhoneId = `DED-${suffix}-999999`;
    await prisma.whatsAppAccount.create({
      data: {
        salonId: dedSalon1.id,
        mode: WhatsAppMode.DEDICATED,
        phoneNumberId: sharedDedPhoneId,
        isActive: true,
      },
    });

    await expect(
      prisma.whatsAppAccount.create({
        data: {
          salonId: dedSalon2.id,
          mode: WhatsAppMode.DEDICATED,
          phoneNumberId: sharedDedPhoneId,
          isActive: true,
        },
      }),
    ).rejects.toThrow();
  });

  it('3. Live Central Webhook routing: new user Hi -> Hi_<CODE> -> sticky Hi -> standalone switch -> scoped reminder button', async () => {
    const [salonAId, salonBId] = createdSalonIds;
    const sendWebhook = async (textOrBtn: { text?: string; buttonId?: string; title?: string; msgId: string }) => {
      await request(app.getHttpServer())
        .post('/api/v1/whatsapp/webhook')
        .send({
          entry: [
            {
              changes: [
                {
                  value: {
                    metadata: { phone_number_id: centralPhoneId },
                    contacts: [{ profile: { name: 'Live Tester' } }],
                    messages: [
                      textOrBtn.buttonId
                        ? {
                            id: textOrBtn.msgId,
                            from: custDigits,
                            type: 'interactive',
                            interactive: {
                              type: 'button_reply',
                              button_reply: { id: textOrBtn.buttonId, title: textOrBtn.title || textOrBtn.buttonId },
                            },
                          }
                        : {
                            id: textOrBtn.msgId,
                            from: custDigits,
                            type: 'text',
                            text: { body: textOrBtn.text || 'Hi' },
                          },
                    ],
                  },
                },
              ],
            },
          ],
        })
        .expect(200);
      await waitForAsyncWebhook();
    };

    // 3A. Brand-new user typing "Hi" -> asks strictly for Salon Code
    sentMessages.length = 0;
    await sendWebhook({ text: 'Hi', msgId: `m1-${suffix}` });
    expect(sentMessages[sentMessages.length - 1].payload.textBody).toContain('Salon Code');

    // 3B. Deep link Hi_<CODE_A> -> binds lastActiveSalonId = salonAId & sends Salon A greeting
    sentMessages.length = 0;
    await sendWebhook({ text: `Hi_${codeA}`, msgId: `m2-${suffix}` });
    expect(sentMessages[sentMessages.length - 1].payload.bodyText).toContain(`Glam E2E ${suffix}`);

    let user = await prisma.user.findUnique({ where: { phone: custCanonical } });
    expect(user?.lastActiveSalonId).toBe(salonAId);

    // 3C. Subsequent plain "Hi" -> sticky routing to Salon A
    sentMessages.length = 0;
    await sendWebhook({ text: 'Hi', msgId: `m3-${suffix}` });
    expect(sentMessages[sentMessages.length - 1].payload.bodyText).toContain(`Glam E2E ${suffix}`);

    // 3D. Standalone lowercase codeB -> switches lastActiveSalonId = salonBId
    sentMessages.length = 0;
    await sendWebhook({ text: codeB.toLowerCase(), msgId: `m4-${suffix}` });
    expect(sentMessages[sentMessages.length - 1].payload.bodyText).toContain(`Royal E2E ${suffix}`);

    user = await prisma.user.findUnique({ where: { phone: custCanonical } });
    expect(user?.lastActiveSalonId).toBe(salonBId);

    // 3E. Scoped reminder tap for Salon A while lastActiveSalonId is Salon B
    const salonUserA = await prisma.salonUser.upsert({
      where: { salonId_userId: { salonId: salonAId, userId: user!.id } },
      update: {},
      create: { salonId: salonAId, userId: user!.id },
    });
    const svcA = await prisma.service.findFirst({ where: { salonId: salonAId } });
    const styA = await prisma.stylist.findFirst({ where: { salonId: salonAId } });
    const startAt = new Date(Date.now() + 90 * 60 * 1000);
    const endAt = new Date(startAt.getTime() + 30 * 60 * 1000);
    const apptA = await prisma.appointment.create({
      data: {
        appointmentNumber: `E2E-A-${suffix}`,
        salonId: salonAId,
        salonUserId: salonUserA.id,
        stylistId: styA!.id,
        serviceId: svcA!.id,
        serviceNameSnapshot: svcA!.name,
        durationMinutes: 30,
        price: 500,
        startAt,
        endAt,
        appointmentDate: startAt,
        status: AppointmentStatus.BOOKED,
      },
    });

    const scopedConfirm = ActionUtils.scopeButtonId(codeA, WhatsAppButtonId.REMIND_CONFIRM, apptA.id);
    await sendWebhook({ buttonId: scopedConfirm, title: 'Yes', msgId: `m5-${suffix}` });

    const updatedApptA = await prisma.appointment.findUnique({ where: { id: apptA.id } });
    expect(updatedApptA?.status).toBe(AppointmentStatus.CONFIRMED);

    // Active sticky salon MUST still be Salon B
    const userAfter = await prisma.user.findUnique({ where: { phone: custCanonical } });
    expect(userAfter?.lastActiveSalonId).toBe(salonBId);

    // 3F. Active-booking lock: while apptA is CONFIRMED at Salon A, trying Hi_<codeB> is blocked
    sentMessages.length = 0;
    await sendWebhook({ text: `Hi_${codeB}`, msgId: `m6-${suffix}` });
    const lockMsg = sentMessages[sentMessages.length - 1].payload;
    expect(lockMsg.bodyText).toContain('Active Booking In Progress');
    expect(lockMsg.buttons?.[0]?.id).toBe(`s:${codeA}:btn_start`);

    // Complete apptA -> lock releases immediately and Hi_<codeB> switches cleanly
    await prisma.appointment.update({
      where: { id: apptA.id },
      data: { status: AppointmentStatus.COMPLETED },
    });
    sentMessages.length = 0;
    await sendWebhook({ text: `Hi_${codeB}`, msgId: `m7-${suffix}` });
    expect(sentMessages[sentMessages.length - 1].payload.bodyText).toContain(`Royal E2E ${suffix}`);
    const userUnlocked = await prisma.user.findUnique({ where: { phone: custCanonical } });
    expect(userUnlocked?.lastActiveSalonId).toBe(salonBId);
  });
});
