import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { ServiceStatus, StylistStatus } from '@prisma/client';
import { PrismaService } from '../../../../src/database/prisma.service';
import { WhatsAppService } from '../../../../src/modules/channels/whatsapp/whatsapp.service';
import { AppointmentsService } from '../../../../src/modules/salon-admin/appointments/appointments.service';
import { PersonalProfileService } from '../../../../src/modules/salon-admin/personal-profile/personal-profile.service';
import { SalonsService } from '../../../../src/modules/salon-admin/salons/salons.service';

describe('Store & Settings Hardening (SalonsService + PersonalProfileService)', () => {
  let salonsService: SalonsService;
  let personalProfileService: PersonalProfileService;
  let prismaMock: any;

  beforeEach(async () => {
    prismaMock = {
      salon: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'salon-1',
          name: 'Trilok Salon',
          slug: 'trilok',
          salonCode: 'TRILO01',
          phone: '+917747032315',
          email: 'owner@salon.in',
          address: 'Indore',
          city: 'Indore',
          state: 'MP',
          country: 'IN',
          latitude: 22.68,
          longitude: 75.86,
          googleMapsUrl: 'https://maps.google.com/?q=22.68,75.86',
          locationType: 'GPS',
          status: 'ACTIVE',
          createdAt: new Date(),
          updatedAt: new Date(),
          whatsappAccount: null,
          _count: { stylists: 1, services: 1, salonUsers: 2, appointments: 2 },
        }),
        update: jest.fn().mockImplementation(async ({ data }) => ({
          id: 'salon-1',
          name: data?.name || 'Trilok Salon',
          slug: 'trilok',
          salonCode: 'TRILO01',
          ...data,
          whatsappAccount: null,
        })),
      },
      admin: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'admin-1',
          name: 'Trilok Shivhare',
          email: 'trilok@gmail.com',
          phone: '+917747032315',
          role: 'SALON_OWNER',
          status: 'ACTIVE',
          createdAt: new Date(),
        }),
        update: jest.fn().mockImplementation(async ({ data }) => ({
          id: 'admin-1',
          name: data?.name || 'Trilok Shivhare',
          email: 'trilok@gmail.com',
          phone: '+917747032315',
          role: 'SALON_OWNER',
          status: 'ACTIVE',
          createdAt: new Date(),
        })),
      },
      $transaction: jest.fn(async (cb) => cb(prismaMock)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SalonsService,
        PersonalProfileService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: ConfigService, useValue: { get: jest.fn() } },
        {
          provide: WhatsAppService,
          useValue: {
            buildSalonWhatsAppBookingUrl: jest.fn().mockResolvedValue({
              mode: 'SHARED',
              displayPhoneNumber: '+15551901276',
              whatsappBookingUrl: 'https://wa.me/15551901276?text=Hi_TRILO01',
            }),
          },
        },
        { provide: AppointmentsService, useValue: { emitSalonEvent: jest.fn() } },
      ],
    }).compile();

    salonsService = module.get<SalonsService>(SalonsService);
    personalProfileService = module.get<PersonalProfileService>(PersonalProfileService);
  });

  it('counts only ACTIVE stylists and services in getSalonProfile', async () => {
    await salonsService.getSalonProfile('salon-1');

    expect(prismaMock.salon.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          _count: {
            select: {
              stylists: { where: { status: StylistStatus.ACTIVE } },
              services: { where: { status: ServiceStatus.ACTIVE } },
              salonUsers: true,
              appointments: true,
            },
          },
        }),
      }),
    );
  });

  it('strips protected fields (email, phone, timezone) and normalizes cleared googleMapsUrl in updateSalonProfile', async () => {
    await salonsService.updateSalonProfile('salon-1', {
      name: '  Royal Salon  ',
      description: '  Best cuts  ',
      email: 'hacked@evil.com',
      phone: '+910000000000',
      timezone: 'UTC',
      googleMapsUrl: '   ',
    });

    const updateArg = prismaMock.salon.update.mock.calls[0][0];
    expect(updateArg.data).toEqual({
      name: 'Royal Salon',
      description: 'Best cuts',
      googleMapsUrl: null,
    });
    expect(updateArg.data.email).toBeUndefined();
    expect(updateArg.data.phone).toBeUndefined();
    expect(updateArg.data.timezone).toBeUndefined();
  });

  it('allows clearing googleMapsUrl to null and rejects non-HTTP map links in updatePersonalProfile', async () => {
    await personalProfileService.updatePersonalProfile('salon-1', 'admin-1', {
      salon: { googleMapsUrl: '' },
    });

    expect(prismaMock.salon.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ googleMapsUrl: null }),
      }),
    );

    await expect(
      personalProfileService.updatePersonalProfile('salon-1', 'admin-1', {
        salon: { googleMapsUrl: 'javascript:alert(1)' },
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('persists autoCancelOn15mNoReply and resyncs pending CUTOFF_10M alarms when toggled OFF', async () => {
    const syncAlarmMock = jest.fn().mockResolvedValue({ nextActionType: 'AUTO_COMPLETE', nextActionAt: new Date() });
    (salonsService as any).appointmentsService = {
      getModifierService: () => ({ syncAlarm: syncAlarmMock }),
    };
    prismaMock.appointment = {
      findMany: jest.fn().mockResolvedValue([{ id: 'appt-cutoff-1' }, { id: 'appt-cutoff-2' }]),
    };

    await salonsService.updateSalonProfile('salon-1', {
      allowSpecificStylist: true,
      autoCancelOn15mNoReply: false,
    });

    expect(prismaMock.salon.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          allowSpecificStylist: true,
          autoCancelOn15mNoReply: false,
        }),
      }),
    );
    expect(syncAlarmMock).toHaveBeenCalledWith('appt-cutoff-1');
    expect(syncAlarmMock).toHaveBeenCalledWith('appt-cutoff-2');
  });
});
