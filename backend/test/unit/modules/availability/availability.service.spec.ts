import { Test, TestingModule } from '@nestjs/testing';
import { AvailabilityService } from '../../../../src/modules/salon-admin/availability/availability.service';
import { AvailabilityEngineService } from '../../../../src/modules/salon-admin/availability/availability-engine.service';
import { SlotSqueezePolicy } from '../../../../src/modules/salon-admin/availability/policies/slot-squeeze.policy';
import { StylistStatusEngine } from '../../../../src/modules/salon-admin/staff/engines/stylist-status.engine';
import { PrismaService } from '../../../../src/database/prisma.service';
import { DayOfWeek } from '@prisma/client';
import { DateTime } from 'luxon';
import { BOOKING_POLICY } from '../../../../src/common/constants/booking-policy.constants';

describe('AvailabilityService (Unit Tests)', () => {
  let service: AvailabilityService;
  let prisma: PrismaService;

  const futureDate = DateTime.now().setZone('Asia/Kolkata').plus({ days: 1 });
  const testDateStr = futureDate.toFormat('yyyy-MM-dd');
  const testDayOfWeek = futureDate.toFormat('cccc').toUpperCase() as DayOfWeek;

  const mockSalonId = 'salon-test-123';
  const mockServiceId1 = 'service-haircut-456';
  const mockServiceId2 = 'service-beard-789';
  const mockStylistId1 = 'stylist-rahul-001';
  const mockStylistId2 = 'stylist-priya-002';

  const mockSalon = {
    id: mockSalonId,
    status: 'ACTIVE',
    timezone: 'Asia/Kolkata',
    maxAdvanceDays: 30,
  };

  const mockService1 = {
    id: mockServiceId1,
    salonId: mockSalonId,
    name: 'Haircut',
    durationMinutes: 30,
    price: 350,
    status: 'ACTIVE',
  };

  const mockService2 = {
    id: mockServiceId2,
    salonId: mockSalonId,
    name: 'Beard Trim',
    durationMinutes: 15,
    price: 150,
    status: 'ACTIVE',
  };

  const mockSalonWorkingHours = {
    salonId: mockSalonId,
    dayOfWeek: testDayOfWeek,
    isClosed: false,
    startTime: '10:00',
    endTime: '20:00',
    breakStartTime: '13:00',
    breakEndTime: '14:00',
  };

  const mockStylists = [
    {
      id: mockStylistId1,
      name: 'Rahul',
      salonId: mockSalonId,
      status: 'ACTIVE',
      followsSalonSchedule: true,
      workingHours: [],
    },
    {
      id: mockStylistId2,
      name: 'Priya (Custom Schedule)',
      salonId: mockSalonId,
      status: 'ACTIVE',
      followsSalonSchedule: false,
      workingHours: [
        {
          dayOfWeek: testDayOfWeek,
          isWorking: true,
          startTime: '08:00',
          endTime: '16:00',
          breakStartTime: '12:00',
          breakEndTime: '12:30',
        },
      ],
    },
  ];

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AvailabilityService,
        AvailabilityEngineService,
        SlotSqueezePolicy,
        StylistStatusEngine,
        {
          provide: PrismaService,
          useValue: {
            salon: { findUnique: jest.fn() },
            service: { findMany: jest.fn() },
            salonWorkingHours: { findUnique: jest.fn(), findMany: jest.fn() },
            stylist: { findMany: jest.fn(), count: jest.fn() },
            stylistAbsence: { findMany: jest.fn() },
            appointment: { findMany: jest.fn() },
            salonClosure: { findFirst: jest.fn().mockResolvedValue(null), findMany: jest.fn().mockResolvedValue([]) },
          },
        },
      ],
    }).compile();

    service = module.get<AvailabilityService>(AvailabilityService);
    prisma = module.get<PrismaService>(PrismaService);
    jest.spyOn(prisma.stylistAbsence, 'findMany').mockResolvedValue([]);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should return empty slots if salon is closed on that day and no custom stylists are working', async () => {
    jest.spyOn(prisma.salon, 'findUnique').mockResolvedValue(mockSalon as any);
    jest.spyOn(prisma.service, 'findMany').mockResolvedValue([mockService1] as any);
    jest.spyOn(prisma.salonWorkingHours, 'findUnique').mockResolvedValue({
      salonId: mockSalonId,
      dayOfWeek: DayOfWeek.MONDAY,
      isClosed: true,
      startTime: '10:00',
      endTime: '20:00',
    } as any);
    // Only Rahul who follows salon schedule
    jest.spyOn(prisma.stylist, 'findMany').mockResolvedValue([mockStylists[0]] as any);
    jest.spyOn(prisma.appointment, 'findMany').mockResolvedValue([]);

    const result = await service.getAvailableSlots(mockSalonId, mockService1.id, testDateStr);
    expect(result.availableSlots).toEqual([]);
  });

  it('should exclude salon break (13:00 - 14:00) for salon-schedule stylists', async () => {
    jest.spyOn(prisma.salon, 'findUnique').mockResolvedValue(mockSalon as any);
    jest.spyOn(prisma.service, 'findMany').mockResolvedValue([mockService1] as any);
    jest.spyOn(prisma.salonWorkingHours, 'findUnique').mockResolvedValue(mockSalonWorkingHours as any);
    jest.spyOn(prisma.stylist, 'findMany').mockResolvedValue([mockStylists[0]] as any);
    jest.spyOn(prisma.appointment, 'findMany').mockResolvedValue([]);

    const result = await service.getAvailableSlots(mockSalonId, mockService1.id, testDateStr);
    expect(result.availableSlots.length).toBeGreaterThan(0);

    const slotTimes = result.availableSlots.map((s) => s.startTime);
    expect(slotTimes).toContain('10:00');
    expect(slotTimes).toContain('12:30');
    // 13:00 and 13:30 should not exist because service duration is 30m and break is 13:00-14:00
    expect(slotTimes).not.toContain('13:00');
    expect(slotTimes).not.toContain('13:30');
    expect(slotTimes).toContain('14:00');
  });

  it('should exclude slots overlapping with existing CONFIRMED, CHECKED_IN, or IN_SERVICE appointments', async () => {
    jest.spyOn(prisma.salon, 'findUnique').mockResolvedValue(mockSalon as any);
    jest.spyOn(prisma.service, 'findMany').mockResolvedValue([mockService1] as any);
    jest.spyOn(prisma.salonWorkingHours, 'findUnique').mockResolvedValue(mockSalonWorkingHours as any);
    jest.spyOn(prisma.stylist, 'findMany').mockResolvedValue([mockStylists[0]] as any);

    const apptStart = DateTime.fromISO(testDateStr, { zone: 'Asia/Kolkata' }).set({ hour: 11, minute: 0 }).toJSDate();
    const apptEnd = DateTime.fromISO(testDateStr, { zone: 'Asia/Kolkata' }).set({ hour: 11, minute: 30 }).toJSDate();

    jest.spyOn(prisma.appointment, 'findMany').mockResolvedValue([
      {
        stylistId: mockStylistId1,
        startAt: apptStart,
        endAt: apptEnd,
      } as any,
    ]);

    const result = await service.getAvailableSlots(mockSalonId, mockService1.id, testDateStr);
    const slotTimes = result.availableSlots.map((s) => s.startTime);

    expect(slotTimes).toContain('10:30');
    expect(slotTimes).not.toContain('11:00'); // Blocked by active appointment!
    expect(slotTimes).toContain('11:30');
  });

  it('should handle multi-service duration summation correctly (30m + 15m = 45m)', async () => {
    jest.spyOn(prisma.salon, 'findUnique').mockResolvedValue(mockSalon as any);
    jest.spyOn(prisma.service, 'findMany').mockResolvedValue([mockService1, mockService2] as any);
    jest.spyOn(prisma.salonWorkingHours, 'findUnique').mockResolvedValue(mockSalonWorkingHours as any);
    jest.spyOn(prisma.stylist, 'findMany').mockResolvedValue([mockStylists[0]] as any);
    jest.spyOn(prisma.appointment, 'findMany').mockResolvedValue([]);

    const result = await service.getAvailableSlots(
      mockSalonId,
      [mockService1.id, mockService2.id],
      testDateStr,
    );

    expect(result.serviceDurationMinutes).toBe(45);
    const slot1000 = result.availableSlots.find((s) => s.startTime === '10:00');
    expect(slot1000).toBeDefined();
    expect(slot1000?.endTime).toBe('10:45');

    // With 45m duration and break at 13:00, 12:30 would end at 13:15, so 12:30 must be excluded
    const slotTimes = result.availableSlots.map((s) => s.startTime);
    expect(slotTimes).not.toContain('12:30');
    expect(slotTimes).toContain('12:15'); // 12:15 to 13:00 fits perfectly!
  });

  it('should return empty slots when salon is closed even if custom-schedule stylist is working (Salon Hard Boundary)', async () => {
    jest.spyOn(prisma.salon, 'findUnique').mockResolvedValue(mockSalon as any);
    jest.spyOn(prisma.service, 'findMany').mockResolvedValue([mockService1] as any);
    // Salon closed
    jest.spyOn(prisma.salonWorkingHours, 'findUnique').mockResolvedValue({
      salonId: mockSalonId,
      dayOfWeek: testDayOfWeek,
      isClosed: true,
      startTime: '10:00',
      endTime: '20:00',
    } as any);
    // Priya has custom schedule 08:00 - 16:00
    jest.spyOn(prisma.stylist, 'findMany').mockResolvedValue([mockStylists[1]] as any);
    jest.spyOn(prisma.appointment, 'findMany').mockResolvedValue([]);

    const result = await service.getAvailableSlots(mockSalonId, mockService1.id, testDateStr);
    expect(result.availableSlots.length).toBe(0);
  });

  describe('Dynamic Service-Duration Slot Interval Generation', () => {
    it('30-minute service: generates slots at exact 30-minute intervals (10:00, 10:30, 11:00, 11:30)', async () => {
      jest.spyOn(prisma.salon, 'findUnique').mockResolvedValue(mockSalon as any);
      jest.spyOn(prisma.service, 'findMany').mockResolvedValue([mockService1] as any); // 30m
      jest.spyOn(prisma.salonWorkingHours, 'findUnique').mockResolvedValue(mockSalonWorkingHours as any); // 10:00-20:00, break 13:00-14:00
      jest.spyOn(prisma.stylist, 'findMany').mockResolvedValue([mockStylists[0]] as any);
      jest.spyOn(prisma.appointment, 'findMany').mockResolvedValue([]);

      const result = await service.getAvailableSlots(mockSalonId, mockService1.id, testDateStr);
      expect(result.serviceDurationMinutes).toBe(30);

      const slotTimes = result.availableSlots.map((s) => s.startTime);
      // Morning block before 13:00 break
      expect(slotTimes).toEqual(
        expect.arrayContaining(['10:00', '10:30', '11:00', '11:30', '12:00', '12:30']),
      );
      // Ensure 15m intermediate times are NOT generated
      expect(slotTimes).not.toContain('10:15');
      expect(slotTimes).not.toContain('10:45');
      expect(slotTimes).not.toContain('11:15');
      expect(slotTimes).not.toContain('11:45');
      expect(slotTimes).not.toContain('12:15');
      expect(slotTimes).not.toContain('12:45');
      // Break 13:00 - 14:00 excluded
      expect(slotTimes).not.toContain('13:00');
      expect(slotTimes).not.toContain('13:30');
      // Resumes at 14:00
      expect(slotTimes).toContain('14:00');
      expect(slotTimes).toContain('14:30');
    });

    it('45-minute service: generates slots at exact 45-minute intervals (10:00, 10:45, 11:30, 12:15)', async () => {
      const mock45mService = {
        id: 'service-45m',
        salonId: mockSalonId,
        name: 'Hair Coloring',
        durationMinutes: 45,
        price: '1500.00',
        status: 'ACTIVE',
      };
      jest.spyOn(prisma.salon, 'findUnique').mockResolvedValue(mockSalon as any);
      jest.spyOn(prisma.service, 'findMany').mockResolvedValue([mock45mService] as any);
      jest.spyOn(prisma.salonWorkingHours, 'findUnique').mockResolvedValue(mockSalonWorkingHours as any); // 10:00-20:00, break 13:00-14:00
      jest.spyOn(prisma.stylist, 'findMany').mockResolvedValue([mockStylists[0]] as any);
      jest.spyOn(prisma.appointment, 'findMany').mockResolvedValue([]);

      const result = await service.getAvailableSlots(mockSalonId, mock45mService.id, testDateStr);
      expect(result.serviceDurationMinutes).toBe(45);

      const slotTimes = result.availableSlots.map((s) => s.startTime);
      // Exactly matches the user requirement: 10:00, 10:45, 11:30, 12:15
      expect(slotTimes).toContain('10:00');
      expect(slotTimes).toContain('10:45');
      expect(slotTimes).toContain('11:30');
      expect(slotTimes).toContain('12:15');
      // 12:15 to 13:00 completes at break start; next slot after break is 14:00, then 14:45, 15:30
      expect(slotTimes).toContain('14:00');
      expect(slotTimes).toContain('14:45');
      expect(slotTimes).toContain('15:30');
      // Intermediate arbitrary times NOT present
      expect(slotTimes).not.toContain('10:15');
      expect(slotTimes).not.toContain('10:30');
      expect(slotTimes).not.toContain('11:00');
      expect(slotTimes).not.toContain('12:00');
    });

    it('60-minute service: generates slots at exact 60-minute intervals (10:00, 11:00, 12:00, 14:00)', async () => {
      const mock60mService = {
        id: 'service-60m',
        salonId: mockSalonId,
        name: 'Keratin Treatment',
        durationMinutes: 60,
        price: '3000.00',
        status: 'ACTIVE',
      };
      jest.spyOn(prisma.salon, 'findUnique').mockResolvedValue(mockSalon as any);
      jest.spyOn(prisma.service, 'findMany').mockResolvedValue([mock60mService] as any);
      jest.spyOn(prisma.salonWorkingHours, 'findUnique').mockResolvedValue(mockSalonWorkingHours as any); // 10:00-20:00, break 13:00-14:00
      jest.spyOn(prisma.stylist, 'findMany').mockResolvedValue([mockStylists[0]] as any);
      jest.spyOn(prisma.appointment, 'findMany').mockResolvedValue([]);

      const result = await service.getAvailableSlots(mockSalonId, mock60mService.id, testDateStr);
      expect(result.serviceDurationMinutes).toBe(60);

      const slotTimes = result.availableSlots.map((s) => s.startTime);
      expect(slotTimes).toContain('10:00');
      expect(slotTimes).toContain('11:00');
      expect(slotTimes).toContain('12:00');
      // 12:00 ends at 13:00 (break start); break 13:00-14:00; resume 14:00
      expect(slotTimes).not.toContain('13:00');
      expect(slotTimes).toContain('14:00');
      expect(slotTimes).toContain('15:00');
      expect(slotTimes).toContain('16:00');
      // 30m / 15m intermediate times NOT present
      expect(slotTimes).not.toContain('10:30');
      expect(slotTimes).not.toContain('11:30');
    });
  });

  describe('Diagnostic AvailabilityStatus codes', () => {
    it('should return NO_QUALIFIED_STAFF when no active stylists are qualified for the service', async () => {
      jest.spyOn(prisma.salon, 'findUnique').mockResolvedValue(mockSalon as any);
      jest.spyOn(prisma.service, 'findMany').mockResolvedValue([mockService1] as any);
      jest.spyOn(prisma.salonWorkingHours, 'findUnique').mockResolvedValue(mockSalonWorkingHours as any);
      jest.spyOn(prisma.stylist, 'findMany').mockResolvedValue([]);
      jest.spyOn(prisma.stylist, 'count').mockResolvedValue(0); // zero qualified stylists in salon

      const result = await service.getAvailableSlots(mockSalonId, mockService1.id, testDateStr);
      expect(result.availableSlots).toEqual([]);
      expect(result.status).toBe('NO_QUALIFIED_STAFF');
      expect(result.statusReason).toContain('No active stylists');
    });

    it('should return SALON_CLOSED when salon is closed and all eligible stylists follow salon schedule', async () => {
      jest.spyOn(prisma.salon, 'findUnique').mockResolvedValue(mockSalon as any);
      jest.spyOn(prisma.service, 'findMany').mockResolvedValue([mockService1] as any);
      jest.spyOn(prisma.salonWorkingHours, 'findUnique').mockResolvedValue({
        salonId: mockSalonId,
        dayOfWeek: testDayOfWeek,
        isClosed: true,
        startTime: '10:00',
        endTime: '20:00',
      } as any);
      jest.spyOn(prisma.stylist, 'findMany').mockResolvedValue([mockStylists[0]] as any); // follows salon schedule
      jest.spyOn(prisma.appointment, 'findMany').mockResolvedValue([]);

      const result = await service.getAvailableSlots(mockSalonId, mockService1.id, testDateStr);
      expect(result.availableSlots).toEqual([]);
      expect(result.status).toBe('SALON_CLOSED');
    });

    it('should return PAST_DATE when requested date is in the past', async () => {
      jest.spyOn(prisma.salon, 'findUnique').mockResolvedValue(mockSalon as any);

      const result = await service.getAvailableSlots(mockSalonId, mockService1.id, '2020-01-01');
      expect(result.availableSlots).toEqual([]);
      expect(result.status).toBe('PAST_DATE');
    });

    it('should exclude absent stylists and query with absence filter', async () => {
      jest.spyOn(prisma.salon, 'findUnique').mockResolvedValue(mockSalon as any);
      jest.spyOn(prisma.service, 'findMany').mockResolvedValue([mockService1] as any);
      jest.spyOn(prisma.salonWorkingHours, 'findUnique').mockResolvedValue(mockSalonWorkingHours as any);
      jest.spyOn(prisma.stylist, 'findMany').mockResolvedValue([mockStylists[0]] as any);
      jest.spyOn(prisma.appointment, 'findMany').mockResolvedValue([]);
      const absenceSpy = jest.spyOn(prisma.stylistAbsence, 'findMany').mockResolvedValue([
        { stylistId: mockStylistId1, isPartialDay: false, status: 'ACTIVE' },
      ] as any);

      const result = await service.getAvailableSlots(mockSalonId, mockService1.id, testDateStr);

      expect(absenceSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            salonId: mockSalonId,
            status: 'ACTIVE',
          }),
        }),
      );
      expect(result.availableSlots).toEqual([]);
      expect(result.status).toBe('FULLY_BOOKED');
    });

    it('should enrich qualified stylists with real-time operational status and customerStatusText', async () => {
      jest.spyOn(prisma.salon, 'findUnique').mockResolvedValue(mockSalon as any);
      jest.spyOn(prisma.salonWorkingHours, 'findMany').mockResolvedValue([mockSalonWorkingHours] as any);
      jest.spyOn(prisma.salonClosure, 'findMany').mockResolvedValue([]);
      jest.spyOn(prisma.stylistAbsence, 'findMany').mockResolvedValue([]);
      jest.spyOn(prisma.appointment, 'findMany').mockResolvedValue([]);
      jest.spyOn(prisma.stylist, 'findMany').mockResolvedValue([
        {
          id: mockStylistId1,
          name: 'Rahul Sharma',
          role: 'Hair Specialist',
          status: 'ACTIVE',
          followsSalonSchedule: true,
          workingHours: [],
          services: [{ serviceId: mockServiceId1 }],
        },
      ] as any);

      const result = await service.getQualifiedStylists(mockSalonId, mockService1.id, { targetDate: `${testDateStr}T11:00:00` });
      expect(result).toHaveLength(1);
      expect(result[0].customerStatusText).toBeDefined();
      expect(result[0].customerStatusText).toContain('Available');
      expect(result[0].isAvailableToday).toBe(true);
    });

    it('should respect minLeadTimeMinutes when booking for today at root engine level', async () => {
      const todayIso = DateTime.now().setZone('Asia/Kolkata').toISODate()!;
      jest.spyOn(prisma.salon, 'findUnique').mockResolvedValue(mockSalon as any);
      jest.spyOn(prisma.service, 'findMany').mockResolvedValue([mockService1] as any);
      jest.spyOn(prisma.salonWorkingHours, 'findUnique').mockResolvedValue(mockSalonWorkingHours as any);
      jest.spyOn(prisma.stylist, 'findMany').mockResolvedValue([mockStylists[0]] as any);
      jest.spyOn(prisma.stylistAbsence, 'findMany').mockResolvedValue([]);
      jest.spyOn(prisma.appointment, 'findMany').mockResolvedValue([]);

      const nowInZone = DateTime.now().setZone('Asia/Kolkata');
      const minLeadTime = BOOKING_POLICY.MIN_RESCHEDULE_LEAD_MINUTES; // 120
      const thresholdMinutes = nowInZone.hour * 60 + nowInZone.minute + minLeadTime;

      const result = await service.getAvailableSlots(
        mockSalonId,
        mockService1.id,
        todayIso,
        undefined,
        undefined,
        undefined,
        minLeadTime,
      );

      // Verify that every returned slot has a start time >= now + 120 minutes
      for (const slot of result.availableSlots) {
        const [h, m] = slot.startTime.split(':').map(Number);
        const slotMins = h * 60 + m;
        expect(slotMins).toBeGreaterThanOrEqual(thresholdMinutes);
      }
    });

    it('blocks slots across multiple non-overlapping partial closures on the same date', async () => {
      jest.spyOn(prisma.salon, 'findUnique').mockResolvedValue(mockSalon as any);
      jest.spyOn(prisma.service, 'findMany').mockResolvedValue([mockService1] as any);
      jest.spyOn(prisma.salonWorkingHours, 'findUnique').mockResolvedValue(mockSalonWorkingHours as any);
      jest.spyOn(prisma.salonClosure, 'findMany').mockResolvedValueOnce([
        {
          id: 'pc-1',
          salonId: mockSalonId,
          isPartialDay: true,
          startTime: '11:00',
          endTime: '12:00',
          reason: 'Morning Maintenance',
        },
        {
          id: 'pc-2',
          salonId: mockSalonId,
          isPartialDay: true,
          startTime: '16:00',
          endTime: '17:00',
          reason: 'Evening Meeting',
        },
      ] as any);
      jest.spyOn(prisma.stylist, 'findMany').mockResolvedValue([mockStylists[0]] as any);
      jest.spyOn(prisma.stylistAbsence, 'findMany').mockResolvedValue([]);
      jest.spyOn(prisma.appointment, 'findMany').mockResolvedValue([]);

      const result = await service.getAvailableSlots(mockSalonId, mockService1.id, testDateStr);
      const starts = result.availableSlots.map((s) => s.startTime);

      expect(starts).not.toContain('11:00');
      expect(starts).not.toContain('11:30');
      expect(starts).not.toContain('16:00');
      expect(starts).not.toContain('16:30');
      expect(starts.length).toBeGreaterThan(0);
    });

    it('calculates total duration across multiple services and prevents slots exceeding break or shift boundary', async () => {
      jest.spyOn(prisma.salon, 'findUnique').mockResolvedValue(mockSalon as any);
      jest.spyOn(prisma.service, 'findMany').mockResolvedValue([
        { ...mockService1, durationMinutes: 45 },
        { ...mockService2, durationMinutes: 30 },
        { id: 'svc-3', salonId: mockSalonId, name: 'Threading', durationMinutes: 30, status: 'ACTIVE' },
      ] as any);
      jest.spyOn(prisma.salonWorkingHours, 'findUnique').mockResolvedValue(mockSalonWorkingHours as any);
      jest.spyOn(prisma.salonClosure, 'findMany').mockResolvedValue([]);
      jest.spyOn(prisma.stylist, 'findMany').mockResolvedValue([mockStylists[0]] as any);
      jest.spyOn(prisma.stylistAbsence, 'findMany').mockResolvedValue([]);
      jest.spyOn(prisma.appointment, 'findMany').mockResolvedValue([]);

      const result = await service.getAvailableSlots(
        mockSalonId,
        [mockService1.id, mockService2.id, 'svc-3'],
        testDateStr,
      );

      expect(result.serviceDurationMinutes).toBe(105);
      const starts = result.availableSlots.map((s) => s.startTime);
      // 10:00..13:00 (180m before 13:00 break) fits 10:00..11:45, NOT 11:45..13:30
      expect(starts).toContain('10:00');
      expect(starts).not.toContain('11:45');
      // 14:00..20:00 fits 14:00, 15:45, 17:30 (19:15 closes before 20:00)
      expect(starts).toContain('14:00');
      expect(starts).toContain('15:45');
      expect(starts).toContain('17:30');
    });

    it('excludes the rescheduled stylist original time slot while keeping another free stylist eligible at that time', async () => {
      jest.spyOn(prisma.salon, 'findUnique').mockResolvedValue(mockSalon as any);
      jest.spyOn(prisma.service, 'findMany').mockResolvedValue([mockService1] as any);
      jest.spyOn(prisma.salonWorkingHours, 'findUnique').mockResolvedValue(mockSalonWorkingHours as any);
      jest.spyOn(prisma.salonClosure, 'findMany').mockResolvedValue([]);
      jest.spyOn(prisma.stylist, 'findMany').mockResolvedValue(mockStylists as any);
      jest.spyOn(prisma.stylistAbsence, 'findMany').mockResolvedValue([]);
      jest.spyOn(prisma.appointment, 'findMany').mockResolvedValue([]);
      const excludedStart = DateTime.fromISO(`${testDateStr}T10:30:00`, { zone: 'Asia/Kolkata' }).toJSDate();
      (prisma.appointment as any).findUnique = jest.fn().mockResolvedValue({
        startAt: excludedStart,
        appointmentDate: new Date(`${testDateStr}T00:00:00.000Z`),
        stylistId: mockStylistId1,
      });

      const result = await service.getAvailableSlots(
        mockSalonId,
        mockService1.id,
        testDateStr,
        undefined,
        'appt-resched-1',
      );

      const slot1030 = result.availableSlots.find((s) => s.startTime === '10:30');
      expect(slot1030).toBeDefined();
      expect(slot1030?.eligibleStaffIds).not.toContain(mockStylistId1);
      expect(slot1030?.eligibleStaffIds).toContain(mockStylistId2);
    });
  });
});
