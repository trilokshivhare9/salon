import { BadRequestException, ConflictException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DayOfWeek } from '@prisma/client';
import { PrismaService } from '../../../../src/database/prisma.service';
import { AppointmentsService } from '../../../../src/modules/salon-admin/appointments/appointments.service';
import { BreakPropagationEngine } from '../../../../src/modules/salon-admin/breaks/services/break-propagation.engine';
import { SalonBreaksService } from '../../../../src/modules/salon-admin/breaks/services/salon-breaks.service';

describe('SalonBreaksService', () => {
  let service: SalonBreaksService;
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
          { dayOfWeek: DayOfWeek.MONDAY, isClosed: false, startTime: '09:00', endTime: '21:00' },
          { dayOfWeek: DayOfWeek.TUESDAY, isClosed: true, startTime: '09:00', endTime: '21:00' },
          { dayOfWeek: DayOfWeek.WEDNESDAY, isClosed: false, startTime: '10:00', endTime: '20:00' },
        ]),
        update: jest.fn(),
        create: jest.fn(),
      },
      salonBreak: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(async ({ data }) => ({
          id: 'brk-1',
          ...data,
        })),
        update: jest.fn().mockImplementation(async ({ where, data }) => ({
          id: where.id,
          ...data,
        })),
        delete: jest.fn().mockResolvedValue({ id: 'brk-1' }),
      },
      stylistBreak: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: jest.fn(async (cb) => cb(prismaMock)),
    };

    propagationMock = {
      propagateSalonBreak: jest.fn().mockResolvedValue({ propagatedCount: 2, skippedStylists: [] }),
      cleanupPropagatedBreaks: jest.fn().mockResolvedValue(1),
    };

    appointmentsServiceMock = {
      emitSalonEvent: jest.fn(),
      resolveScheduleConflicts: jest.fn().mockResolvedValue({ totalAffected: 0, rescheduledCount: 0 }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SalonBreaksService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: BreakPropagationEngine, useValue: propagationMock },
        { provide: AppointmentsService, useValue: appointmentsServiceMock },
      ],
    }).compile();

    service = module.get<SalonBreaksService>(SalonBreaksService);
  });

  it('rejects creating a break on a closed day without mutating salonWorkingHours', async () => {
    await expect(
      service.createFacilityBreak('salon-1', {
        title: 'Lunch Break',
        startTime: '13:30',
        endTime: '14:30',
        days: [DayOfWeek.MONDAY, DayOfWeek.TUESDAY],
      }),
    ).rejects.toThrow('Your salon is closed on Tuesday. Store breaks can only be scheduled on open days.');

    expect(prismaMock.salonWorkingHours.update).not.toHaveBeenCalled();
    expect(prismaMock.salonBreak.create).not.toHaveBeenCalled();
  });

  it('rejects creating a break outside open salon hours without expanding store hours', async () => {
    await expect(
      service.createFacilityBreak('salon-1', {
        title: 'Early Tea',
        startTime: '08:00',
        endTime: '09:00',
        days: [DayOfWeek.MONDAY],
      }),
    ).rejects.toThrow(BadRequestException);

    expect(prismaMock.salonWorkingHours.update).not.toHaveBeenCalled();
    expect(prismaMock.salonBreak.create).not.toHaveBeenCalled();
  });

  it('rejects overlapping store breaks on shared weekdays', async () => {
    prismaMock.salonBreak.findMany.mockResolvedValue([
      {
        id: 'brk-existing',
        title: 'Lunch Break',
        startTime: '13:30',
        endTime: '14:30',
        days: [DayOfWeek.MONDAY],
      },
    ]);

    await expect(
      service.createFacilityBreak('salon-1', {
        title: 'Short Rest',
        startTime: '14:00',
        endTime: '14:45',
        days: [DayOfWeek.MONDAY],
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('creates valid facility break, propagates to stylists, emits SSE, and resolves conflicts', async () => {
    const res = await service.createFacilityBreak('salon-1', {
      title: 'Lunch Break',
      startTime: '13:30',
      endTime: '14:30',
      days: [DayOfWeek.MONDAY, DayOfWeek.WEDNESDAY],
    });

    expect(res.breakId).toBe('brk-1');
    expect(res.propagatedStylistsCount).toBe(2);
    expect(propagationMock.propagateSalonBreak).toHaveBeenCalledWith(
      prismaMock,
      expect.objectContaining({ salonBreakId: 'brk-1', startTime: '13:30', endTime: '14:30' }),
    );
    expect(appointmentsServiceMock.emitSalonEvent).toHaveBeenCalledWith(
      'salon-1',
      'STAFF_UPDATED',
      expect.objectContaining({ action: 'CREATE_FACILITY_BREAK' }),
    );
    expect(appointmentsServiceMock.resolveScheduleConflicts).toHaveBeenCalledTimes(2);
  });

  it('updates routine break by salonBreakId, syncs stylist breaks, emits SSE, and checks conflicts', async () => {
    prismaMock.salonBreak.findFirst.mockResolvedValueOnce({
      id: 'brk-1',
      salonId: 'salon-1',
      title: 'Lunch Break',
      startTime: '13:30',
      endTime: '14:30',
      days: [DayOfWeek.MONDAY],
    });
    appointmentsServiceMock.resolveScheduleConflicts.mockResolvedValueOnce({
      totalAffected: 1,
      rescheduledCount: 1,
    });

    const res = await service.updateRoutineBreak('salon-1', {
      salonBreakId: 'brk-1',
      title: 'Extended Lunch',
      startTime: '14:00',
      endTime: '15:00',
      days: [DayOfWeek.MONDAY, DayOfWeek.WEDNESDAY],
    });

    expect(prismaMock.stylistBreak.updateMany).toHaveBeenCalledWith({
      where: { salonBreakId: 'brk-1', isCustomized: false },
      data: {
        title: 'Extended Lunch',
        startTime: '14:00',
        endTime: '15:00',
        days: [DayOfWeek.MONDAY, DayOfWeek.WEDNESDAY],
      },
    });
    expect(propagationMock.propagateSalonBreak).toHaveBeenCalled();
    expect(appointmentsServiceMock.emitSalonEvent).toHaveBeenCalledWith(
      'salon-1',
      'STAFF_UPDATED',
      expect.objectContaining({ action: 'UPDATE_ROUTINE_BREAK', breakId: 'brk-1' }),
    );
    expect(appointmentsServiceMock.resolveScheduleConflicts).toHaveBeenCalledTimes(2);
    expect(res.affectedBookingsCount).toBe(1);
    expect(res.message).toContain('1 overlapping booking(s)');
  });

  it('deletes routine break by salonBreakId cleanly and emits STAFF_UPDATED', async () => {
    prismaMock.salonBreak.findMany.mockResolvedValueOnce([
      { id: 'brk-1', title: 'Lunch Break', startTime: '13:30', endTime: '14:30', days: [DayOfWeek.MONDAY] },
    ]);

    const res = await service.deleteRoutineBreak('salon-1', {
      salonBreakId: 'brk-1',
      startTime: '13:30',
      endTime: '14:30',
    });

    expect(propagationMock.cleanupPropagatedBreaks).toHaveBeenCalledWith(prismaMock, 'brk-1');
    expect(prismaMock.salonBreak.delete).toHaveBeenCalledWith({ where: { id: 'brk-1' } });
    expect(appointmentsServiceMock.emitSalonEvent).toHaveBeenCalledWith(
      'salon-1',
      'STAFF_UPDATED',
      expect.objectContaining({ action: 'DELETE_ROUTINE_BREAK' }),
    );
    expect(res.deletedCount).toBe(1);
  });
});
