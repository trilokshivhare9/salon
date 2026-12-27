import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { AdminRole, SalonStatus, WhatsAppMode } from '@prisma/client';
import { PublicOnboardingRateLimitGuard } from '../../../../src/modules/core/public-onboarding/public-onboarding-rate-limit.guard';
import { PublicOnboardingService } from '../../../../src/modules/core/public-onboarding/public-onboarding.service';

describe('PublicOnboardingService & RateLimitGuard', () => {
  function setupOnboarding(overrides: {
    existingEmail?: boolean;
    existingPhone?: boolean;
  } = {}) {
    const txMocks = {
      salon: {
        create: jest.fn(async ({ data }: any) => ({ id: 'salon-new-1', ...data })),
      },
      admin: {
        create: jest.fn(async ({ data }: any) => ({ id: 'admin-owner-1', ...data })),
      },
      salonWorkingHours: {
        createMany: jest.fn(async () => ({ count: 7 })),
      },
      salonBreak: {
        createMany: jest.fn(async () => ({ count: 1 })),
      },
      whatsAppAccount: {
        create: jest.fn(async ({ data }: any) => data),
      },
      masterCategory: {
        findMany: jest.fn(async () => [
          { id: 'mc-1', name: 'Hair & Styling', icon: 'scissors', sortOrder: 1 },
        ]),
      },
      serviceCategory: {
        createMany: jest.fn(async () => ({ count: 1 })),
      },
    };

    const prismaMock = {
      admin: {
        findUnique: jest.fn(async () => (overrides.existingEmail ? { id: 'adm-dup' } : null)),
        findFirst: jest.fn(async ({ where }: any) => {
          if (where?.role === AdminRole.SUPER_ADMIN) {
            return { id: 'super-admin-1' };
          }
          if (where?.phone) {
            return overrides.existingPhone ? { id: 'adm-phone-dup' } : null;
          }
          return null;
        }),
      },
      salon: {
        findUnique: jest.fn(async () => null),
        findMany: jest.fn(async () => []),
      },
      $transaction: jest.fn(async (cb: any) => cb(txMocks)),
    } as any;

    const dispatchedOtps = new Map<string, string>();
    const mailMock = {
      sendRegistrationEmailOtp: jest.fn(async (email: string, otp: string) => {
        dispatchedOtps.set(email.toLowerCase(), otp);
        return true;
      }),
      sendSalonWelcomeEmail: jest.fn(async () => ({
        sent: true,
        recipient: 'owner@salon.com',
      })),
    } as any;

    const service = new PublicOnboardingService(prismaMock, mailMock);

    async function verifyEmail(email: string, ownerName = 'Owner'): Promise<string> {
      await service.sendRegistrationEmailOtp({ email, ownerName });
      const otp = dispatchedOtps.get(email.toLowerCase())!;
      const res = await service.confirmRegistrationEmailOtp({ email, otp });
      return res.emailVerificationToken;
    }

    return { service, txMocks, prismaMock, mailMock, dispatchedOtps, verifyEmail };
  }

  it('requires Email OTP verification before provisioning Salon & sends Welcome Email', async () => {
    const { service, txMocks, mailMock, verifyEmail } = setupOnboarding();

    // Unverified registration rejected
    await expect(
      service.registerSalon({
        name: 'Royal Cuts Studio',
        city: 'Indore',
        address: 'Vijay Nagar',
        openTime: '09:00',
        closeTime: '21:00',
        closedDay: 'NONE',
        ownerName: 'Rohan Sharma',
        phone: '9876543210',
        email: 'rohan@royalcuts.in',
        emailVerificationToken: 'invalid-token',
        password: 'Password@123',
      }),
    ).rejects.toThrow(BadRequestException);

    // Verified OTP -> single-use token succeeds & sends Welcome Email
    const token = await verifyEmail('rohan@royalcuts.in', 'Rohan Sharma');
    const result = await service.registerSalon({
      name: 'Royal Cuts Studio',
      city: 'Indore',
      address: 'Vijay Nagar',
      openTime: '09:00',
      closeTime: '21:00',
      closedDay: 'NONE',
      ownerName: 'Rohan Sharma',
      phone: '9876543210',
      email: 'rohan@royalcuts.in',
      emailVerificationToken: token,
      password: 'Password@123',
    });

    expect(result.slug).toBe('royal-cuts-studio');
    expect(result.salonCode).toBe('ROYAL01');
    expect(result.phone).toBe('+919876543210');
    expect(result.status).toBe(SalonStatus.INACTIVE);
    expect(result.whatsappMode).toBe(WhatsAppMode.SHARED);
    expect(result.welcomeEmailSent).toBe(true);

    expect(mailMock.sendSalonWelcomeEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        toEmail: 'rohan@royalcuts.in',
        salonName: 'Royal Cuts Studio',
        salonCode: 'ROYAL01',
      }),
    );

    expect(txMocks.admin.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        salonId: 'salon-new-1',
        role: AdminRole.SALON_OWNER,
        email: 'rohan@royalcuts.in',
        phone: '+919876543210',
      }),
    });

    // Replay of same verification token is rejected
    await expect(
      service.registerSalon({
        name: 'Another Studio',
        city: 'Indore',
        ownerName: 'Rohan Sharma',
        phone: '9876543211',
        email: 'rohan@royalcuts.in',
        emailVerificationToken: token,
        password: 'Password@123',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects duplicate owner email on OTP request and duplicate phone on registration', async () => {
    const dupEmail = setupOnboarding({ existingEmail: true });
    await expect(
      dupEmail.service.sendRegistrationEmailOtp({
        email: 'dup@salon.com',
        ownerName: 'Test Owner',
      }),
    ).rejects.toThrow(ConflictException);

    const dupPhone = setupOnboarding({ existingPhone: true });
    const token = await dupPhone.verifyEmail('new@salon.com', 'Test Owner');
    await expect(
      dupPhone.service.registerSalon({
        name: 'Dup Phone Salon',
        city: 'Indore',
        ownerName: 'Test Owner',
        phone: '9876543210',
        email: 'new@salon.com',
        emailVerificationToken: token,
        password: 'Password@123',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('enforces wrong OTP lockout & blocks honeypot / invalid opening hours', async () => {
    const { service } = setupOnboarding();

    await service.sendRegistrationEmailOtp({ email: 'otp@test.com', ownerName: 'Tester' });
    await expect(
      service.confirmRegistrationEmailOtp({ email: 'otp@test.com', otp: '000000' }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.registerSalon({
        name: 'Bot Salon',
        city: 'Indore',
        ownerName: 'Bot',
        phone: '9876543210',
        email: 'bot@spam.com',
        emailVerificationToken: 'tok',
        password: 'Password@123',
        website: 'http://spam.example.com',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.registerSalon({
        name: 'Bad Hours Salon',
        city: 'Indore',
        openTime: '21:00',
        closeTime: '09:00',
        ownerName: 'Owner',
        phone: '9876543210',
        email: 'owner@badhours.com',
        emailVerificationToken: 'tok',
        password: 'Password@123',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('persists GPS coordinates, custom weekly day schedule & lunch break cleanly', async () => {
    const { service, txMocks, verifyEmail } = setupOnboarding();
    const token = await verifyEmail('aarav@vogue.in', 'Aarav');

    await service.registerSalon({
      name: 'Vogue Grooming Lounge',
      city: 'Jaipur',
      address: 'MI Road',
      latitude: 26.9124,
      longitude: 75.7873,
      locationType: 'GPS',
      openTime: '09:30',
      closeTime: '21:30',
      schedule: [
        { dayOfWeek: 'MONDAY' as any, isClosed: false, startTime: '09:30', endTime: '21:30' },
        { dayOfWeek: 'TUESDAY' as any, isClosed: true },
        { dayOfWeek: 'SUNDAY' as any, isClosed: false, startTime: '10:00', endTime: '18:00' },
      ],
      breaks: [{ title: 'Lunch Break', startTime: '13:30', endTime: '14:30' }],
      ownerName: 'Aarav',
      phone: '9800000000',
      email: 'aarav@vogue.in',
      emailVerificationToken: token,
      password: 'Password@123',
    });

    expect(txMocks.salon.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        latitude: 26.9124,
        longitude: 75.7873,
        locationType: 'GPS',
        googleMapsUrl: 'https://www.google.com/maps?q=26.9124,75.7873',
      }),
    });
    expect(txMocks.salonBreak.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          salonId: 'salon-new-1',
          title: 'Lunch Break',
          startTime: '13:30',
          endTime: '14:30',
        }),
      ],
    });
  });

  it('PublicOnboardingRateLimitGuard blocks excessive registration attempts with HTTP 429', async () => {
    const store = new Map<string, string>();
    const redisMock = {
      isReady: jest.fn(() => true),
      client: {
        incr: jest.fn(async (k: string) => {
          const next = Number(store.get(k) || '0') + 1;
          store.set(k, String(next));
          return next;
        }),
        expire: jest.fn(async () => 1),
      },
    } as any;

    const guard = new PublicOnboardingRateLimitGuard(redisMock);
    const ctx = {
      switchToHttp: () => ({
        getRequest: () => ({ ip: '198.51.100.7', headers: {} }),
      }),
    } as any;

    for (let i = 0; i < 10; i++) {
      await expect(guard.canActivate(ctx)).resolves.toBe(true);
    }

    await expect(guard.canActivate(ctx)).rejects.toThrow(HttpException);
    try {
      await guard.canActivate(ctx);
    } catch (err: any) {
      expect(err.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    }

    // Separate bucket for check-code keeps typing smooth without exhausting register limit
    const checkCtx = {
      switchToHttp: () => ({
        getRequest: () => ({ ip: '198.51.100.7', path: '/api/v1/public/salons/check-code', headers: {} }),
      }),
    } as any;
    await expect(guard.canActivate(checkCtx)).resolves.toBe(true);
  });

  it('checks Salon Code availability and suggests free alternatives when taken or reserved', async () => {
    const { service, prismaMock } = setupOnboarding();

    const invalid = await service.checkSalonCodeAvailability('ab');
    expect(invalid.available).toBe(false);
    expect(invalid.reason).toBe('INVALID_FORMAT');
    expect(prismaMock.salon.findUnique).not.toHaveBeenCalled();

    prismaMock.salon.findMany.mockResolvedValue([{ salonCode: 'BOOK01' }]);
    const reserved = await service.checkSalonCodeAvailability('BOOK');
    expect(reserved.available).toBe(false);
    expect(reserved.reason).toBe('RESERVED');
    expect(reserved.suggestions).not.toContain('BOOK01');
    expect(reserved.suggestions.length).toBeGreaterThan(0);

    prismaMock.salon.findUnique.mockResolvedValueOnce({ id: 'existing-salon-1' });
    prismaMock.salon.findMany.mockResolvedValueOnce([
      { salonCode: 'MP0901' },
      { salonCode: 'MP0902' },
    ]);
    const taken = await service.checkSalonCodeAvailability('mp0901');
    expect(taken.code).toBe('MP0901');
    expect(taken.available).toBe(false);
    expect(taken.reason).toBe('TAKEN');
    expect(taken.suggestions).not.toContain('MP0901');
    expect(taken.suggestions).not.toContain('MP0902');
    expect(taken.suggestions[0]).toBe('MP0903');

    prismaMock.salon.findUnique.mockResolvedValueOnce(null);
    const available = await service.checkSalonCodeAvailability('FRESH01');
    expect(available).toEqual({
      code: 'FRESH01',
      available: true,
      message: '#FRESH01 is available.',
      suggestions: [],
    });
  });
});
