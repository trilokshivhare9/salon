import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DayOfWeek } from '@prisma/client';
import { PrismaService } from '../../../../src/database/prisma.service';
import { AppointmentsService } from '../../../../src/modules/salon-admin/appointments/appointments.service';
import { SalonWorkingHoursService } from '../../../../src/modules/salon-admin/working-hours/services/salon-working-hours.service';
import { WorkingHoursPropagationEngine } from '../../../../src/modules/salon-admin/working-hours/services/working-hours-propagation.engine';

describe('SalonWorkingHoursService', () => {
  let service: SalonWorkingHoursService;
  let prismaMock: any;
  let propagationMock: any;
  let appointmentsServiceMock: any;

  beforeEach(async () => {
    prismaMock = {
      salon: {
        findUnique: jest.fn().mockResolvedValue({ id: 'salon-1', name: 'Test Salon' }),
      },
      salonWorkingHours: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'wh-sun', salonId: 'salon-1', dayOfWeek: DayOfWeek.SUNDAY, isClosed: false, startTime: '10:00', endTime: '20:00' },
          { id: 'wh-mon', salonId: 'salon-1', dayOfWeek: DayOfWeek.MONDAY, isClosed: false, startTime: '09:00', endTime: '21:00' },
          { id: 'wh-tue', salonId: 'salon-1', dayOfWeek: DayOfWeek.TUESDAY, isClosed: true, startTime: '09:00', endTime: '21:00' },
        ]),
        upsert: jest.fn().mockImplementation(async ({ create }) => ({
          id: `wh-${create.dayOfWeek}`,
          ...create,
        })),
      },
      salonBreak: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'brk-1', title: 'Lunch', startTime: '13:30', endTime: '14:30', days: [DayOfWeek.MONDAY] },
        ]),
      },
      stylistWorkingHours: {
        findMany: jest.fn().mockResolvedValue([
          { dayOfWeek: DayOfWeek.MONDAY, stylistId: 'st-1' },
          { dayOfWeek: DayOfWeek.MONDAY, stylistId: 'st-2' },
        ]),
      },
      $executeRaw: jest.fn().mockResolvedValue(1),
      $transaction: jest.fn(async (cb) => cb(prismaMock)),
    };

    propagationMock = {
      propagateSalonHoursToStylists: jest.fn().mockResolvedValue({
        updatedStylistsCount: 2,
        updatedDaysCount: 1,
        enforcedClosedDaysCount: 0,
      }),
    };

    appointmentsServiceMock = {
      emitSalonEvent: jest.fn(),
      resolveScheduleConflicts: jest.fn().mockResolvedValue({
        totalAffected: 1,
        rescheduledCount: 1,
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SalonWorkingHoursService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: WorkingHoursPropagationEngine, useValue: propagationMock },
        { provide: AppointmentsService, useValue: appointmentsServiceMock },
      ],
    }).compile();

    service = module.get<SalonWorkingHoursService>(SalonWorkingHoursService);
  });

  it('returns working hours sorted MONDAY..SUNDAY enriched with breaks and activeStaffCount', async () => {
    const res = await service.getSalonWorkingHours('salon-1');
    expect(res.map((d) => d.dayOfWeek)).toEqual([
      DayOfWeek.MONDAY,
      DayOfWeek.TUESDAY,
      DayOfWeek.SUNDAY,
    ]);
    expect(res[0].activeStaffCount).toBe(2);
    expect(res[0].breaks).toEqual([
      { id: 'brk-1', title: 'Lunch', startTime: '13:30', endTime: '14:30' },
    ]);
    expect(res[1].isClosed).toBe(true);
  });

  it('rejects duplicate dayOfWeek entries cleanly', async () => {
    await expect(
      service.updateSalonWorkingHours('salon-1', {
        hours: [
          { dayOfWeek: DayOfWeek.MONDAY, isClosed: false, startTime: '09:00', endTime: '21:00' },
          { dayOfWeek: DayOfWeek.MONDAY, isClosed: true },
        ],
      }),
    ).rejects.toThrow(BadRequestException);
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it('rejects shift windows where startTime >= endTime on open days', async () => {
    await expect(
      service.updateSalonWorkingHours('salon-1', {
        hours: [
          { dayOfWeek: DayOfWeek.MONDAY, isClosed: false, startTime: '21:00', endTime: '09:00' },
        ],
      }),
    ).rejects.toThrow('Monday: Opening time (21:00) must be earlier than closing time (09:00).');
  });

  it('propagates changes, emits STAFF_UPDATED SSE, and resolves conflicts outside transaction', async () => {
    const result = await service.updateSalonWorkingHours('salon-1', {
      hours: [
        { dayOfWeek: DayOfWeek.MONDAY, isClosed: false, startTime: '10:00', endTime: '20:00' },
      ],
    });

    expect(propagationMock.propagateSalonHoursToStylists).toHaveBeenCalledTimes(1);
    expect(appointmentsServiceMock.emitSalonEvent).toHaveBeenCalledWith(
      'salon-1',
      'STAFF_UPDATED',
      expect.objectContaining({ action: 'SALON_HOURS_UPDATED' }),
    );
    expect(appointmentsServiceMock.resolveScheduleConflicts).toHaveBeenCalledWith(
      expect.objectContaining({ salonId: 'salon-1', scope: 'SALON' }),
    );
    expect(result.affectedBookingsCount).toBe(1);
    expect(result.message).toContain('1 active booking(s)');
  });
});
