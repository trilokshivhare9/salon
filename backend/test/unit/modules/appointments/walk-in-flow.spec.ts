import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException } from '@nestjs/common';
import {
  AbsenceStatus,
  AppointmentStatus,
  BookingSource,
  BookingType,
} from '@prisma/client';
import { DateTime } from 'luxon';
import { AppointmentsService } from '../../../../src/modules/salon-admin/appointments/appointments.service';
import { PrismaService } from '../../../../src/database/prisma.service';
import { AvailabilityService } from '../../../../src/modules/salon-admin/availability/availability.service';
import { AvailabilityEngineService } from '../../../../src/modules/salon-admin/availability/availability-engine.service';
import { WhatsAppService } from '../../../../src/modules/channels/whatsapp/whatsapp.service';

describe('Walk-In Booking Flow Architecture', () => {
  let service: AppointmentsService;
  let prisma: any;
  let availabilityService: any;

  const salonId = 'salon-walkin-1';

  beforeEach(async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'clearTimeout'] });
    jest.setSystemTime(new Date('2026-12-30T08:30:00.000Z')); // 14:00 IST
    prisma = {
      salon: {
        findUnique: jest.fn().mockResolvedValue({
          id: salonId,
          name: 'StyleSlot',
          status: 'ACTIVE',
          timezone: 'Asia/Kolkata',
          phone: '+919999999999',
          cancelWindowHours: 2,
        }),
      },
      salonWorkingHours: {
        findUnique: jest.fn().mockResolvedValue({
          startTime: '00:00',
          endTime: '23:59',
          isClosed: false,
        }),
      },
      stylistWorkingHours: {
        findUnique: jest.fn().mockResolvedValue({
          isWorking: true,
          startTime: '00:00',
          endTime: '23:59',
        }),
        findFirst: jest.fn().mockResolvedValue({
          isWorking: true,
          startTime: '00:00',
          endTime: '23:59',
        }),
      },
      stylist: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'sty-1',
          name: 'Trilok',
          followsSalonSchedule: false,
          status: 'ACTIVE',
        }),
      },
      stylistService: {
        findMany: jest.fn().mockResolvedValue([{ serviceId: 'srv-1' }]),
        findFirst: jest.fn().mockResolvedValue({ serviceId: 'srv-1' }),
      },
      service: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'srv-1',
            salonId,
            name: "Classic Men's Haircut",
            durationMinutes: 30,
            price: 200,
            status: 'ACTIVE',
          },
        ]),
      },
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'user-1',
          name: 'Rahul',
          phone: '9876543210',
        }),
        create: jest.fn(),
        update: jest.fn(),
      },
      salonUser: {
        upsert: jest.fn().mockResolvedValue({
          id: 'su-1',
          salonId,
          userId: 'user-1',
          yearlyNoShowCount: 0,
          isBookingBlocked: false,
        }),
      },
      stylistAbsence: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
      },
      appointment: {
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn().mockResolvedValue({
          id: 'appt-walkin-1',
          status: AppointmentStatus.CHECKED_IN,
          bookingType: BookingType.NORMAL,
          startAt: new Date(Date.now() + 5 * 60 * 1000),
          endAt: new Date(Date.now() + 35 * 60 * 1000),
        }),
        create: jest.fn().mockImplementation(async ({ data }) => ({
          id: 'appt-walkin-1',
          appointmentNumber: data.appointmentNumber,
          salonId: data.salonId,
          salonUserId: data.salonUserId,
          stylistId: data.stylistId,
          serviceId: data.serviceId,
          serviceNameSnapshot: data.serviceNameSnapshot,
          durationMinutes: data.durationMinutes,
          price: data.price,
          appointmentDate: data.appointmentDate,
          startAt: data.startAt,
          endAt: data.endAt,
          bookingType: data.bookingType,
          status: data.status,
          expiresAt: data.expiresAt ?? null,
          source: data.source,
          stylist: { id: 'sty-1', name: 'Trilok' },
          service: { id: 'srv-1', name: "Classic Men's Haircut", price: 200, durationMinutes: 30 },
          services: [],
          salonUser: { user: { id: 'user-1', name: 'Rahul', phone: '9876543210' } },
        })),
        update: jest.fn().mockResolvedValue({}),
      },
      appointmentService: {
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      notification: {
        create: jest.fn().mockResolvedValue({ id: 'notif-1' }),
      },
      $transaction: jest.fn(async (cb) => cb(prisma)),
      $executeRawUnsafe: jest.fn().mockResolvedValue(1),
    };

    availabilityService = {
      getQualifiedStylists: jest.fn().mockResolvedValue([
        {
          id: 'sty-1',
          name: 'Trilok',
          operationalStatus: 'AVAILABLE',
          statusLabel: 'Free Now',
          statusReason: null,
        },
      ]),
      getAvailableSlots: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AppointmentsService,
        AvailabilityEngineService,
        { provide: PrismaService, useValue: prisma },
        { provide: AvailabilityService, useValue: availabilityService },
        {
          provide: WhatsAppService,
          useValue: { sendMetaMessage: jest.fn().mockResolvedValue({ success: true }) },
        },
      ],
    }).compile();

    service = module.get<AppointmentsService>(AppointmentsService);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('fetches today-only qualified stylists and 15-min slots for walk-ins', async () => {
    const todayIst = DateTime.now().setZone('Asia/Kolkata').toISODate()!;
    availabilityService.getAvailableSlots.mockResolvedValue({
      date: todayIst,
      salonTimezone: 'Asia/Kolkata',
      serviceDurationMinutes: 30,
      status: 'AVAILABLE',
      availableSlots: [
        {
          startTime: '14:00',
          endTime: '14:30',
          isoStartTime: new Date().toISOString(),
          isoEndTime: new Date().toISOString(),
          availableStaffCount: 1,
          eligibleStaffIds: ['sty-1'],
        },
      ],
    });

    const result = await service.getWalkInAvailability(salonId, ['srv-1'], undefined);

    expect(result.date).toBe(todayIst);
    expect(availabilityService.getQualifiedStylists).toHaveBeenCalledWith(
      salonId,
      ['srv-1'],
      { targetDate: todayIst, enrichStatus: true },
    );
    expect(availabilityService.getAvailableSlots).toHaveBeenCalledWith(
      salonId,
      ['srv-1'],
      todayIst,
      undefined,
      undefined,
      15,
      0,
    );
    expect(result.qualifiedStylists).toHaveLength(1);
    expect(result.qualifiedStylists[0].earliestSlotTime).toBe('14:00');
    expect(result.availableSlots).toHaveLength(1);
  });

  it('creates immediate WALK_IN bookings as NORMAL + CHECKED_IN (never QUICK / PENDING_ACCEPTANCE)', async () => {
    const nowIst = DateTime.now().setZone('Asia/Kolkata');
    // Pick a time 5 minutes from now (ensure within same day before 23:55)
    const slotDt =
      nowIst.hour === 23 && nowIst.minute >= 50
        ? nowIst
        : nowIst.plus({ minutes: 5 });
    const startTime = slotDt.toFormat('HH:mm');
    const endTime = slotDt.plus({ minutes: 30 }).toFormat('HH:mm');
    const todayIst = nowIst.toISODate()!;

    availabilityService.getAvailableSlots.mockResolvedValue({
      date: todayIst,
      salonTimezone: 'Asia/Kolkata',
      serviceDurationMinutes: 30,
      status: 'AVAILABLE',
      availableSlots: [
        {
          startTime,
          endTime,
          isoStartTime: slotDt.toUTC().toISO(),
          isoEndTime: slotDt.plus({ minutes: 30 }).toUTC().toISO(),
          availableStaffCount: 1,
          eligibleStaffIds: ['sty-1'],
        },
      ],
    });

    await service.createAppointment(
      salonId,
      {
        customerPhone: '9876543210',
        customerName: 'Rahul',
        serviceIds: ['srv-1'],
        stylistId: 'sty-1',
        startTime,
        source: BookingSource.WALK_IN,
      },
      'admin-1',
    );

    // Must validate availability using 15-minute candidate step parity
    expect(availabilityService.getAvailableSlots).toHaveBeenCalledWith(
      salonId,
      ['srv-1'],
      todayIst,
      'sty-1',
      undefined,
      15,
    );

    const createdPayload = prisma.appointment.create.mock.calls[0][0].data;
    expect(createdPayload.source).toBe(BookingSource.WALK_IN);
    expect(createdPayload.bookingType).toBe(BookingType.NORMAL);
    expect(createdPayload.status).toBe(AppointmentStatus.CHECKED_IN);
    expect(createdPayload.expiresAt).toBeUndefined();
  });

  it('classifies WALK_IN slot between 15m and 2h as NORMAL + CONFIRMED (15m reminder active)', async () => {
    const nowIst = DateTime.now().setZone('Asia/Kolkata');
    const slotDt = nowIst.plus({ minutes: 45 });
    const startTime = slotDt.toFormat('HH:mm');
    const endTime = slotDt.plus({ minutes: 30 }).toFormat('HH:mm');
    const todayIst = nowIst.toISODate()!;

    availabilityService.getAvailableSlots.mockResolvedValue({
      date: todayIst,
      salonTimezone: 'Asia/Kolkata',
      serviceDurationMinutes: 30,
      status: 'AVAILABLE',
      availableSlots: [
        {
          startTime,
          endTime,
          isoStartTime: slotDt.toUTC().toISO(),
          isoEndTime: slotDt.plus({ minutes: 30 }).toUTC().toISO(),
          availableStaffCount: 1,
          eligibleStaffIds: ['sty-1'],
        },
      ],
    });

    await service.createAppointment(
      salonId,
      {
        customerPhone: '9876543210',
        customerName: 'Rahul',
        serviceIds: ['srv-1'],
        stylistId: 'sty-1',
        date: todayIst,
        startTime,
        source: BookingSource.WALK_IN,
      },
      'admin-1',
    );

    const createdPayload = prisma.appointment.create.mock.calls[0][0].data;
    expect(createdPayload.source).toBe(BookingSource.WALK_IN);
    expect(createdPayload.bookingType).toBe(BookingType.NORMAL);
    expect(createdPayload.status).toBe(AppointmentStatus.CONFIRMED);
    expect(createdPayload.expiresAt).toBeUndefined();
  });

  it('classifies WALK_IN slot > 2h away as NORMAL + BOOKED (all reminders active)', async () => {
    const nowIst = DateTime.now().setZone('Asia/Kolkata');
    const slotDt = nowIst.plus({ hours: 5 });
    const startTime = slotDt.toFormat('HH:mm');
    const endTime = slotDt.plus({ minutes: 30 }).toFormat('HH:mm');
    const todayIst = nowIst.toISODate()!;

    availabilityService.getAvailableSlots.mockResolvedValue({
      date: todayIst,
      salonTimezone: 'Asia/Kolkata',
      serviceDurationMinutes: 30,
      status: 'AVAILABLE',
      availableSlots: [
        {
          startTime,
          endTime,
          isoStartTime: slotDt.toUTC().toISO(),
          isoEndTime: slotDt.plus({ minutes: 30 }).toUTC().toISO(),
          availableStaffCount: 1,
          eligibleStaffIds: ['sty-1'],
        },
      ],
    });

    await service.createAppointment(
      salonId,
      {
        customerPhone: '9876543210',
        customerName: 'Rahul',
        serviceIds: ['srv-1'],
        stylistId: 'sty-1',
        date: todayIst,
        startTime,
        source: BookingSource.WALK_IN,
      },
      'admin-1',
    );

    const createdPayload = prisma.appointment.create.mock.calls[0][0].data;
    expect(createdPayload.source).toBe(BookingSource.WALK_IN);
    expect(createdPayload.bookingType).toBe(BookingType.NORMAL);
    expect(createdPayload.status).toBe(AppointmentStatus.BOOKED);
    expect(createdPayload.expiresAt).toBeUndefined();
  });

  it('keeps non-WALK_IN immediate bookings as QUICK + PENDING_ACCEPTANCE', async () => {
    const nowIst = DateTime.now().setZone('Asia/Kolkata');
    const slotDt =
      nowIst.hour === 23 && nowIst.minute >= 50
        ? nowIst
        : nowIst.plus({ minutes: 5 });
    const startTime = slotDt.toFormat('HH:mm');
    const endTime = slotDt.plus({ minutes: 30 }).toFormat('HH:mm');
    const todayIst = nowIst.toISODate()!;

    availabilityService.getAvailableSlots.mockResolvedValue({
      date: todayIst,
      salonTimezone: 'Asia/Kolkata',
      serviceDurationMinutes: 30,
      status: 'AVAILABLE',
      availableSlots: [
        {
          startTime,
          endTime,
          isoStartTime: slotDt.toUTC().toISO(),
          isoEndTime: slotDt.plus({ minutes: 30 }).toUTC().toISO(),
          availableStaffCount: 1,
          eligibleStaffIds: ['sty-1'],
        },
      ],
    });

    await service.createAppointment(salonId, {
      customerPhone: '9876543210',
      customerName: 'Rahul',
      serviceIds: ['srv-1'],
      stylistId: 'sty-1',
      date: todayIst,
      startTime,
      source: BookingSource.WEB,
    });

    const createdPayload = prisma.appointment.create.mock.calls[0][0].data;
    expect(createdPayload.bookingType).toBe(BookingType.QUICK);
    expect(createdPayload.status).toBe(AppointmentStatus.PENDING_ACCEPTANCE);
    expect(createdPayload.expiresAt).toBeInstanceOf(Date);
  });

  it('rejects WALK_IN if the same customer already has an active booking at the salon', async () => {
    const nowIst = DateTime.now().setZone('Asia/Kolkata');
    const slotDt = nowIst.plus({ hours: 3 });
    const startTime = slotDt.toFormat('HH:mm');
    const endTime = slotDt.plus({ minutes: 30 }).toFormat('HH:mm');
    const todayIst = nowIst.toISODate()!;

    availabilityService.getAvailableSlots.mockResolvedValue({
      date: todayIst,
      salonTimezone: 'Asia/Kolkata',
      serviceDurationMinutes: 30,
      status: 'AVAILABLE',
      availableSlots: [
        {
          startTime,
          endTime,
          isoStartTime: slotDt.toUTC().toISO(),
          isoEndTime: slotDt.plus({ minutes: 30 }).toUTC().toISO(),
          availableStaffCount: 1,
          eligibleStaffIds: ['sty-1'],
        },
      ],
    });

    prisma.appointment.findFirst.mockResolvedValueOnce({
      id: 'existing-active-1',
      appointmentNumber: 'SAL-123456',
      status: AppointmentStatus.BOOKED,
      startAt: slotDt.plus({ hours: 2 }).toJSDate(),
    });

    await expect(
      service.createAppointment(
        salonId,
        {
          customerPhone: '9876543210',
          customerName: 'Rahul',
          serviceIds: ['srv-1'],
          stylistId: 'sty-1',
          date: todayIst,
          startTime,
          source: BookingSource.WALK_IN,
        },
        'admin-1',
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('ignores CANCELLED stylist leaves when validating WALK_IN booking creation', async () => {
    const nowIst = DateTime.now().setZone('Asia/Kolkata');
    const slotDt = nowIst.plus({ hours: 4 });
    const startTime = slotDt.toFormat('HH:mm');
    const endTime = slotDt.plus({ minutes: 30 }).toFormat('HH:mm');
    const todayIst = nowIst.toISODate()!;

    availabilityService.getAvailableSlots.mockResolvedValue({
      date: todayIst,
      salonTimezone: 'Asia/Kolkata',
      serviceDurationMinutes: 30,
      status: 'AVAILABLE',
      availableSlots: [
        {
          startTime,
          endTime,
          isoStartTime: slotDt.toUTC().toISO(),
          isoEndTime: slotDt.plus({ minutes: 30 }).toUTC().toISO(),
          availableStaffCount: 1,
          eligibleStaffIds: ['sty-1'],
        },
      ],
    });

    // Respect `status: ACTIVE` filter in the mock just like Prisma does
    prisma.stylistAbsence.findMany.mockImplementation(async ({ where }: any) => {
      if (where?.status === AbsenceStatus.ACTIVE) return [];
      return [
        {
          id: 'cancelled-leave-1',
          salonId,
          stylistId: 'sty-1',
          isPartialDay: false,
          status: AbsenceStatus.CANCELLED,
        },
      ];
    });
    prisma.stylistAbsence.findFirst.mockImplementation(async ({ where }: any) => {
      if (where?.status === AbsenceStatus.ACTIVE) return null;
      return {
        id: 'cancelled-leave-1',
        salonId,
        stylistId: 'sty-1',
        isPartialDay: false,
        status: AbsenceStatus.CANCELLED,
      };
    });

    const created = await service.createAppointment(
      salonId,
      {
        customerPhone: '9876543210',
        customerName: 'Rahul',
        serviceIds: ['srv-1'],
        stylistId: 'sty-1',
        startTime,
        source: BookingSource.WALK_IN,
      },
      'admin-1',
    );

    expect(created).toBeDefined();
    expect(prisma.stylistAbsence.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: AbsenceStatus.ACTIVE }),
      }),
    );
    expect(prisma.stylistAbsence.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: AbsenceStatus.ACTIVE }),
      }),
    );
  });

  it('returns 3 available dates by default and leave statusReason when selected stylist is on leave', async () => {
    const todayIst = DateTime.now().setZone('Asia/Kolkata').toISODate()!;
    availabilityService.getQualifiedStylists.mockResolvedValue([
      {
        id: 'sty-1',
        name: 'Trilok',
        operationalStatus: 'ON_LEAVE',
        statusLabel: 'On Leave',
        statusReason: 'Sick Leave today',
      },
    ]);
    availabilityService.getAvailableSlots.mockResolvedValue({
      date: todayIst,
      salonTimezone: 'Asia/Kolkata',
      serviceDurationMinutes: 30,
      status: 'AVAILABLE',
      availableSlots: [],
    });

    const result = await service.getWalkInAvailability(
      salonId,
      ['srv-1'],
      'sty-1',
      todayIst,
    );

    expect(result.availableDates).toHaveLength(3);
    expect(result.status).toBe('STAFF_UNAVAILABLE');
    expect(result.statusReason).toBe('Sick Leave today');
  });
});
