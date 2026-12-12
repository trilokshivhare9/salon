import { Test, TestingModule } from '@nestjs/testing';
import { SalonStatus, ServiceStatus, StylistStatus } from '@prisma/client';
import { ServicesService } from '../../../../src/modules/salon-admin/services/services.service';
import { StaffService } from '../../../../src/modules/salon-admin/staff/staff.service';
import { PrismaService } from '../../../../src/database/prisma.service';
import { AppointmentsService } from '../../../../src/modules/salon-admin/appointments/appointments.service';
import { StylistStatusEngine } from '../../../../src/modules/salon-admin/staff/engines/stylist-status.engine';
import { WhatsAppService } from '../../../../src/modules/channels/whatsapp/whatsapp.service';

describe('Salon Activation & SSE Sync (Services + Staff)', () => {
  let servicesService: ServicesService;
  let staffService: StaffService;
  let mockPrisma: any;
  let appointmentsServiceMock: { emitSalonEvent: jest.Mock };
  let whatsAppServiceMock: { invalidateSalonCatalog: jest.Mock };

  const salonId = 'salon-sync-1';

  beforeEach(async () => {
    appointmentsServiceMock = { emitSalonEvent: jest.fn() };
    whatsAppServiceMock = { invalidateSalonCatalog: jest.fn() };

    mockPrisma = {
      salon: {
        findUnique: jest.fn().mockResolvedValue({ status: SalonStatus.INACTIVE }),
        update: jest.fn().mockResolvedValue({ id: salonId, status: SalonStatus.ACTIVE }),
      },
      stylist: {
        count: jest.fn().mockResolvedValue(1),
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue({
          id: 'staff-1',
          salonId,
          name: 'Alex',
          status: StylistStatus.ACTIVE,
          services: [],
          workingHours: [],
          breaks: [],
        }),
        update: jest.fn().mockResolvedValue({
          id: 'staff-1',
          salonId,
          name: 'Alex',
          status: StylistStatus.INACTIVE,
          services: [],
          workingHours: [],
        }),
        delete: jest.fn().mockResolvedValue({
          id: 'staff-1',
          salonId,
          name: 'Alex',
        }),
      },
      service: {
        count: jest.fn().mockResolvedValue(1),
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue({
          id: 'svc-1',
          salonId,
          name: 'Haircut',
          status: ServiceStatus.ACTIVE,
          stylists: [],
        }),
        findUnique: jest.fn().mockResolvedValue({
          id: 'svc-1',
          salonId,
          name: 'Haircut',
          status: ServiceStatus.ACTIVE,
          price: 500,
          durationMinutes: 30,
          stylists: [],
        }),
        create: jest.fn().mockResolvedValue({
          id: 'svc-1',
          salonId,
          name: 'Haircut',
          status: ServiceStatus.ACTIVE,
          price: 500,
          durationMinutes: 30,
        }),
        update: jest.fn().mockResolvedValue({
          id: 'svc-1',
          salonId,
          name: 'Haircut',
          status: ServiceStatus.INACTIVE,
          stylists: [],
        }),
        delete: jest.fn().mockResolvedValue({
          id: 'svc-1',
          salonId,
          name: 'Haircut',
        }),
      },
      serviceCategory: {
        findFirst: jest.fn().mockResolvedValue({ id: 'cat-1', name: 'General' }),
        findMany: jest.fn().mockResolvedValue([{ id: 'cat-1', name: 'Grooming' }]),
        create: jest.fn().mockResolvedValue({ id: 'cat-1', name: 'General' }),
      },
      stylistService: {
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      appointment: {
        count: jest.fn().mockResolvedValue(0),
        findFirst: jest.fn().mockResolvedValue(null),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      appointmentService: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      conversation: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      $executeRawUnsafe: jest.fn().mockResolvedValue(1),
      $transaction: jest.fn(async (cb: any) => {
        if (typeof cb === 'function') return cb(mockPrisma);
        return Promise.all(cb);
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ServicesService,
        StaffService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AppointmentsService, useValue: appointmentsServiceMock },
        { provide: WhatsAppService, useValue: whatsAppServiceMock },
        {
          provide: StylistStatusEngine,
          useValue: {
            resolveSalonStaffStatuses: jest.fn().mockResolvedValue(new Map()),
            attachOperationalStatus: jest.fn((st) => st),
          },
        },
      ],
    }).compile();

    servicesService = module.get<ServicesService>(ServicesService);
    staffService = module.get<StaffService>(StaffService);
  });

  it('activates salon synchronously on createService and emits SERVICE_UPDATED with salonStatus', async () => {
    mockPrisma.service.findFirst.mockResolvedValueOnce(null);
    mockPrisma.stylist.count.mockResolvedValueOnce(1);
    mockPrisma.service.count.mockResolvedValueOnce(1);

    const created = await servicesService.createService(salonId, {
      name: 'Haircut',
      category: 'General',
      price: 500,
      durationMinutes: 30,
    });

    expect(created.salonStatus).toBe(SalonStatus.ACTIVE);
    expect(mockPrisma.salon.update).toHaveBeenCalledWith({
      where: { id: salonId },
      data: { status: SalonStatus.ACTIVE },
    });
    expect(whatsAppServiceMock.invalidateSalonCatalog).toHaveBeenCalledWith(salonId);
    expect(appointmentsServiceMock.emitSalonEvent).toHaveBeenCalledWith(
      salonId,
      'SERVICE_UPDATED',
      expect.objectContaining({
        serviceId: 'svc-1',
        action: 'CREATE',
        salonStatus: SalonStatus.ACTIVE,
      }),
    );
  });

  it('activates salon synchronously on bulkCreateServices (AI scanner) and emits salonStatus', async () => {
    mockPrisma.stylist.count.mockResolvedValueOnce(1);
    mockPrisma.service.count.mockResolvedValueOnce(2);

    const res = await servicesService.bulkCreateServices(salonId, [
      { name: 'Beard Trim', category: 'Grooming', price: 250, durationMinutes: 30 },
    ]);

    expect(res.importedCount).toBe(1);
    expect(res.salonStatus).toBe(SalonStatus.ACTIVE);
    expect(appointmentsServiceMock.emitSalonEvent).toHaveBeenCalledWith(
      salonId,
      'SERVICE_UPDATED',
      expect.objectContaining({
        action: 'BULK_IMPORT',
        salonStatus: SalonStatus.ACTIVE,
      }),
    );
  });

  it('demotes ACTIVE salon to INACTIVE on toggleServiceStatus when active services drop to 0', async () => {
    mockPrisma.salon.findUnique.mockResolvedValueOnce({ status: SalonStatus.ACTIVE });
    mockPrisma.stylist.count.mockResolvedValueOnce(1);
    mockPrisma.service.count.mockResolvedValueOnce(0);

    const toggled = await servicesService.toggleServiceStatus(salonId, 'svc-1');

    expect(toggled.salonStatus).toBe(SalonStatus.INACTIVE);
    expect(mockPrisma.salon.update).toHaveBeenCalledWith({
      where: { id: salonId },
      data: { status: SalonStatus.INACTIVE },
    });
    expect(appointmentsServiceMock.emitSalonEvent).toHaveBeenCalledWith(
      salonId,
      'SERVICE_UPDATED',
      expect.objectContaining({
        serviceId: 'svc-1',
        action: 'TOGGLE',
        salonStatus: SalonStatus.INACTIVE,
      }),
    );
  });

  it('demotes salon to INACTIVE on deleteService when last service is deleted', async () => {
    mockPrisma.salon.findUnique.mockResolvedValueOnce({ status: SalonStatus.ACTIVE });
    mockPrisma.stylist.count.mockResolvedValueOnce(1);
    mockPrisma.service.count.mockResolvedValueOnce(0);

    const deleted = await servicesService.deleteService(salonId, 'svc-1');

    expect(deleted.salonStatus).toBe(SalonStatus.INACTIVE);
    expect(appointmentsServiceMock.emitSalonEvent).toHaveBeenCalledWith(
      salonId,
      'SERVICE_UPDATED',
      expect.objectContaining({
        serviceId: 'svc-1',
        action: 'DELETE',
        salonStatus: SalonStatus.INACTIVE,
      }),
    );
  });

  it('never auto-promotes Super-Admin DEACTIVATED salons during service or staff mutations', async () => {
    mockPrisma.salon.findUnique.mockResolvedValue({ status: SalonStatus.DEACTIVATED });
    mockPrisma.service.findFirst.mockResolvedValueOnce(null);

    const createdSvc = await servicesService.createService(salonId, {
      name: 'Deluxe Spa',
      category: 'General',
      price: 1200,
      durationMinutes: 60,
    });
    const toggledStaff = await staffService.toggleStaffStatus(salonId, 'staff-1');

    expect(createdSvc.salonStatus).toBe(SalonStatus.DEACTIVATED);
    expect(toggledStaff.salonStatus).toBe(SalonStatus.DEACTIVATED);
    expect(mockPrisma.salon.update).not.toHaveBeenCalled();
  });

  it('syncs salonStatus on StaffService toggleStaffStatus and deleteStaff while keeping DELETE SSE payload intact', async () => {
    mockPrisma.salon.findUnique.mockResolvedValue({ status: SalonStatus.ACTIVE });
    mockPrisma.stylist.count.mockResolvedValue(0);
    mockPrisma.service.count.mockResolvedValue(1);

    const toggled = await staffService.toggleStaffStatus(salonId, 'staff-1');
    expect(toggled.salonStatus).toBe(SalonStatus.INACTIVE);
    expect(appointmentsServiceMock.emitSalonEvent).toHaveBeenCalledWith(
      salonId,
      'STAFF_UPDATED',
      { staffId: 'staff-1', action: 'TOGGLE', salonStatus: SalonStatus.INACTIVE },
    );

    appointmentsServiceMock.emitSalonEvent.mockClear();

    const deleted = await staffService.deleteStaff(salonId, 'staff-1');
    expect(deleted.salonStatus).toBe(SalonStatus.INACTIVE);
    expect(appointmentsServiceMock.emitSalonEvent).toHaveBeenCalledWith(
      salonId,
      'STAFF_UPDATED',
      { staffId: 'staff-1', action: 'DELETE' },
    );
  });
});
