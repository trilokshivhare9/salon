import { BadRequestException, ConflictException } from '@nestjs/common';
import { AppointmentStatus, StylistStatus } from '@prisma/client';
import { AppointmentStatusService } from '../../../../src/modules/salon-admin/appointments/status/appointment-status.service';

describe('AppointmentStatusService.proposeAdminReschedule', () => {
  const salonId = 'salon-1';
  const appointmentId = 'appt-1';
  const adminId = 'admin-1';

  const makeService = (overrides?: {
    status?: AppointmentStatus;
    availableSlots?: Array<{ startTime: string; endTime: string }>;
    availabilityStatus?: string;
    statusReason?: string;
    overlap?: { id: string } | null;
    inactiveStylist?: boolean;
  }) => {
    const startAt = new Date(Date.now() + 26 * 60 * 60 * 1000);
    const endAt = new Date(startAt.getTime() + 105 * 60 * 1000);
    const mockAppt = {
      id: appointmentId,
      salonId,
      appointmentNumber: 'APT-101',
      status: overrides?.status ?? AppointmentStatus.BOOKED,
      serviceId: 'svc-1',
      stylistId: 'sty-1',
      startAt,
      endAt,
      services: [
        { serviceId: 'svc-1' },
        { serviceId: 'svc-2' },
        { serviceId: 'svc-3' },
      ],
      stylist: { id: 'sty-1', name: 'Trilok' },
      salonUser: { user: { name: 'Ananya', phone: '+919820011221' } },
    };

    const prisma: any = {
      salon: {
        findUnique: jest.fn().mockResolvedValue({
          id: salonId,
          name: 'Trilok Salon',
          timezone: 'Asia/Kolkata',
          maxAdvanceDays: 3,
          whatsappAccount: null,
        }),
      },
      stylist: {
        findFirst: jest.fn().mockResolvedValue(
          overrides?.inactiveStylist
            ? null
            : { id: 'sty-1', name: 'Trilok', status: StylistStatus.ACTIVE },
        ),
        findUnique: jest.fn().mockResolvedValue({ name: 'Trilok' }),
      },
      appointment: {
        findFirst: jest.fn().mockResolvedValue(overrides?.overlap ?? null),
      },
    };

    const modifierService: any = {
      getAppointment: jest.fn().mockResolvedValue(mockAppt),
      modifyStatus: jest.fn().mockImplementation(async (_sId, _aId, data) => ({
        ...mockAppt,
        ...data,
      })),
    };

    const availabilityService: any = {
      getAvailableSlots: jest.fn().mockResolvedValue({
        status: overrides?.availabilityStatus ?? 'AVAILABLE',
        statusReason: overrides?.statusReason ?? '',
        availableSlots: overrides?.availableSlots ?? [
          { startTime: '14:00', endTime: '15:45' },
        ],
      }),
    };

    const service = new AppointmentStatusService(
      prisma,
      modifierService,
      undefined,
      undefined,
      undefined,
      { buildRescheduleProposalPrompt: jest.fn().mockReturnValue({ bodyText: 'hi' }) } as any,
      availabilityService,
    );

    return { service, modifierService, availabilityService };
  };

  it('rejects rescheduling completed/cancelled/seated appointments', async () => {
    const { service } = makeService({ status: AppointmentStatus.COMPLETED });
    const futureStart = new Date(Date.now() + 5 * 60 * 60 * 1000);
    const futureEnd = new Date(futureStart.getTime() + 60 * 60 * 1000);

    await expect(
      service.proposeAdminReschedule(salonId, appointmentId, futureStart, futureEnd, adminId),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects proposed slot less than 2 hours in the future', async () => {
    const { service } = makeService();
    const tooSoon = new Date(Date.now() + 60 * 60 * 1000);
    const tooSoonEnd = new Date(tooSoon.getTime() + 45 * 60 * 1000);

    await expect(
      service.proposeAdminReschedule(salonId, appointmentId, tooSoon, tooSoonEnd, adminId),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects when selected slot is not returned as free for all booking services', async () => {
    const { service } = makeService({
      availableSlots: [{ startTime: '16:00', endTime: '17:45' }],
    });
    const tomorrow1400 = new Date();
    tomorrow1400.setDate(tomorrow1400.getDate() + 1);
    tomorrow1400.setHours(8, 30, 0, 0); // 14:00 IST (UTC+5:30)
    const end = new Date(tomorrow1400.getTime() + 105 * 60 * 1000);

    await expect(
      service.proposeAdminReschedule(salonId, appointmentId, tomorrow1400, end, adminId, 'sty-1'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects when target stylist already has an overlapping booking or proposal', async () => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    tomorrow.setUTCHours(8, 30, 0, 0); // 14:00 IST
    const end = new Date(tomorrow.getTime() + 105 * 60 * 1000);

    const { service } = makeService({
      availableSlots: [{ startTime: '14:00', endTime: '15:45' }],
      overlap: { id: 'other-appt' },
    });

    await expect(
      service.proposeAdminReschedule(salonId, appointmentId, tomorrow, end, adminId, 'sty-1'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('passes all booking serviceIds & excludeAppointmentId and updates to PENDING_RESCHEDULE when slot is valid', async () => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    tomorrow.setUTCHours(8, 30, 0, 0); // 14:00 IST
    const end = new Date(tomorrow.getTime() + 105 * 60 * 1000);

    const { service, availabilityService, modifierService } = makeService({
      availableSlots: [{ startTime: '14:00', endTime: '15:45' }],
      overlap: null,
    });

    const result = await service.proposeAdminReschedule(
      salonId,
      appointmentId,
      tomorrow,
      end,
      adminId,
      'sty-1',
    );

    expect(availabilityService.getAvailableSlots).toHaveBeenCalledWith(
      salonId,
      ['svc-1', 'svc-2', 'svc-3'],
      expect.any(String),
      'sty-1',
      appointmentId,
      30,
      120,
    );
    expect(modifierService.modifyStatus).toHaveBeenCalledWith(
      salonId,
      appointmentId,
      expect.objectContaining({
        status: AppointmentStatus.PENDING_RESCHEDULE,
        proposedStartAt: tomorrow,
        proposedEndAt: end,
      }),
    );
    expect(result.status).toBe(AppointmentStatus.PENDING_RESCHEDULE);
  });
});
