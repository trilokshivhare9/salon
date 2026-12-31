import { describe, expect, it, vi } from 'vitest';
import { resolveBookingDateRange } from '@/features/bookings/utils/date-presets';
import {
  bookingMatchesNeedsAction,
  canChangeStylist,
  canRescheduleBooking,
  filterBookings,
  formatProposalCountdown,
  getNeedsActionBadgeSummary,
  isUrgentAttentionBooking,
  resolveNextActionClock,
  selectUrgentAttentionBookings,
  sortBookingsForDesk,
  summarizeUpcomingBookings,
} from '@/features/bookings/utils/booking-filters';
import { getCutoffBypassAction } from '@/features/desk/utils/appointment-actions';
import { normalizeAppointmentRecord } from '@/features/bookings/utils/normalize-appointment';
import { classifyCustomerStrike } from '@/features/bookings/utils/strike-helpers';
import {
  classifyLoyaltyTier,
  computeDirectorySegmentCounts,
  computeSalonStatsFromHistory,
  computeTopServiceBreakdown,
  filterAndSortClientDirectory,
  getNextLoyaltyMilestone,
} from '@/features/bookings/utils/client-loyalty';
import { ENDPOINTS } from '@/config/endpoints';
import {
  availabilityQuerySchema,
  customerDetailSchema,
  customerListPayloadSchema,
  customerNotesSchema,
  customerStrikesSchema,
} from '@/features/bookings/schemas';
import {
  enrichSalonCustomer,
  prepareSalonCustomerDetail,
} from '@/features/bookings/data/client-crm-showcase';

describe('resolveBookingDateRange', () => {
  const fixedNow = new Date(2026, 11, 25, 14, 0, 0);

  it('resolves day, tomorrow, next7d, and past7d accurately', () => {
    expect(resolveBookingDateRange('day', '', '', fixedNow)).toEqual({
      startDate: '2026-12-25',
      endDate: '2026-12-25',
    });
    expect(resolveBookingDateRange('day', '2026-12-29', '', fixedNow)).toEqual({
      startDate: '2026-12-29',
      endDate: '2026-12-29',
    });
    expect(resolveBookingDateRange('tomorrow', '', '', fixedNow)).toEqual({
      startDate: '2026-12-26',
      endDate: '2026-12-26',
    });
    expect(resolveBookingDateRange('next7d', '', '', fixedNow)).toEqual({
      startDate: '2026-12-25',
      endDate: '2026-12-31',
    });
    expect(resolveBookingDateRange('past7d', '', '', fixedNow)).toEqual({
      startDate: '2026-12-19',
      endDate: '2026-12-25',
    });
  });

  it('clamps custom endDate if earlier than custom startDate', () => {
    expect(
      resolveBookingDateRange('custom', '2026-12-28', '2026-12-25', fixedNow),
    ).toEqual({
      startDate: '2026-12-28',
      endDate: '2026-12-28',
    });
  });
});

describe('bookings normalization & filters', () => {
  it('normalizes raw GET /appointments payload cleanly', () => {
    const normalized = normalizeAppointmentRecord({
      id: 'appt-1',
      appointmentNumber: 'BK-901',
      status: 'PENDING_RESCHEDULE',
      source: 'WHATSAPP',
      startAt: '2026-12-26T06:30:00.000Z',
      endAt: '2026-12-26T07:15:00.000Z',
      expiresAt: '2026-12-26T05:30:00.000Z',
      user: { id: 'u1', name: 'Aarav', phone: '+919876543210' },
      stylist: { id: 'st1', name: 'Rohan' },
      services: [
        {
          id: 'as-1',
          serviceId: 'sv1',
          serviceNameSnapshot: 'Haircut',
          durationMinutes: 45,
          price: 350,
        },
      ],
    });

    expect(normalized.customer.name).toBe('Aarav');
    expect(normalized.services[0].name).toBe('Haircut');
    expect(normalized.totalDurationMinutes).toBe(45);
    expect(normalized.totalPrice).toBe(350);
  });

  it('filters by query and status bucket', () => {
    const item = normalizeAppointmentRecord({
      id: 'appt-2',
      appointmentNumber: 'BK-902',
      status: 'PENDING_RESCHEDULE',
      startAt: '2026-12-26T06:30:00.000Z',
      endAt: '2026-12-26T07:00:00.000Z',
      user: { id: 'u2', name: 'Meera Kapoor', phone: '+919999001122' },
      stylist: { id: 'st2', name: 'Vishnu' },
      service: { id: 'sv2', name: 'Hair Spa', durationMinutes: 30, price: 700 },
    });

    expect(
      filterBookings([item], {
        searchQuery: 'meera',
        statusBucket: 'PENDING_ACTION',
        stylistId: 'st2',
      }),
    ).toHaveLength(1);

    expect(
      filterBookings([item], {
        searchQuery: 'other',
        statusBucket: 'ALL',
        stylistId: '',
      }),
    ).toHaveLength(0);
  });

  it('formats proposal countdown and reschedule rules', () => {
    const now = new Date('2026-12-25T10:00:00.000Z').getTime();
    const future = '2026-12-25T10:25:10.000Z';
    expect(formatProposalCountdown(future, now)).toEqual({
      text: '25m 10s left',
      expired: false,
    });
    expect(formatProposalCountdown('2026-12-25T09:59:00.000Z', now)).toEqual({
      text: 'Proposal expired',
      expired: true,
    });

    expect(canRescheduleBooking('CONFIRMED')).toEqual({
      canInstantMove: true,
      canProposeWhatsApp: true,
    });
    expect(canRescheduleBooking('CHECKED_IN')).toEqual({
      canInstantMove: false,
      canProposeWhatsApp: true,
    });
    expect(canRescheduleBooking('SEATED_IN_CHAIR')).toEqual({
      canInstantMove: false,
      canProposeWhatsApp: true,
    });
    expect(canChangeStylist('SEATED_IN_CHAIR')).toBe(true);
    expect(canChangeStylist('COMPLETED')).toBe(false);
  });

  it('resolves next action clock across all reminder, cutoff, reschedule, quick, and complete scenarios', () => {
    const now = new Date('2026-12-25T10:00:00.000Z').getTime();

    const seated = normalizeAppointmentRecord({
      id: 'appt-timer-1',
      status: 'SEATED_IN_CHAIR',
      startAt: '2026-12-25T09:45:00.000Z',
      endAt: '2026-12-25T10:20:05.000Z',
      nextActionType: 'AUTO_COMPLETE',
      nextActionAt: '2026-12-25T10:20:05.000Z',
      user: { id: 'u1', name: 'Test' },
    });
    const seatedClock = resolveNextActionClock(seated, now);
    expect(seatedClock.badgeLabel).toBe('Complete in');
    expect(seatedClock.titleLabel).toBe('Chair wraps up automatically');
    expect(seatedClock.countdownText).toBe('20m 05s');
    expect(seatedClock.tone).toBe('emerald');
    expect(seatedClock.urgent).toBe(false);

    // Urgent <=5m cutoff escalates to rose + Call + Skip Cutoff
    const urgentCutoff = normalizeAppointmentRecord({
      id: 'appt-timer-2',
      status: 'CONFIRMED',
      startAt: '2026-12-25T10:12:00.000Z',
      endAt: '2026-12-25T10:42:00.000Z',
      nextActionType: 'CUTOFF_10M',
      nextActionAt: '2026-12-25T10:04:30.000Z',
      user: { id: 'u2', name: 'Priya' },
    });
    const urgentClock = resolveNextActionClock(urgentCutoff, now);
    expect(urgentClock.badgeLabel).toBe('Arrival Reply Pending');
    expect(urgentClock.urgent).toBe(true);
    expect(urgentClock.tone).toBe('rose');
    expect(urgentClock.showCallAction).toBe(true);

    // >5m cutoff stays non-urgent amber warning until inside 5m window
    const calmCutoff = normalizeAppointmentRecord({
      id: 'appt-timer-2b',
      status: 'CONFIRMED',
      startAt: '2026-12-25T10:14:00.000Z',
      endAt: '2026-12-25T10:44:00.000Z',
      nextActionType: 'CUTOFF_10M',
      nextActionAt: '2026-12-25T10:06:00.000Z',
      user: { id: 'u2b', name: 'Rohan' },
    });
    const calmClock = resolveNextActionClock(calmCutoff, now);
    expect(calmClock.urgent).toBe(false);
    expect(calmClock.tone).toBe('amber');

    // Pending Reschedule stays clearly labeled even if nextActionType is CUTOFF_60M
    const pendingResched = normalizeAppointmentRecord({
      id: 'appt-timer-3',
      status: 'PENDING_RESCHEDULE',
      startAt: '2026-12-25T11:00:00.000Z',
      endAt: '2026-12-25T12:00:00.000Z',
      proposedStartAt: '2026-12-25T13:00:00.000Z',
      nextActionType: 'CUTOFF_60M',
      nextActionAt: '2026-12-25T10:40:00.000Z',
      user: { id: 'u3', name: 'Ananya' },
    });
    const reschedClock = resolveNextActionClock(pendingResched, now);
    expect(reschedClock.badgeLabel).toBe('Pending Reschedule');
    expect(reschedClock.tone).toBe('amber');
    expect(reschedClock.showCallAction).toBe(true);

    // Quick Request 5m approval clearly asks salon staff to accept
    const quickReq = normalizeAppointmentRecord({
      id: 'appt-timer-4',
      status: 'PENDING_ACCEPTANCE',
      startAt: '2026-12-25T10:15:00.000Z',
      endAt: '2026-12-25T10:45:00.000Z',
      nextActionType: 'CUTOFF_5M',
      nextActionAt: '2026-12-25T10:04:00.000Z',
      user: { id: 'u4', name: 'Vikram' },
    });
    const quickClock = resolveNextActionClock(quickReq, now);
    expect(quickClock.badgeLabel).toBe('Quick Request');
    expect(quickClock.titleLabel).toBe('Tap Accept before timer runs out');

    // Next Reminder (2h / 15m)
    const reminder2h = normalizeAppointmentRecord({
      id: 'appt-timer-5',
      status: 'BOOKED',
      startAt: '2026-12-25T13:30:00.000Z',
      endAt: '2026-12-25T14:00:00.000Z',
      nextActionType: 'REMINDER_2H',
      nextActionAt: '2026-12-25T11:30:00.000Z',
      user: { id: 'u5', name: 'Neha' },
    });
    const reminderClock = resolveNextActionClock(reminder2h, now);
    expect(reminderClock.badgeLabel).toBe('Next Reminder');
    expect(reminderClock.tone).toBe('sky');
    expect(reminderClock.urgent).toBe(false);
  });

  it('sorts urgent <=5m cutoffs and quick requests ahead of regular upcoming bookings and resolves cutoff bypass', () => {
    const fixedNow = new Date('2026-12-25T10:00:00.000Z').getTime();
    const sorted = sortBookingsForDesk(
      [
        { id: 'c1', status: 'COMPLETED', startAt: '2026-12-25T09:00:00.000Z' },
        { id: 'b1', status: 'CHECKED_IN', startAt: '2026-12-25T10:05:00.000Z', nextActionType: 'AUTO_COMPLETE', nextActionAt: '2026-12-25T10:45:00.000Z' },
        { id: 'b_quick', status: 'PENDING_ACCEPTANCE', startAt: '2026-12-25T11:30:00.000Z', nextActionType: 'CUTOFF_5M', nextActionAt: '2026-12-25T10:04:00.000Z' },
        { id: 'b_urgent', status: 'CONFIRMED', startAt: '2026-12-25T10:30:00.000Z', nextActionType: 'CUTOFF_10M', nextActionAt: '2026-12-25T10:01:30.000Z' },
      ],
      fixedNow,
    );
    expect(sorted.map((x) => x.id)).toEqual(['b_urgent', 'b_quick', 'b1', 'c1']);

    expect(isUrgentAttentionBooking(sorted[0], fixedNow)).toBe(true);
    expect(isUrgentAttentionBooking(sorted[1], fixedNow)).toBe(true);
    expect(isUrgentAttentionBooking(sorted[2], fixedNow)).toBe(false);
    expect(selectUrgentAttentionBookings(sorted, fixedNow).map((e) => e.item.id)).toEqual([
      'b_urgent',
      'b_quick',
    ]);
    expect(bookingMatchesNeedsAction(sorted[0], fixedNow)).toBe(true);
    expect(bookingMatchesNeedsAction(sorted[1], fixedNow)).toBe(true);
    expect(bookingMatchesNeedsAction(sorted[2], fixedNow)).toBe(false);
    expect(getNeedsActionBadgeSummary(sorted, fixedNow)).toEqual({
      total: 2,
      urgentCount: 2,
    });

    expect(getCutoffBypassAction('BOOKED', 'REMINDER_2H')?.nextStatus).toBe('CONFIRMED');
    expect(getCutoffBypassAction('BOOKED', 'REMINDER_2H')?.label).toBe('Skip Reminder');
    expect(getCutoffBypassAction('BOOKED', 'CUTOFF_60M')?.nextStatus).toBe('CONFIRMED');
    expect(getCutoffBypassAction('BOOKED', 'CUTOFF_60M')?.label).toBe('Confirm Slot');
    expect(getCutoffBypassAction('CONFIRMED', 'ARRIVAL_15M')?.nextStatus).toBe('ON_THE_WAY');
    expect(getCutoffBypassAction('CONFIRMED', 'ARRIVAL_15M')?.label).toBe('Skip Reminder');
    expect(getCutoffBypassAction('CONFIRMED', 'CUTOFF_10M')?.nextStatus).toBe('ON_THE_WAY');
    expect(getCutoffBypassAction('CONFIRMED', 'CUTOFF_10M')?.label).toBe('Mark On The Way');
    expect(getCutoffBypassAction('COMPLETED', 'NONE')).toBeNull();
  });

  it('classifies customer strikes accurately', () => {
    expect(classifyCustomerStrike(0, false)).toBe('CLEAN');
    expect(classifyCustomerStrike(2, false)).toBe('WARNING');
    expect(classifyCustomerStrike(3, false)).toBe('BLOCKED');
    expect(classifyCustomerStrike(1, true)).toBe('BLOCKED');
  });

  it('classifies salon loyalty tiers, directory segments, and scopes away global user email', () => {
    expect(classifyLoyaltyTier(1)).toBe('NEW');
    expect(classifyLoyaltyTier(3)).toBe('RETURNING');
    expect(classifyLoyaltyTier(5)).toBe('GOLD');
    expect(classifyLoyaltyTier(8)).toBe('VIP');

    expect(getNextLoyaltyMilestone(5)).toEqual({
      currentTier: 'GOLD',
      nextTierLabel: 'VIP Loyalist',
      remainingVisits: 2,
      progressPct: 71,
    });

    const enriched = enrichSalonCustomer({
      id: 'su-1',
      salonId: 'salon-1',
      name: 'Rohan Verma',
      phone: '+919826045120',
      email: 'global-private@gmail.com',
      yearlyNoShowCount: 0,
      isBookingBlocked: false,
    });

    expect((enriched as { email?: string }).email).toBeUndefined();
    expect(enriched.stats?.completedVisits).toBe(9);

    const counts = computeDirectorySegmentCounts([enriched]);
    expect(counts.ALL).toBe(1);
    expect(counts.VIP).toBe(1);
    expect(counts.REPEAT).toBe(1);

    const filtered = filterAndSortClientDirectory([enriched], {
      segment: 'REPEAT',
      sortBy: 'FREQUENT',
      searchQuery: 'rohan',
    });
    expect(filtered).toHaveLength(1);

    const blocked = enrichSalonCustomer({
      id: 'su-2',
      salonId: 'salon-1',
      name: 'Siddharth Rao',
      phone: '+919827011223',
      yearlyNoShowCount: 3,
      isBookingBlocked: true,
    });

    const highlightedOrder = filterAndSortClientDirectory([enriched, blocked], {
      segment: 'ALL',
      sortBy: 'HIGHLIGHTED',
    });
    expect(highlightedOrder.map((c) => c.id)).toEqual(['su-2', 'su-1']);
  });

  it('preserves backend customer stats, topServices, and tight strike/notes Zod schemas', () => {
    const parsedList = customerListPayloadSchema.safeParse({
      data: [
        {
          id: 'su-1',
          userId: 'u-1',
          salonId: 'salon-1',
          name: 'Trilok Shivhare',
          phone: '+917747032315',
          notes: 'Prefers scissor trim',
          yearlyNoShowCount: 0,
          isBookingBlocked: false,
          stats: {
            completedVisits: 3,
            upcomingVisits: 1,
            cancelledCount: 1,
            totalSpend: 900,
            avgTicket: 300,
            lastVisitAt: '2026-12-26T10:00:00.000Z',
            avgVisitGapDays: 14,
            topService: 'Hair Cut',
            topStylist: 'Trilok',
          },
        },
      ],
      meta: {
        total: 1,
        page: 1,
        limit: 50,
        totalPages: 1,
        summary: {
          allCount: 4,
          vipCount: 1,
          repeatCount: 2,
          attentionCount: 1,
          blockedCount: 0,
        },
      },
    });

    expect(parsedList.success).toBe(true);
    if (parsedList.success) {
      expect(parsedList.data.data[0].stats?.completedVisits).toBe(3);
      expect(parsedList.data.data[0].stats?.totalSpend).toBe(900);
      expect(parsedList.data.meta.summary?.repeatCount).toBe(2);
    }

    const parsedDetail = customerDetailSchema.safeParse({
      id: 'su-1',
      name: 'Trilok Shivhare',
      phone: '+917747032315',
      notes: 'Synced DB note',
      yearlyNoShowCount: 0,
      isBookingBlocked: false,
      stats: {
        completedVisits: 4,
        upcomingVisits: 0,
        cancelledCount: 0,
        totalSpend: 1600,
        avgTicket: 400,
        lastVisitAt: '2026-12-26T10:00:00.000Z',
        avgVisitGapDays: 12,
        topService: 'Hair Cut',
        topStylist: 'Trilok',
      },
      topServices: [{ name: 'Hair Cut', count: 4, spend: 1600 }],
      appointments: [
        {
          id: 'appt-1',
          status: 'COMPLETED',
          startAt: '2026-12-26T10:00:00.000Z',
          price: 400,
          services: [
            { serviceNameSnapshot: 'Hair Cut', price: 200 },
            { serviceNameSnapshot: 'Beard Trim', price: 200 },
          ],
        },
      ],
    });

    expect(parsedDetail.success).toBe(true);
    if (parsedDetail.success) {
      const prepared = prepareSalonCustomerDetail(parsedDetail.data);
      expect(prepared.stats?.completedVisits).toBe(4);
      expect(prepared.notes).toBe('Synced DB note');
      expect(computeTopServiceBreakdown(prepared.appointments)).toEqual([
        { name: 'Hair Cut', count: 1, spend: 200 },
        { name: 'Beard Trim', count: 1, spend: 200 },
      ]);
      const localStats = computeSalonStatsFromHistory(prepared.appointments);
      expect(localStats.topService).toBe('Hair Cut');
    }

    expect(
      customerStrikesSchema.safeParse({ yearlyNoShowCount: 4, isBookingBlocked: true })
        .success,
    ).toBe(false);
    expect(
      customerStrikesSchema.safeParse({ yearlyNoShowCount: 3, isBookingBlocked: true })
        .success,
    ).toBe(true);
    expect(
      customerNotesSchema.safeParse({ notes: 'a'.repeat(501) }).success,
    ).toBe(false);
  });

  it('summarizes upcoming future bookings across dates for quick jump navigation', () => {
    const fixedNow = new Date(2026, 11, 28, 12, 0, 0);
    vi.useFakeTimers();
    vi.setSystemTime(fixedNow);
    try {
      expect(resolveBookingDateRange('upcoming30d', '', '', fixedNow)).toEqual({
        startDate: '2026-12-28',
        endDate: '2027-01-27',
      });

      const items = [
        normalizeAppointmentRecord({
          id: 'u-1',
          status: 'PENDING_ACCEPTANCE',
          startAt: '2026-12-30T10:30:00+05:30',
          endAt: '2026-12-30T11:15:00+05:30',
          stylist: { id: 'st-1', name: 'Trilok' },
          user: { id: 'c1', name: 'Ananya' },
        }),
        normalizeAppointmentRecord({
          id: 'u-2',
          status: 'BOOKED',
          startAt: '2026-12-30T15:30:00+05:30',
          endAt: '2026-12-30T16:00:00+05:30',
          stylist: { id: 'st-2', name: 'Aarav' },
          user: { id: 'c2', name: 'Kabir' },
        }),
        normalizeAppointmentRecord({
          id: 'u-3',
          status: 'CONFIRMED',
          startAt: '2027-01-01T11:30:00+05:30',
          endAt: '2027-01-01T12:30:00+05:30',
          stylist: { id: 'st-1', name: 'Trilok' },
          user: { id: 'c3', name: 'Riya' },
        }),
        normalizeAppointmentRecord({
          id: 'u-cancelled',
          status: 'CANCELLED',
          startAt: '2027-01-01T14:00:00+05:30',
          endAt: '2027-01-01T14:30:00+05:30',
          stylist: { id: 'st-1', name: 'Trilok' },
          user: { id: 'c4', name: 'Skip' },
        }),
      ];

      const summary = summarizeUpcomingBookings(items, '2026-12-28');
      expect(summary.totalActive).toBe(3);
      expect(summary.todayCount).toBe(0);
      expect(summary.bookedCount).toBe(2);
      expect(summary.needsAction.total).toBe(1);
      expect(summary.dates.map((d) => [d.isoDate, d.count])).toEqual([
        ['2026-12-30', 2],
        ['2027-01-01', 1],
      ]);

      const filteredByStylist = summarizeUpcomingBookings(items, '2026-12-28', 'st-1');
      expect(filteredByStylist.totalActive).toBe(2);

      // When today IS 2026-12-30, Today's 2 bookings count only in todayCount and are excluded from Upcoming
      const onDec30 = summarizeUpcomingBookings(items, '2026-12-30');
      expect(onDec30.todayCount).toBe(2);
      expect(onDec30.totalActive).toBe(1);
      expect(onDec30.bookedCount).toBe(1);
      expect(onDec30.needsAction.total).toBe(0);
      expect(onDec30.dates.map((d) => [d.isoDate, d.count])).toEqual([
        ['2027-01-01', 1],
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('counts down PENDING_ACCEPTANCE from createdAt when expiresAt is absent instead of freezing at 5m 00s', () => {
    const createdAt = '2026-12-28T17:58:00.000Z';
    const startAt = '2026-12-28T18:12:00.000Z';
    const booking = normalizeAppointmentRecord({
      id: 'quick-1',
      status: 'PENDING_ACCEPTANCE',
      startAt,
      endAt: '2026-12-28T18:42:00.000Z',
      createdAt,
      expiresAt: null,
      nextActionAt: null,
    });

    const t1 = new Date('2026-12-28T17:59:30.000Z').getTime();
    const clock1 = resolveNextActionClock(booking, t1);
    expect(clock1.countdownText).toBe('3m 30s');

    const t2 = new Date('2026-12-28T18:00:00.000Z').getTime();
    const clock2 = resolveNextActionClock(booking, t2);
    expect(clock2.countdownText).toBe('3m 00s');

    const noTimestamps = normalizeAppointmentRecord({
      id: 'quick-no-ts',
      status: 'PENDING_ACCEPTANCE',
      startAt,
      endAt: '2026-12-28T18:42:00.000Z',
      createdAt: null,
      expiresAt: null,
      nextActionAt: null,
    });
    expect(resolveNextActionClock(noTimestamps, t1).countdownText).toBeNull();
  });

  it('formats countdown cleanly as days/hours/mins when >= 24h and hours/mins/secs when < 24h', () => {
    const now = new Date('2026-12-28T12:00:00.000Z').getTime();

    const over24h = normalizeAppointmentRecord({
      id: 'gt-24h',
      status: 'BOOKED',
      startAt: '2027-01-01T18:30:00.000Z',
      nextActionType: 'REMINDER_2H',
      nextActionAt: '2027-01-01T16:30:00.000Z', // 4d 4h 30m ahead
    });
    expect(resolveNextActionClock(over24h, now).countdownText).toBe('4d 4h 30m');

    const under24h = normalizeAppointmentRecord({
      id: 'lt-24h',
      status: 'BOOKED',
      startAt: '2026-12-29T08:15:09.000Z',
      nextActionType: 'REMINDER_2H',
      nextActionAt: '2026-12-29T06:15:09.000Z', // 18h 15m 09s ahead
    });
    expect(resolveNextActionClock(under24h, now).countdownText).toBe('18h 15m 09s');
  });

  it('builds availability URL with multi-service IDs and excluded appointment ID for rescheduling', () => {
    const parsed = availabilityQuerySchema.safeParse({
      salonSlug: 'trilok',
      serviceId: 'svc-1',
      serviceIds: ['svc-1', 'svc-2', 'svc-3'],
      date: '2026-12-30',
      minLeadTimeMinutes: 120,
      excludeAppointmentId: 'appt-1',
      stepMinutes: 30,
    });
    expect(parsed.success).toBe(true);

    const url = ENDPOINTS.BOOKING.AVAILABILITY({
      slug: 'trilok',
      serviceId: 'svc-1',
      serviceIds: ['svc-1', 'svc-2', 'svc-3'],
      date: '2026-12-30',
      minLeadTimeMinutes: 120,
      excludeAppointmentId: 'appt-1',
      stepMinutes: 30,
    });
    expect(url).toContain('serviceIds=svc-1%2Csvc-2%2Csvc-3');
    expect(url).toContain('excludeAppointmentId=appt-1');
    expect(url).toContain('minLeadTimeMinutes=120');
    expect(url).toContain('stepMinutes=30');
  });

  it('preserves appointment feedback summary in normalizeAppointmentRecord', () => {
    const withFeedback = normalizeAppointmentRecord({
      id: 'appt-fb-1',
      status: 'COMPLETED',
      startAt: '2026-12-30T10:00:00.000Z',
      feedback: {
        id: 'fb-1',
        rating: 5,
        sentiment: 'POSITIVE',
        status: 'SUBMITTED',
        googleReviewSent: true,
      },
    });
    expect(withFeedback.feedback).toEqual(
      expect.objectContaining({
        id: 'fb-1',
        rating: 5,
        sentiment: 'POSITIVE',
        googleReviewSent: true,
      }),
    );

    const withoutFeedback = normalizeAppointmentRecord({
      id: 'appt-fb-2',
      status: 'COMPLETED',
      startAt: '2026-12-30T10:00:00.000Z',
    });
    expect(withoutFeedback.feedback).toBeNull();
  });
});
