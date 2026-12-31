import { describe, expect, it } from 'vitest';
import {
  applyLeaveSchema,
  breakFormSchema,
  stylistDetailInsightsSchema,
  stylistFormSchema,
} from '@/features/stylists/schemas';
import {
  build15MinTimeOptions,
  buildLeaveCalendarGrid,
  canCancelOrExtendLeave,
  computeLeaveStats,
  evaluateClosureImpactForLeave,
  evaluateTeamCoverageImpact,
  findOverlappingBreak,
  findOverlappingLeave,
  resolveLeaveTemporalState,
  validateBreakAgainstSalonHours,
  validateLeaveBoundariesClient,
  validatePartialLeaveShiftBounds,
} from '@/features/stylists/utils/break-and-leave-helpers';
import {
  buildSalonClosureCalendarGrid,
  computeSalonTimingSummary,
  filterBookingsImpactedByClosure,
  formatClosureBookingServicesSummary,
  validateSalonClosureInput,
} from '@/features/stylists/utils/salon-closure-helpers';
import {
  computeStylistScheduleOverview,
  computeStylistsKpis,
  filterStylists,
} from '@/features/stylists/utils/schedule-summary';
import {
  addServiceIdsBatch,
  buildStylistCategoryOptions,
  filterStylistPickerServices,
  removeServiceIdsBatch,
} from '@/features/stylists/utils/service-picker-helpers';
import type { ServiceRecord } from '@/features/services/types';
import type {
  SalonDayWorkingHour,
  StylistProfileRecord,
} from '@/features/stylists/types';

describe('stylists validation, schedule summaries, and leave/break guards', () => {
  it('validates stylist profiles, 15-min breaks, and partial leave time ranges', () => {
    expect(
      stylistFormSchema.safeParse({
        name: 'Rohan Sharma',
        phone: '9876543210',
        email: 'rohan@salon.in',
        followsSalonSchedule: true,
      }).success,
    ).toBe(true);

    expect(
      stylistFormSchema.safeParse({
        name: 'Rohan Sharma',
        phone: '12345',
      }).success,
    ).toBe(false);

    expect(
      breakFormSchema.safeParse({
        title: 'Lunch Break',
        startTime: '13:30',
        endTime: '14:30',
        days: ['MONDAY', 'TUESDAY'],
      }).success,
    ).toBe(true);

    // Non-15-minute duration rejected
    expect(
      breakFormSchema.safeParse({
        title: 'Bad Break',
        startTime: '13:00',
        endTime: '13:10',
        days: ['MONDAY'],
      }).success,
    ).toBe(false);

    expect(
      applyLeaveSchema.safeParse({
        startDate: '2026-12-28',
        endDate: '2026-12-28',
        isPartialDay: true,
        startTime: '14:00',
        endTime: '17:00',
        leaveType: 'CASUAL_LEAVE',
      }).success,
    ).toBe(true);
  });

  it('respects salon closed day boundary and detects active leaves cleanly', () => {
    const salonHours: SalonDayWorkingHour[] = [
      { dayOfWeek: 'MONDAY', isClosed: false, startTime: '09:00', endTime: '21:00' },
      { dayOfWeek: 'TUESDAY', isClosed: true, startTime: '09:00', endTime: '21:00' },
      { dayOfWeek: 'WEDNESDAY', isClosed: false, startTime: '09:00', endTime: '21:00' },
      { dayOfWeek: 'THURSDAY', isClosed: false, startTime: '09:00', endTime: '21:00' },
      { dayOfWeek: 'FRIDAY', isClosed: false, startTime: '09:00', endTime: '21:00' },
      { dayOfWeek: 'SATURDAY', isClosed: false, startTime: '09:00', endTime: '21:00' },
      { dayOfWeek: 'SUNDAY', isClosed: false, startTime: '09:00', endTime: '21:00' },
    ];

    const stylistA: StylistProfileRecord = {
      id: 'st-1',
      name: 'Vishnu',
      phone: '+919876543210',
      email: null,
      bio: 'Senior Stylist',
      profileImageUrl: null,
      status: 'ACTIVE',
      followsSalonSchedule: true,
      operationalStatus: 'ACTIVE',
      statusLabel: 'Active',
      assignedServiceIds: ['sv-1'],
      workingHours: [],
      breaks: [],
      absences: [],
    };

    const stylistB: StylistProfileRecord = {
      ...stylistA,
      id: 'st-2',
      name: 'Aman Verma',
      assignedServiceIds: [],
      absences: [
        {
          id: 'lv-1',
          stylistId: 'st-2',
          startDate: '2026-12-26',
          endDate: '2026-12-27',
          isPartialDay: false,
          leaveType: 'SICK_LEAVE',
          reason: 'Fever',
          status: 'ACTIVE',
        },
      ],
    };

    // Saturday Dec 26 2026
    const saturday = new Date(2026, 11, 26, 11, 0, 0);
    const ovA = computeStylistScheduleOverview(stylistA, salonHours, saturday);
    expect(ovA.workingDaysCount).toBe(6);
    expect(ovA.isWorkingToday).toBe(true);
    expect(ovA.dayPills[1].salonIsClosed).toBe(true);
    expect(ovA.dayPills[1].isWorking).toBe(false);

    const kpis = computeStylistsKpis([stylistA, stylistB], salonHours, saturday);
    expect(kpis).toEqual({
      total: 2,
      active: 2,
      workingToday: 1,
      busyOrBreak: 0,
      onLeaveToday: 1,
      noServices: 1,
    });

    expect(
      filterStylists([stylistA, stylistB], '', 'NO_SERVICES', salonHours, new Map(), saturday).map(
        (s) => s.id,
      ),
    ).toEqual(['st-2']);
  });

  it('catches overlapping breaks and leave starts on off/closed days', () => {
    const overlap = findOverlappingBreak(
      { startTime: '13:45', endTime: '14:45', days: ['MONDAY'] },
      [
        {
          id: 'brk-1',
          title: 'Lunch',
          startTime: '13:30',
          endTime: '14:30',
          days: ['MONDAY', 'WEDNESDAY'],
        },
      ],
    );
    expect(overlap?.id).toBe('brk-1');

    // Dec 29 2026 is Tuesday: single-day leave on closed day is blocked
    const err = validateLeaveBoundariesClient('2026-12-29', '2026-12-29', [
      {
        dayOfWeek: 'TUESDAY',
        isWorking: false,
        isCustomized: false,
        startTime: '09:00',
        endTime: '21:00',
        salonIsClosed: true,
      },
    ]);
    expect(err).toContain('Tuesday');

    // Long multi-day leave starting Mon (closed) and ending Tue (closed) is allowed when working days fall inside
    const longErr = validateLeaveBoundariesClient('2026-12-28', '2027-01-05', [
      {
        dayOfWeek: 'MONDAY',
        isWorking: false,
        isCustomized: false,
        startTime: '09:00',
        endTime: '21:00',
        salonIsClosed: true,
      },
      {
        dayOfWeek: 'TUESDAY',
        isWorking: false,
        isCustomized: false,
        startTime: '09:00',
        endTime: '21:00',
        salonIsClosed: true,
      },
      {
        dayOfWeek: 'WEDNESDAY',
        isWorking: true,
        isCustomized: false,
        startTime: '09:00',
        endTime: '21:00',
        salonIsClosed: false,
      },
    ]);
    expect(longErr).toBeNull();
  });

  it('builds month calendar cells distinguishing Working, Salon Closed, Leave, and Holidays', () => {
    // December 2026 (month index 11): Dec 1 is Tuesday -> 1 leading Monday blank cell
    const cells = buildLeaveCalendarGrid(2026, 11, {
      stylistHours: [
        {
          dayOfWeek: 'WEDNESDAY',
          isWorking: false,
          isCustomized: true,
          startTime: '09:00',
          endTime: '21:00',
        },
      ],
      salonHours: [
        { dayOfWeek: 'TUESDAY', isClosed: true, startTime: '09:00', endTime: '21:00' },
      ],
      leaves: [
        {
          id: 'lv-1',
          stylistId: 'st-1',
          startDate: '2026-12-26',
          endDate: '2026-12-26',
          isPartialDay: false,
          leaveType: 'SICK_LEAVE',
          reason: 'Sick',
          status: 'ACTIVE',
        },
        {
          id: 'lv-2',
          stylistId: 'st-1',
          startDate: '2026-12-28',
          endDate: '2026-12-28',
          isPartialDay: true,
          startTime: '14:00',
          endTime: '17:00',
          leaveType: 'CASUAL_LEAVE',
          status: 'ACTIVE',
        },
      ],
      closures: [
        {
          id: 'cl-1',
          closureType: 'HOLIDAY',
          startDate: '2026-12-25',
          endDate: '2026-12-25',
          isPartialDay: false,
          reason: 'Christmas',
        },
      ],
      todayIso: '2026-12-26',
    });

    const cellFor = (iso: string) => cells.find((c) => c.isoDate === iso)!;
    expect(cells[0].isoDate).toBeNull(); // Monday blank before Dec 1 (Tuesday)
    expect(cellFor('2026-12-29').status).toBe('SALON_CLOSED');
    expect(cellFor('2026-12-30').status).toBe('WEEKLY_OFF');
    expect(cellFor('2026-12-25').status).toBe('HOLIDAY_CLOSURE');
    expect(cellFor('2026-12-26').status).toBe('ON_LEAVE');
    expect(cellFor('2026-12-26').isToday).toBe(true);
    expect(cellFor('2026-12-28').status).toBe('PARTIAL_LEAVE');
    expect(cellFor('2026-12-24').status).toBe('WORKING');
  });

  it('tracks multiple partial leaves per day, temporal states, overlaps, shift bounds, and team coverage', () => {
    expect(
      resolveLeaveTemporalState(
        {
          id: 'l-past',
          stylistId: 's1',
          startDate: '2026-12-20',
          endDate: '2026-12-20',
          isPartialDay: false,
          leaveType: 'CASUAL_LEAVE',
          status: 'ACTIVE',
        },
        '2026-12-26',
      ),
    ).toBe('COMPLETED');

    const pastPerm = canCancelOrExtendLeave(
      {
        id: 'l-past',
        stylistId: 's1',
        startDate: '2026-12-20',
        endDate: '2026-12-21',
        isPartialDay: false,
        leaveType: 'CASUAL_LEAVE',
        status: 'ACTIVE',
      },
      '2026-12-26',
    );
    expect(pastPerm.canCancel).toBe(false);
    expect(pastPerm.canExtend).toBe(false);

    const upcomingPerm = canCancelOrExtendLeave(
      {
        id: 'l-up',
        stylistId: 's1',
        startDate: '2026-12-28',
        endDate: '2026-12-29',
        isPartialDay: false,
        leaveType: 'CASUAL_LEAVE',
        status: 'ACTIVE',
      },
      '2026-12-26',
    );
    expect(upcomingPerm.temporalState).toBe('UPCOMING');
    expect(upcomingPerm.canCancel).toBe(true);
    expect(upcomingPerm.canExtend).toBe(true);

    // Multiple non-overlapping partial leaves on same date
    const existing = [
      {
        id: 'p1',
        stylistId: 's1',
        startDate: '2026-12-28',
        endDate: '2026-12-28',
        isPartialDay: true,
        startTime: '10:00',
        endTime: '12:00',
        leaveType: 'CASUAL_LEAVE' as const,
        status: 'ACTIVE',
      },
      {
        id: 'p2',
        stylistId: 's1',
        startDate: '2026-12-28',
        endDate: '2026-12-28',
        isPartialDay: true,
        startTime: '15:00',
        endTime: '17:00',
        leaveType: 'SICK_LEAVE' as const,
        status: 'ACTIVE',
      },
    ];

    expect(
      findOverlappingLeave(
        {
          startDate: '2026-12-28',
          endDate: '2026-12-28',
          isPartialDay: true,
          startTime: '11:00',
          endTime: '13:00',
        },
        existing,
      )?.id,
    ).toBe('p1');

    expect(
      findOverlappingLeave(
        {
          startDate: '2026-12-28',
          endDate: '2026-12-28',
          isPartialDay: true,
          startTime: '12:00',
          endTime: '14:00',
        },
        existing,
      ),
    ).toBeNull();

    const multiPartialGrid = buildLeaveCalendarGrid(2026, 11, {
      stylistHours: [],
      salonHours: [],
      leaves: existing,
      closures: [],
      todayIso: '2026-12-26',
    });
    const dec28 = multiPartialGrid.find((c) => c.isoDate === '2026-12-28')!;
    expect(dec28.leaveRecords.length).toBe(2);

    // Partial bounds outside shift rejected
    expect(
      validatePartialLeaveShiftBounds('2026-12-28', '2026-12-28', '08:00', '10:00', [
        {
          dayOfWeek: 'MONDAY',
          isWorking: true,
          isCustomized: false,
          startTime: '09:00',
          endTime: '19:00',
        },
      ]),
    ).toContain('9:00 AM');

    // Closure evaluation blocks single-day closure and notes skipped holiday in range
    const closureSingle = evaluateClosureImpactForLeave('2026-12-25', '2026-12-25', [
      {
        id: 'c1',
        closureType: 'HOLIDAY',
        startDate: '2026-12-25',
        endDate: '2026-12-25',
        isPartialDay: false,
        reason: 'Christmas',
      },
    ]);
    expect(closureSingle.blockedBySingleClosure?.id).toBe('c1');

    const stats = computeLeaveStats(existing, 2026, 11, '2026-12-26');
    expect(stats.upcomingCount).toBe(2);
    expect(stats.monthDays).toBe(1);

    // Team coverage warns when 0 peers cover an assigned service
    const coverage = evaluateTeamCoverageImpact({
      stylist: {
        id: 's1',
        name: 'Aman',
        phone: null,
        email: null,
        bio: null,
        profileImageUrl: null,
        status: 'ACTIVE',
        followsSalonSchedule: true,
        operationalStatus: 'ACTIVE',
        statusLabel: 'Active',
        assignedServiceIds: ['sv-hair', 'sv-spa'],
        workingHours: [],
        breaks: [],
        absences: [],
      },
      allStylists: [
        {
          id: 's1',
          name: 'Aman',
          phone: null,
          email: null,
          bio: null,
          profileImageUrl: null,
          status: 'ACTIVE',
          followsSalonSchedule: true,
          operationalStatus: 'ACTIVE',
          statusLabel: 'Active',
          assignedServiceIds: ['sv-hair', 'sv-spa'],
          workingHours: [],
          breaks: [],
          absences: [],
        },
        {
          id: 's2',
          name: 'Rohan',
          phone: null,
          email: null,
          bio: null,
          profileImageUrl: null,
          status: 'ACTIVE',
          followsSalonSchedule: true,
          operationalStatus: 'ACTIVE',
          statusLabel: 'Active',
          assignedServiceIds: ['sv-hair'],
          workingHours: [],
          breaks: [],
          absences: [],
        },
      ],
      salonHours: [
        { dayOfWeek: 'MONDAY', isClosed: false, startTime: '09:00', endTime: '21:00' },
      ],
      startDate: '2026-12-28',
      endDate: '2026-12-28',
      serviceNameMap: new Map([
        ['sv-hair', 'Haircut'],
        ['sv-spa', 'Moroccan Spa'],
      ]),
    });
    expect(coverage.riskLevel).toBe('LOW');
    expect(coverage.uncoveredServices).toEqual(['Moroccan Spa']);
  });

  it('builds salon holiday & closure calendar grid and validates store closure rules', () => {
    const salonHours: SalonDayWorkingHour[] = [
      { dayOfWeek: 'MONDAY', isClosed: false, startTime: '09:00', endTime: '20:00' },
      { dayOfWeek: 'TUESDAY', isClosed: true, startTime: '09:00', endTime: '20:00' },
      { dayOfWeek: 'WEDNESDAY', isClosed: false, startTime: '09:00', endTime: '20:00' },
      { dayOfWeek: 'THURSDAY', isClosed: false, startTime: '09:00', endTime: '20:00' },
      { dayOfWeek: 'FRIDAY', isClosed: false, startTime: '09:00', endTime: '20:00' },
      { dayOfWeek: 'SATURDAY', isClosed: false, startTime: '09:00', endTime: '20:00' },
      { dayOfWeek: 'SUNDAY', isClosed: false, startTime: '09:00', endTime: '20:00' },
    ];

    const summary = computeSalonTimingSummary(
      salonHours,
      [
        {
          id: 'b1',
          title: 'Lunch',
          startTime: '13:30',
          endTime: '14:30',
          days: ['MONDAY'],
        },
      ],
      '2026-12-26',
    );
    expect(summary.openDaysCount).toBe(6);
    expect(summary.todayStatusText).toContain('9 AM – 8 PM');

    const grid = buildSalonClosureCalendarGrid(2026, 11, {
      salonHours,
      closures: [
        {
          id: 'cl-full',
          closureType: 'HOLIDAY',
          startDate: '2026-12-27',
          endDate: '2026-12-27',
          isPartialDay: false,
          reason: 'Annual Maintenance',
        },
        {
          id: 'cl-half',
          closureType: 'EMERGENCY_CLOSURE',
          startDate: '2026-12-28',
          endDate: '2026-12-28',
          isPartialDay: true,
          startTime: '16:00',
          endTime: '20:00',
          reason: 'Early Close',
        },
      ],
      festivals: [
        {
          date: '2026-12-31',
          name: 'New Year Eve',
          isPast: false,
          isClosed: false,
          isSalonWeeklyOff: false,
          canClose: true,
        },
      ],
      staffLeaves: [
        {
          id: 'sl-1',
          stylistId: 'st-1',
          stylistName: 'Aman',
          startDate: '2026-12-28',
          endDate: '2026-12-28',
          isPartialDay: false,
          leaveType: 'CASUAL_LEAVE',
          status: 'ACTIVE',
        },
      ],
      todayIso: '2026-12-26',
    });

    const cell = (iso: string) => grid.find((c) => c.isoDate === iso)!;
    expect(cell('2026-12-29').status).toBe('WEEKLY_OFF');
    expect(cell('2026-12-27').status).toBe('FULL_CLOSURE');
    expect(cell('2026-12-28').status).toBe('PARTIAL_CLOSURE');
    expect(cell('2026-12-28').staffLeaves.length).toBe(1);
    expect(cell('2026-12-31').status).toBe('FESTIVAL_OPEN');

    // Weekly off day single closure rejected
    expect(
      validateSalonClosureInput({
        startDate: '2026-12-29',
        endDate: '2026-12-29',
        isPartialDay: false,
        startTime: '14:00',
        endTime: '18:00',
        closures: [],
        salonHours,
        todayIso: '2026-12-26',
      }),
    ).toContain('Tuesday');

    // Partial closure outside salon hours rejected
    expect(
      validateSalonClosureInput({
        startDate: '2026-12-30',
        endDate: '2026-12-30',
        isPartialDay: true,
        startTime: '18:00',
        endTime: '22:00',
        closures: [],
        salonHours,
        todayIso: '2026-12-26',
      }),
    ).toContain('8 PM');
  });

  it('validates backend stylist insights response cleanly with Zod', () => {
    const parsed = stylistDetailInsightsSchema.safeParse({
      completedBookings: 2,
      upcomingBookings: 1,
      revenue: 550,
      topServices: [{ name: 'Hair Cut', bookings: 2, revenue: 400 }],
      nextBookings: [
        {
          id: 'appt-1',
          clientName: 'Trilok Shivhare',
          serviceName: '2× Hair Cut',
          startAt: '2026-12-27T09:45:00.000Z',
          status: 'SEATED_IN_CHAIR',
          price: 400,
        },
      ],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.nextBookings[0].clientName).toBe('Trilok Shivhare');
    }
  });

  it('validates salon store breaks stay inside open day hours and never land on closed days', () => {
    const salonHours: SalonDayWorkingHour[] = [
      { dayOfWeek: 'MONDAY', isClosed: false, startTime: '09:00', endTime: '21:00' },
      { dayOfWeek: 'TUESDAY', isClosed: true, startTime: '09:00', endTime: '21:00' },
      { dayOfWeek: 'WEDNESDAY', isClosed: false, startTime: '10:00', endTime: '19:00' },
    ];

    expect(
      validateBreakAgainstSalonHours(
        { startTime: '13:30', endTime: '14:30', days: ['MONDAY', 'WEDNESDAY'] },
        salonHours,
      ),
    ).toBeNull();

    expect(
      validateBreakAgainstSalonHours(
        { startTime: '13:30', endTime: '14:30', days: ['MONDAY', 'TUESDAY'] },
        salonHours,
      ),
    ).toContain('Tuesday');

    expect(
      validateBreakAgainstSalonHours(
        { startTime: '19:00', endTime: '20:00', days: ['WEDNESDAY'] },
        salonHours,
      ),
    ).toContain('Wednesday');
  });

  it('filters impacted bookings using canonical statuses and full partial-day interval overlap', () => {
    const startDt = new Date(2026, 11, 27, 13, 30, 0);
    const endDt = new Date(2026, 11, 27, 14, 30, 0);
    const lateStart = new Date(2026, 11, 27, 19, 30, 0);
    const lateEnd = new Date(2026, 11, 27, 20, 0, 0);

    const makeBooking = (
      id: string,
      status: string,
      s: Date,
      e: Date,
      serviceNames: string[],
    ) =>
      ({
        id,
        status,
        startAt: s.toISOString(),
        endAt: e.toISOString(),
        totalDurationMinutes: 60,
        services: serviceNames.map((name, idx) => ({
          id: `${id}-s-${idx}`,
          serviceId: `svc-${idx}`,
          name,
          durationMinutes: 30,
          price: 200,
          orderIndex: idx,
        })),
      }) as Parameters<typeof filterBookingsImpactedByClosure>[0][number];

    const bookings = [
      makeBooking('b-booked-overlap', 'BOOKED', startDt, endDt, ['Hair Cut', 'Hair Cut']),
      makeBooking('b-pending-late', 'PENDING_ACCEPTANCE', lateStart, lateEnd, ['Beard Trim']),
      makeBooking('b-cancelled', 'CANCELLED', startDt, endDt, []),
    ];

    // Full-day closure catches BOOKED and PENDING_ACCEPTANCE, ignores CANCELLED
    const fullImpacted = filterBookingsImpactedByClosure(bookings, {
      isPartialDay: false,
      startTime: '14:00',
      endTime: '19:00',
    });
    expect(fullImpacted.map((b) => b.id)).toEqual([
      'b-booked-overlap',
      'b-pending-late',
    ]);

    // Partial closure 14:00-19:00 still catches 13:30-14:30 overlapping booking
    const partialImpacted = filterBookingsImpactedByClosure(bookings, {
      isPartialDay: true,
      startTime: '14:00',
      endTime: '19:00',
    });
    expect(partialImpacted.map((b) => b.id)).toEqual(['b-booked-overlap']);
    expect(formatClosureBookingServicesSummary(partialImpacted[0])).toBe(
      '2× Hair Cut',
    );

    // Same-day past partial hours guard
    expect(
      validateSalonClosureInput({
        startDate: '2026-12-27',
        endDate: '2026-12-27',
        isPartialDay: true,
        startTime: '10:00',
        endTime: '12:00',
        closures: [],
        salonHours: [
          { dayOfWeek: 'SUNDAY', isClosed: false, startTime: '09:00', endTime: '21:00' },
        ],
        todayIso: '2026-12-27',
        nowMinutes: 14 * 60 + 50,
      }),
    ).toContain('already passed');
  });

  it('groups stylist picker services by category, filters by gender/search, and toggles subsets cleanly', () => {
    const sampleServices: ServiceRecord[] = [
      {
        id: 'sv-1',
        name: 'Classic Fade Haircut',
        description: null,
        price: 250,
        durationMinutes: 30,
        category: 'Haircut & Styling',
        categoryId: 'cat-1',
        categoryIcon: '💇',
        targetGender: 'MALE',
        status: 'ACTIVE',
        stylists: [],
        stylistsCount: 1,
      },
      {
        id: 'sv-2',
        name: 'Women Layer Cut',
        description: null,
        price: 650,
        durationMinutes: 45,
        category: 'Haircut & Styling',
        categoryId: 'cat-1',
        categoryIcon: '💇',
        targetGender: 'FEMALE',
        status: 'ACTIVE',
        stylists: [],
        stylistsCount: 1,
      },
      {
        id: 'sv-3',
        name: 'Royal Hot Towel Shave',
        description: null,
        price: 250,
        durationMinutes: 30,
        category: 'Beard & Shave',
        categoryId: 'cat-2',
        categoryIcon: '🧔',
        targetGender: 'MALE',
        status: 'ACTIVE',
        stylists: [],
        stylistsCount: 1,
      },
    ];

    // Build unique category options + filter to Men under Haircut & Styling
    const options = buildStylistCategoryOptions(sampleServices);
    expect(options).toEqual([
      { key: 'haircut & styling', name: 'Haircut & Styling', icon: '💇', count: 2 },
      { key: 'beard & shave', name: 'Beard & Shave', icon: '🧔', count: 1 },
    ]);

    const menHaircuts = filterStylistPickerServices(
      sampleServices,
      'Haircut & Styling',
      'MALE',
      '',
    );
    expect(menHaircuts.map((s) => s.id)).toEqual(['sv-1']);

    const menAllCats = filterStylistPickerServices(
      sampleServices,
      'ALL',
      'MALE',
      '',
    );
    expect(menAllCats.map((s) => s.id)).toEqual(['sv-1', 'sv-3']);

    // Selecting Men subset adds missing Men services while preserving Women selection (sv-2)
    const afterSelectMen = addServiceIdsBatch(['sv-1', 'sv-2'], ['sv-1', 'sv-3']);
    expect(afterSelectMen).toEqual(['sv-1', 'sv-2', 'sv-3']);

    // Deselecting Men subset removes ONLY Men services, keeping Women selection (sv-2) intact
    const afterUnselectMen = removeServiceIdsBatch(afterSelectMen, ['sv-1', 'sv-3']);
    expect(afterUnselectMen).toEqual(['sv-2']);

    // Search narrows across service names cleanly
    const searchRes = filterStylistPickerServices(
      sampleServices,
      'ALL',
      'ALL',
      'towel',
    );
    expect(searchRes.map((s) => s.id)).toEqual(['sv-3']);
  });

  it('summarizes recurring weekly off days concisely on stylist cards', () => {
    const salonHours = [
      { dayOfWeek: 'MONDAY' as const, isClosed: true, startTime: '09:00', endTime: '21:00' },
      { dayOfWeek: 'TUESDAY' as const, isClosed: false, startTime: '09:00', endTime: '21:00' },
      { dayOfWeek: 'WEDNESDAY' as const, isClosed: false, startTime: '09:00', endTime: '21:00' },
      { dayOfWeek: 'THURSDAY' as const, isClosed: false, startTime: '09:00', endTime: '21:00' },
      { dayOfWeek: 'FRIDAY' as const, isClosed: false, startTime: '09:00', endTime: '21:00' },
      { dayOfWeek: 'SATURDAY' as const, isClosed: false, startTime: '09:00', endTime: '21:00' },
      { dayOfWeek: 'SUNDAY' as const, isClosed: false, startTime: '09:00', endTime: '21:00' },
    ];

    const baseStylist: StylistProfileRecord = {
      id: 'st-off',
      name: 'Rohan',
      phone: '9876543210',
      email: null,
      bio: null,
      profileImageUrl: null,
      status: 'ACTIVE',
      followsSalonSchedule: true,
      operationalStatus: 'ACTIVE',
      statusLabel: 'Active',
      assignedServiceIds: ['sv-1'],
      workingHours: [],
      breaks: [],
      absences: [],
    };

    const oneDayOff = computeStylistScheduleOverview(baseStylist, salonHours);
    expect(oneDayOff.weeklyOffLabel).toBe('Off every Monday');
    expect(oneDayOff.hasPersonalWeeklyOff).toBe(false);

    const customMultiOff = computeStylistScheduleOverview(
      {
        ...baseStylist,
        followsSalonSchedule: false,
        workingHours: [
          {
            dayOfWeek: 'WEDNESDAY',
            isWorking: false,
            isCustomized: true,
            startTime: '09:00',
            endTime: '21:00',
          },
        ],
      },
      salonHours,
    );
    expect(customMultiOff.weeklyOffLabel).toBe('Weekly off: Mon, Wed');
    expect(customMultiOff.hasPersonalWeeklyOff).toBe(true);
  });

  it('builds 15-minute schedule time options up to 11:50 PM cleanly', () => {
    const options = build15MinTimeOptions(6, 23);
    expect(options[0].value).toBe('06:00');
    expect(options.some((o) => o.value === '23:15')).toBe(true);
    expect(options.some((o) => o.value === '23:45')).toBe(true);
    expect(options[options.length - 1]).toEqual({
      value: '23:50',
      label: '11:50 PM',
    });
  });
});
