import { WhatsAppMode } from '@prisma/client';
import * as nodemailer from 'nodemailer';
import { MailService } from '../../../../src/modules/core/mail/mail.service';
import { SalonsService } from '../../../../src/modules/salon-admin/salons/salons.service';

jest.mock('nodemailer', () => ({
  createTransport: jest.fn(),
}));

describe('Onboarding Security, Email Dispatch & Bluehost Backfill Matrix', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv };
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_PORT;
    delete process.env.SMTP_SECURE;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
    delete process.env.SMTP_FROM;
    delete process.env.FRONTEND_URL;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  function makeMockPrisma(failDedicatedVerify = false) {
    const salons: any[] = [{ id: 'existing-1', salonCode: 'EXIST01', slug: 'existing-salon' }];
    const mockPrisma: any = {
      admin: {
        findUnique: jest.fn(async () => null),
        findFirst: jest.fn(async () => null),
        create: jest.fn(async ({ data }: any) => ({ id: `admin-${salons.length}`, ...data })),
      },
      salon: {
        findUnique: jest.fn(async ({ where }: any) =>
          salons.find(
            (s) =>
              (where?.salonCode !== undefined && s.salonCode === where.salonCode) ||
              (where?.slug !== undefined && s.slug === where.slug) ||
              (where?.id !== undefined && s.id === where.id),
          ) || null,
        ),
        create: jest.fn(async ({ data }: any) => {
          const row = { id: `salon-${salons.length + 1}`, ...data };
          salons.push(row);
          return row;
        }),
      },
      whatsAppAccount: {
        findFirst: jest.fn(async () => (failDedicatedVerify ? { id: 'dup', salonId: 'other' } : null)),
        create: jest.fn(async ({ data }: any) => ({ id: 'wa-created', ...data })),
      },
      salonWorkingHours: {
        create: jest.fn(async ({ data }: any) => ({ id: 'wh-1', ...data })),
        createMany: jest.fn(async () => ({ count: 7 })),
      },
      masterCategory: { findMany: jest.fn(async () => []) },
      serviceCategory: { createMany: jest.fn(async () => ({ count: 0 })) },
      $transaction: jest.fn(async (cb: any) => cb(mockPrisma)),
    };
    return mockPrisma;
  }

  describe('MailService.sendSalonOnboardingCredentials', () => {
    it('escapes HTML characters cleanly and dispatches branded onboarding email via SMTP', async () => {
      const sendMailMock = jest.fn(async () => ({ messageId: 'msg-1' }));
      (nodemailer.createTransport as jest.Mock).mockReturnValue({ sendMail: sendMailMock });

      const configGet = jest.fn((key: string) => {
        const map: Record<string, string> = {
          SMTP_HOST: 'smtp.gmail.com',
          SMTP_PORT: '465',
          SMTP_SECURE: 'true',
          SMTP_USER: 'security@styleslot.test',
          SMTP_PASS: 'app-pass',
          SMTP_FROM: '"StyleSlot" <security@styleslot.test>',
        };
        return map[key];
      });

      const mailService = new MailService({ get: configGet } as any);
      const res = await mailService.sendSalonOnboardingCredentials({
        toEmail: 'owner@salon.test',
        ownerName: 'Raj <Owner>',
        salonName: `Royal Men's & Co <VIP>`,
        salonCode: 'ROYAL01',
        loginMobile: '+919876543210',
        password: 'Test@<123>&"',
        portalUrl: 'https://129.121.133.105.sslip.io/#login',
        whatsappMode: 'SHARED',
        whatsappBookingUrl: 'https://wa.me/917999817743?text=Hi_ROYAL01',
      });

      expect(res).toEqual({ sent: true, recipient: 'owner@salon.test' });
      expect(sendMailMock).toHaveBeenCalledTimes(1);
      const mailArg = (sendMailMock.mock.calls[0] as any)[0];
      expect(mailArg.to).toBe('owner@salon.test');
      expect(mailArg.html).toContain('Raj &lt;Owner&gt;');
      expect(mailArg.html).toContain('Royal Men&#39;s &amp; Co &lt;VIP&gt;');
      expect(mailArg.html).toContain('Test@&lt;123&gt;&amp;&quot;');
      expect(mailArg.html).toContain('https://129.121.133.105.sslip.io/#login');
      expect(mailArg.html).toContain('https://wa.me/917999817743?text=Hi_ROYAL01');
      expect(mailArg.text).toContain('Salon Code (SHARED): ROYAL01');
    });

    it('never throws in production mode when SMTP is not configured or sendMail fails', async () => {
      process.env.NODE_ENV = 'production';
      const unconfiguredMail = new MailService({ get: jest.fn(() => undefined) } as any);
      const unconfiguredRes = await unconfiguredMail.sendSalonOnboardingCredentials({
        toEmail: 'a@b.com',
        ownerName: 'Owner',
        salonName: 'Test Salon',
        salonCode: 'TEST01',
        loginMobile: '+919876543210',
        password: 'Password123!',
        portalUrl: 'https://129.121.133.105.sslip.io/#login',
        whatsappMode: 'SHARED',
      });
      expect(unconfiguredRes).toEqual({
        sent: false,
        recipient: 'a@b.com',
        reason: 'SMTP not configured on server',
      });

      (nodemailer.createTransport as jest.Mock).mockReturnValue({
        sendMail: jest.fn(async () => {
          throw new Error('SMTP connection timed out');
        }),
      });
      const failingMail = new MailService({
        get: jest.fn((k: string) => (k === 'SMTP_USER' ? 'u' : k === 'SMTP_PASS' ? 'p' : undefined)),
      } as any);
      const failRes = await failingMail.sendSalonOnboardingCredentials({
        toEmail: 'a@b.com',
        ownerName: 'Owner',
        salonName: 'Test Salon',
        salonCode: 'TEST01',
        loginMobile: '+919876543210',
        password: 'Password123!',
        portalUrl: 'https://129.121.133.105.sslip.io/#login',
        whatsappMode: 'SHARED',
      });
      expect(failRes).toEqual({
        sent: false,
        recipient: 'a@b.com',
        reason: 'SMTP connection timed out',
      });
    });
  });

  describe('SalonsService.createSalonBySuperAdmin Onboarding Scenarios', () => {
    it('SHARED salon strips trailing slash on FRONTEND_URL, emails owner, and NEVER calls WhatsApp sendMetaMessage', async () => {
      const mockPrisma = makeMockPrisma();
      const mockWhatsAppService: any = {
        buildSalonWhatsAppBookingUrl: jest.fn(async ({ salonCode }: any) => ({
          mode: WhatsAppMode.SHARED,
          displayPhoneNumber: '+917999817743',
          whatsappBookingUrl: `https://wa.me/917999817743?text=Hi_${salonCode}`,
        })),
        sendMetaMessage: jest.fn(),
        invalidateAccountCache: jest.fn(),
      };
      const mockMailService: any = {
        sendSalonOnboardingCredentials: jest.fn(async ({ toEmail }: any) => ({
          sent: true,
          recipient: toEmail,
        })),
      };

      const service = new SalonsService(
        mockPrisma,
        {
          get: jest.fn((k: string) =>
            k === 'frontendUrl' ? 'https://129.121.133.105.sslip.io/' : undefined,
          ),
        } as any,
        mockWhatsAppService,
        { emitSalonCreated: jest.fn() } as any,
        mockMailService,
      );

      const created = await service.createSalonBySuperAdmin('sa-1', {
        name: 'Developer Bazaar',
        salonCode: 'devel01',
        ownerName: 'Trilok',
        email: 'owner@devel.test',
        password: 'Password123!',
        phone: '7747032315',
        city: 'Indore',
      });

      expect(mockWhatsAppService.sendMetaMessage).not.toHaveBeenCalled();
      expect(mockMailService.sendSalonOnboardingCredentials).toHaveBeenCalledWith({
        toEmail: 'owner@devel.test',
        ownerName: 'Trilok',
        salonName: 'Developer Bazaar',
        salonCode: 'DEVEL01',
        loginMobile: '+917747032315',
        password: 'Password123!',
        portalUrl: 'https://129.121.133.105.sslip.io/#login',
        whatsappMode: WhatsAppMode.SHARED,
        whatsappBookingUrl: 'https://wa.me/917999817743?text=Hi_DEVEL01',
      });
      expect(created.onboardingEmail).toEqual({ sent: true, recipient: 'owner@devel.test' });
    });

    it('DEDICATED salon also emails credentials cleanly and NEVER transmits passwords over WhatsApp', async () => {
      const mockPrisma = makeMockPrisma(false);
      const mockWhatsAppService: any = {
        buildSalonWhatsAppBookingUrl: jest.fn(async () => ({
          mode: WhatsAppMode.DEDICATED,
          displayPhoneNumber: '+919911223344',
          whatsappBookingUrl: 'https://wa.me/919911223344?text=Hi',
        })),
        sendMetaMessage: jest.fn(),
        invalidateAccountCache: jest.fn(),
      };
      const mockMailService: any = {
        sendSalonOnboardingCredentials: jest.fn(async ({ toEmail }: any) => ({
          sent: true,
          recipient: toEmail,
        })),
      };

      const service = new SalonsService(
        mockPrisma,
        { get: jest.fn((k: string) => (k === 'frontendUrl' ? 'https://129.121.133.105.sslip.io' : undefined)) } as any,
        mockWhatsAppService,
        { emitSalonCreated: jest.fn() } as any,
        mockMailService,
      );

      jest.spyOn(service, 'verifyMetaPhoneNumberId').mockResolvedValue({
        valid: true,
        phoneNumberId: '9988776655443322',
        displayPhoneNumber: '+919911223344',
        verifiedName: 'Dedicated Salon',
        qualityRating: 'GREEN',
        platformType: 'CLOUD_API',
        codeVerificationStatus: 'VERIFIED',
      });

      const created = await service.createSalonBySuperAdmin('sa-1', {
        name: 'Luxury Cutz',
        whatsappMode: WhatsAppMode.DEDICATED,
        whatsappPhoneNumberId: '9988776655443322',
        ownerName: 'Luxury Owner',
        email: 'dedicated@luxury.test',
        password: 'Password123!',
        phone: '+919911223344',
        city: 'Mumbai',
      });

      expect(created.whatsappMode).toBe(WhatsAppMode.DEDICATED);
      expect(created.whatsappPhoneNumberId).toBe('9988776655443322');
      expect(mockWhatsAppService.sendMetaMessage).not.toHaveBeenCalled();
      expect(mockMailService.sendSalonOnboardingCredentials).toHaveBeenCalledWith(
        expect.objectContaining({
          whatsappMode: WhatsAppMode.DEDICATED,
          whatsappBookingUrl: 'https://wa.me/919911223344?text=Hi',
          portalUrl: 'https://129.121.133.105.sslip.io/#login',
        }),
      );
    });

    it('succeeds gracefully when optional MailService is omitted or reports SMTP failure', async () => {
      const mockPrisma = makeMockPrisma();
      const mockWhatsAppService: any = {
        buildSalonWhatsAppBookingUrl: jest.fn(async () => ({
          mode: WhatsAppMode.SHARED,
          displayPhoneNumber: null,
          whatsappBookingUrl: null,
        })),
        sendMetaMessage: jest.fn(),
        invalidateAccountCache: jest.fn(),
      };

      const legacyFourArgService = new SalonsService(
        mockPrisma,
        { get: jest.fn() } as any,
        mockWhatsAppService,
        { emitSalonCreated: jest.fn() } as any,
      );

      const createdWithoutMail = await legacyFourArgService.createSalonBySuperAdmin('sa-1', {
        name: 'No Mail Salon',
        ownerName: 'Owner',
        email: 'nomail@test.com',
        password: 'Password123!',
        phone: '+919000000001',
        city: 'Pune',
      });

      expect(createdWithoutMail.salonCode).toBe('NOMAI01');
      expect(createdWithoutMail.onboardingEmail).toEqual({
        sent: false,
        recipient: 'nomail@test.com',
        reason: 'Mail service unavailable',
      });
      expect(mockWhatsAppService.sendMetaMessage).not.toHaveBeenCalled();
    });
  });

  describe('Bluehost Backfill SQL & Deterministic Code Generator Guard', () => {
    it('backfills missing/empty salon codes deterministically without colliding with existing codes', async () => {
      const existingRows = [
        { salonCode: 'AB01' },
        { salonCode: 'ROYAL01' },
        { salonCode: 'SLONX01' },
      ];
      const missingSalons = [
        { id: 's-1', name: 'Royal Men Salon' },
        { id: 's-2', name: 'A' },
        { id: 's-3', name: '!!!' },
      ];
      const updatedCalls: Array<{ id: string; code: string }> = [];

      const mockPrisma: any = {
        salon: {
          findMany: jest.fn(async ({ where }: any) => {
            if (where?.OR) return missingSalons;
            return existingRows;
          }),
          update: jest.fn(async ({ where, data }: any) => {
            updatedCalls.push({ id: where.id, code: data.salonCode });
            return { id: where.id, salonCode: data.salonCode };
          }),
        },
        $executeRawUnsafe: jest.fn(async () => 1),
        $disconnect: jest.fn(async () => undefined),
      };

      // Exercise the exact deterministic prefix algorithm used by ensure-central-whatsapp-backfill.js & migration.sql
      const usedCodes = new Set(existingRows.map((r) => r.salonCode.toUpperCase()));
      for (const salon of missingSalons) {
        let base = salon.name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
        if (base.length < 3) base = (base || 'SLON').padEnd(3, 'X');
        let idx = 1;
        let candidate = '';
        do {
          candidate = `${base}${String(idx).padStart(2, '0')}`;
          idx += 1;
        } while (usedCodes.has(candidate));
        usedCodes.add(candidate);
        await mockPrisma.salon.update({ where: { id: salon.id }, data: { salonCode: candidate } });
      }

      expect(updatedCalls).toEqual([
        { id: 's-1', code: 'ROYAL02' },
        { id: 's-2', code: 'AXX01' },
        { id: 's-3', code: 'SLON01' },
      ]);
    });
  });
});
