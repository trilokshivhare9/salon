import { describe, expect, it } from 'vitest';
import { getQueueActionsForStatus } from '@/features/desk/utils/appointment-actions';
import {
  computeSetupReadiness,
  computeStylistFloor,
} from '@/features/desk/utils/floor-metrics';
import { walkInSchema } from '@/features/desk/schemas';

describe('desk queue actions and floor metrics', () => {
  it('maps AppointmentStatus to valid front-desk next actions', () => {
    expect(getQueueActionsForStatus('CONFIRMED').primaryAction?.nextStatus).toBe('CHECKED_IN');
    expect(getQueueActionsForStatus('CHECKED_IN').primaryAction?.nextStatus).toBe(
      'SEATED_IN_CHAIR',
    );
    expect(getQueueActionsForStatus('SEATED_IN_CHAIR').primaryAction?.nextStatus).toBe(
      'COMPLETED',
    );
    expect(getQueueActionsForStatus('SEATED_IN_CHAIR').canAddAddon).toBe(true);
    expect(getQueueActionsForStatus('COMPLETED').primaryAction).toBeNull();
  });

  it('computes stylist floor state accurately (FREE, IN_CHAIR, BREAK, OFF)', () => {
    const wednesday = new Date(2026, 11, 23, 14, 0, 0); // Dec 23 2026 is Wednesday at 14:00
    const floor = computeStylistFloor({
      now: wednesday,
      selectedDate: '2026-12-23',
      staff: [
        {
          id: 's1',
          name: 'Kishan',
          statusLabel: 'Available',
          statusReason: 'Shift 09:00 AM - 09:00 PM',
          services: [{ serviceId: 'sv1' }, { serviceId: 'sv2' }],
        },
        { id: 's2', name: 'Vishnu' },
        {
          id: 's3',
          name: 'Aman',
          breaks: [{ dayOfWeek: 'WEDNESDAY', startTime: '13:30', endTime: '14:30' }],
        },
        {
          id: 's4',
          name: 'Rohit',
          workingHours: [{ dayOfWeek: 'WEDNESDAY', isClosed: true }],
        },
      ],
      appointments: [
        {
          id: 'a1',
          appointmentNumber: 'APT-1',
          status: 'SEATED_IN_CHAIR',
          source: 'WHATSAPP',
          startAt: '2026-12-23T08:00:00Z',
          endAt: '2026-12-23T08:45:00Z',
          customer: { id: 'c1', name: 'Rohan', phone: '9876543210' },
          stylist: { id: 's2', name: 'Vishnu' },
          services: [],
          totalDurationMinutes: 45,
          totalPrice: 300,
        },
      ],
    });

    expect(floor.total).toBe(4);
    expect(floor.free).toBe(1);
    expect(floor.inChair).toBe(1);
    expect(floor.onBreak).toBe(1);
    expect(floor.offDuty).toBe(1);
    expect(floor.roster.find((r) => r.id === 's1')?.servicesCount).toBe(2);
    expect(floor.roster.find((r) => r.id === 's1')?.statusDetail).toBe('Shift 09:00 AM - 09:00 PM');
    expect(floor.roster.find((r) => r.id === 's2')?.activeClient).toBe('Rohan');
    expect(floor.roster.find((r) => r.id === 's2')?.todayVisitsCount).toBe(1);
  });

  it('computes setup readiness steps (0/2 -> 1/2 -> 2/2)', () => {
    expect(
      computeSetupReadiness({ staff: [], services: [], hasLoadedLists: true }).readySteps,
    ).toBe(0);
    expect(
      computeSetupReadiness({
        staff: [{ id: 's1', name: 'Kishan', status: 'ACTIVE' }],
        services: [{ id: 'sv1', name: 'Haircut', durationMinutes: 30, price: 200 }],
        hasLoadedLists: true,
      }).isSetupRequired,
    ).toBe(false);
  });

  it('validates walk-in form using strict phone and serviceIds schema', () => {
    expect(
      walkInSchema.safeParse({
        customerPhone: '9876543210',
        serviceIds: ['svc_1'],
        date: '2026-12-25',
        startTime: '14:30',
      }).success,
    ).toBe(true);

    expect(
      walkInSchema.safeParse({
        customerPhone: '1234567890',
        serviceIds: ['svc_1'],
        date: '2026-12-25',
        startTime: '14:30',
      }).success,
    ).toBe(false);
  });
});
