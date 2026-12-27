import { BadRequestException, ConflictException } from '@nestjs/common';
import { AppointmentStatus } from '@prisma/client';
import { AppointmentAddonService } from '../../../../src/modules/salon-admin/appointments/addons/appointment-addon.service';
import { VALID_STATUS_TRANSITIONS } from '../../../../src/modules/salon-admin/appointments/utils/appointment-helpers';

describe('AppointmentAddonService & Seat Now State Machine', () => {
  const salonId = 'salon-1';
  const appointmentId = 'appt-1';
  const stylistId = 'stylist-1';

  // Fixed IST window: 2026-12-27 15:15 -> 16:00 IST (09:45Z -> 10:30Z)
  const startAt = new Date('2026-12-27T09:45:00.000Z');
  const endAt = new Date('2026-12-27T10:30:00.000Z');
  // Next client at 16:30 IST (11:00Z) -> exactly 30m free gap
  const nextApptStartAt = new Date('2026-12-27T11:00:00.000Z');

  function setupAddonHarness(overrides: {
    hasNextAppointment?: boolean;
    stylistSkills?: string[];
  } = {}) {
    const baseAppointment = {
      id: appointmentId,
      salonId,
      stylistId,
      serviceId: 'svc-haircut',
      serviceNameSnapshot: 'Hair Cut',
      appointmentDate: new Date('2026-12-27T00:00:00.000Z'),
      startAt,
      endAt,
      durationMinutes: 45,
      price: 200,
      status: AppointmentStatus.CONFIRMED,
      salonUser: { user: { name: 'Client A', phone: '+917747032315' } },
      stylist: { id: stylistId, name: 'Trilok' },
      services: [{ id: 'as-1', serviceId: 'svc-haircut', durationMinutes: 45, price: 200 }],
      salon: {
        id: salonId,
        timezone: 'Asia/Kolkata',
        workingHours: [
          { dayOfWeek: 'SUNDAY', isClosed: false, startTime: '09:00', endTime: '21:00' },
        ],
        salonBreaks: [],
      },
    };

    const catalog = [
      { id: 'svc-haircut', name: 'Hair Cut', durationMinutes: 45, price: 200, category: 'Hair', status: 'ACTIVE', serviceCategory: { name: 'Hair', icon: '✂️' } },
      { id: 'svc-beard', name: 'Beard Trim', durationMinutes: 30, price: 150, category: 'Beard', status: 'ACTIVE', serviceCategory: { name: 'Beard', icon: '🧔' } },
      { id: 'svc-spa', name: 'Hair Spa', durationMinutes: 45, price: 450, category: 'Spa', status: 'ACTIVE', serviceCategory: { name: 'Spa', icon: '💆' } },
    ];

    const prismaMock: any = {
      appointment: {
        findFirst: jest.fn(async ({ where }: any) => {
          if (where?.id === appointmentId) return baseAppointment;
          if (overrides.hasNextAppointment && where?.id?.not === appointmentId) {
            return {
              id: 'appt-next',
              appointmentNumber: 'SAL-999',
              startAt: nextApptStartAt,
              endAt: new Date('2026-12-27T11:30:00.000Z'),
              salonUser: { user: { name: 'Next Client' } },
              stylist: { id: stylistId, name: 'Trilok' },
              service: { name: 'Beard' },
            };
          }
          return null;
        }),
        update: jest.fn(async ({ data }: any) => ({
          ...baseAppointment,
          ...data,
        })),
      },
      service: {
        findFirst: jest.fn(async ({ where }: any) =>
          catalog.find((s) => s.id === where?.id) ?? null,
        ),
        findMany: jest.fn(async () => catalog),
      },
      stylist: {
        findUnique: jest.fn(async () => ({
          id: stylistId,
          name: 'Trilok',
          followsSalonSchedule: true,
          workingHours: [],
          breaks: [],
          absences: [],
          services: (overrides.stylistSkills || []).map((serviceId) => ({ serviceId })),
        })),
      },
      salonClosure: {
        findMany: jest.fn(async () => []),
      },
      appointmentService: {
        count: jest.fn(async () => 1),
        create: jest.fn(async ({ data }: any) => data),
      },
      salon: {
        findUnique: jest.fn(async () => baseAppointment.salon),
      },
      $transaction: jest.fn(async (cb: any) => cb(prismaMock)),
    };

    const modifierMock = { syncAlarm: jest.fn().mockResolvedValue(undefined) } as any;
    const eventsMock = { emitSalonEvent: jest.fn() } as any;
    const service = new AppointmentAddonService(prismaMock, modifierMock, eventsMock);

    return { service, prismaMock, modifierMock, eventsMock };
  }

  it('allows direct BOOKED -> SEATED_IN_CHAIR transition for Seat Now desk button', () => {
    expect(VALID_STATUS_TRANSITIONS[AppointmentStatus.BOOKED]).toContain(
      AppointmentStatus.SEATED_IN_CHAIR,
    );
  });

  it('flags already-included services, fits within 30m gap, and blocks 45m overlapping service', async () => {
    const { service } = setupAddonHarness({ hasNextAppointment: true });
    const res = await service.getEligibleAddonServices(salonId, appointmentId);

    expect(res.maxContinuousMinutes).toBe(30);
    expect(res.blocker.type).toBe('APPOINTMENT');

    const haircut = res.services.find((s) => s.id === 'svc-haircut')!;
    const beard = res.services.find((s) => s.id === 'svc-beard')!;
    const spa = res.services.find((s) => s.id === 'svc-spa')!;

    expect(haircut.alreadyAdded).toBe(true);
    expect(haircut.isEligible).toBe(false);
    expect(beard.isEligible).toBe(true);
    expect(spa.isEligible).toBe(false);
    expect(spa.reason).toContain('only 30m free');
  });

  it('rejects duplicate services (400), throws 409 on conflict when requested, and emits SSE on success', async () => {
    const { service, modifierMock, eventsMock } = setupAddonHarness({
      hasNextAppointment: true,
    });

    await expect(
      service.addServiceToAppointment(salonId, appointmentId, 'svc-haircut', {
        throwOnConflict: true,
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.addServiceToAppointment(salonId, appointmentId, 'svc-spa', {
        throwOnConflict: true,
      }),
    ).rejects.toThrow(ConflictException);

    // WhatsApp bot compatibility mode returns structured conflict instead of throwing
    const waConflict = await service.addServiceToAppointment(salonId, appointmentId, 'svc-spa');
    expect(waConflict.success).toBe(false);
    expect(waConflict.conflict).toBe(true);

    // Eligible 30m beard trim succeeds, updates alarm, and broadcasts APPOINTMENT_UPDATED SSE
    const ok = await service.addServiceToAppointment(salonId, appointmentId, 'svc-beard', {
      throwOnConflict: true,
    });
    expect(ok.success).toBe(true);
    expect(modifierMock.syncAlarm).toHaveBeenCalledWith(appointmentId);
    expect(eventsMock.emitSalonEvent).toHaveBeenCalledWith(
      salonId,
      'APPOINTMENT_UPDATED',
      expect.any(Object),
    );
  });
});
