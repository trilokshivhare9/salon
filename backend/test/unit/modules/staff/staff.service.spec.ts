import { Test, TestingModule } from '@nestjs/testing';
import { StaffService } from '../../../../src/modules/salon-admin/staff/staff.service';
import { PrismaService } from '../../../../src/database/prisma.service';
import { AppointmentsService } from '../../../../src/modules/salon-admin/appointments/appointments.service';
import { StylistStatusEngine } from '../../../../src/modules/salon-admin/staff/engines/stylist-status.engine';
import { BadRequestException, ConflictException, NotFoundException, ValidationPipe } from '@nestjs/common';
import { AppointmentStatus, StylistStatus, ServiceStatus, SalonStatus } from '@prisma/client';
import { UpdateStaffDto } from '../../../../src/modules/salon-admin/staff/dto/create-staff.dto';

describe('StaffService - deleteStaff Safety Guards', () => {
  let service: StaffService;
  let prismaMock: any;
  let appointmentsServiceMock: any;

  beforeEach(async () => {
    prismaMock = {
      stylist: {
        findFirst: jest.fn(),
        count: jest.fn().mockResolvedValue(2),
        delete: jest.fn().mockResolvedValue({ id: 'staff-1', name: 'John Stylist' }),
      },
      service: {
        count: jest.fn().mockResolvedValue(5),
      },
      salon: {
        update: jest.fn().mockResolvedValue({ id: 'salon-1', status: SalonStatus.ACTIVE }),
      },
      appointment: {
        count: jest.fn(),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      conversation: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      $transaction: jest.fn(async (cb) => cb(prismaMock)),
    };

    appointmentsServiceMock = {
      emitSalonEvent: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StaffService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: AppointmentsService, useValue: appointmentsServiceMock },
        {
          provide: StylistStatusEngine,
          useValue: {
            resolveSalonStaffStatuses: jest.fn().mockResolvedValue(new Map()),
            attachOperationalStatus: jest.fn((stylist) => stylist),
          },
        },
      ],
    }).compile();

    service = module.get<StaffService>(StaffService);
  });

  it('should block deletion if active appointments exist for this stylist', async () => {
    prismaMock.stylist.findFirst.mockResolvedValue({
      id: 'staff-1',
      name: 'John Stylist',
      salonId: 'salon-1',
    });

    // Simulate 2 active bookings
    prismaMock.appointment.count.mockResolvedValue(2);

    await expect(service.deleteStaff('salon-1', 'staff-1')).rejects.toThrow(BadRequestException);
    await expect(service.deleteStaff('salon-1', 'staff-1')).rejects.toThrow(
      /Cannot delete stylist: There are 2 active booking\(s\) assigned to this specialist\. Please reschedule or cancel these active bookings first before deleting the stylist\./,
    );

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(prismaMock.stylist.delete).not.toHaveBeenCalled();
  });

  it('should allow deletion if zero active appointments exist', async () => {
    prismaMock.stylist.findFirst.mockResolvedValue({
      id: 'staff-1',
      name: 'John Stylist',
      salonId: 'salon-1',
    });

    // Zero active bookings
    prismaMock.appointment.count.mockResolvedValue(0);

    const result = await service.deleteStaff('salon-1', 'staff-1');

    expect(result).toBeDefined();
    expect(result.id).toBe('staff-1');
    expect(prismaMock.$transaction).toHaveBeenCalled();
    expect(prismaMock.stylist.delete).toHaveBeenCalledWith({ where: { id: 'staff-1' } });
    expect(appointmentsServiceMock.emitSalonEvent).toHaveBeenCalledWith(
      'salon-1',
      'STAFF_UPDATED',
      { staffId: 'staff-1', action: 'DELETE' },
    );
  });

  it('blocks deletion when historical completed bookings exist to preserve revenue records', async () => {
    prismaMock.stylist.findFirst.mockResolvedValue({
      id: 'staff-1',
      name: 'John Stylist',
      salonId: 'salon-1',
    });

    prismaMock.appointment.count
      .mockResolvedValueOnce(0) // 0 active bookings
      .mockResolvedValueOnce(4); // 4 completed/past bookings

    await expect(service.deleteStaff('salon-1', 'staff-1')).rejects.toThrow(
      /past appointment record\(s\) exist in salon history/i,
    );
    expect(prismaMock.stylist.delete).not.toHaveBeenCalled();
  });

  it('computes getStaffInsights with real client names and deduplicated service summaries', async () => {
    prismaMock.stylist.findFirst.mockResolvedValue({
      id: 'staff-1',
      name: 'Trilok Shivhare',
    });
    prismaMock.appointment.findMany = jest.fn().mockResolvedValue([
      {
        id: 'appt-inchair',
        appointmentNumber: 'BK-2',
        status: AppointmentStatus.SEATED_IN_CHAIR,
        startAt: new Date('2026-12-27T09:45:00.000Z'),
        price: 400,
        serviceNameSnapshot: 'Hair Cut',
        salonUser: { user: { name: 'Trilok Shivhare' } },
        service: { id: 's1', name: 'Hair Cut' },
        services: [
          { serviceNameSnapshot: 'Hair Cut', price: 200, service: { name: 'Hair Cut' } },
          { serviceNameSnapshot: 'Hair Cut', price: 200, service: { name: 'Hair Cut' } },
        ],
      },
      {
        id: 'appt-done',
        appointmentNumber: 'BK-1',
        status: AppointmentStatus.COMPLETED,
        startAt: new Date('2026-12-26T09:00:00.000Z'),
        price: 300,
        serviceNameSnapshot: 'Beard Trim',
        salonUser: { user: { name: 'Rohan' } },
        service: { id: 's2', name: 'Beard Trim' },
        services: [],
      },
    ]);

    const insights = await service.getStaffInsights('salon-1', 'staff-1');

    expect(insights.completedBookings).toBe(1);
    expect(insights.upcomingBookings).toBe(1);
    expect(insights.revenue).toBe(300);
    expect(insights.nextBookings[0]).toMatchObject({
      id: 'appt-inchair',
      clientName: 'Trilok Shivhare',
      serviceName: '2× Hair Cut',
      price: 400,
    });
    expect(insights.topServices).toEqual([
      { name: 'Beard Trim', bookings: 1, revenue: 300 },
      { name: 'Hair Cut', bookings: 1, revenue: 0 },
    ]);
  });

  it('throws NotFoundException on getStaffInsights when stylist belongs to another salon', async () => {
    prismaMock.stylist.findFirst.mockResolvedValue(null);
    await expect(service.getStaffInsights('salon-1', 'other-stylist')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('allows clearing optional phone and email to null in UpdateStaffDto ValidationPipe', async () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    });

    const transformed = await pipe.transform(
      { name: '  Trilok ', phone: '', email: '   ' },
      { type: 'body', metatype: UpdateStaffDto },
    );

    expect(transformed).toMatchObject({
      name: 'Trilok',
      phone: null,
      email: null,
    });
  });

  it('throws friendly ConflictException message when setting stylist Inactive with upcoming booking', async () => {
    prismaMock.stylist.findFirst.mockResolvedValue({
      id: 'staff-1',
      name: 'Trilok Shivhare',
      salonId: 'salon-1',
      status: StylistStatus.ACTIVE,
    });
    prismaMock.$executeRawUnsafe = jest.fn().mockResolvedValue(1);
    prismaMock.appointment.findFirst = jest.fn().mockResolvedValue({
      id: 'appt-upcoming',
      appointmentNumber: 'SAL-258343',
    });

    await expect(service.toggleStaffStatus('salon-1', 'staff-1')).rejects.toThrow(
      new ConflictException(
        'Booking #SAL-258343 is scheduled with Trilok Shivhare. Please complete, cancel, or assign another stylist first.',
      ),
    );
  });
});
