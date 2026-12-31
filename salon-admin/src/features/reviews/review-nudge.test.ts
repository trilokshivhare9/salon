import { describe, expect, it } from 'vitest';
import {
  computeNextEligibleTimestamp,
  evaluateGoogleReviewNudge,
  getSnoozeDaysForDismissCount,
  getZonedClockParts,
  type WorkingHoursRule,
} from '@/features/reviews/utils/review-nudge';

const SAMPLE_HOURS: WorkingHoursRule[] = [
  { dayOfWeek: 'SUNDAY', isClosed: true, startTime: '09:00', endTime: '21:00' },
  { dayOfWeek: 'MONDAY', isClosed: false, startTime: '09:00', endTime: '21:00' },
  { dayOfWeek: 'TUESDAY', isClosed: false, startTime: '09:00', endTime: '21:00' },
  { dayOfWeek: 'WEDNESDAY', isClosed: false, startTime: '09:00', endTime: '21:00' },
  { dayOfWeek: 'THURSDAY', isClosed: false, startTime: '09:00', endTime: '21:00' },
  { dayOfWeek: 'FRIDAY', isClosed: false, startTime: '09:00', endTime: '21:00' },
  { dayOfWeek: 'SATURDAY', isClosed: false, startTime: '09:00', endTime: '21:00' },
];

// Monday 2027-01-04 in Asia/Kolkata (+05:30)
const MON_0930_IST = Date.parse('2027-01-04T09:30:00+05:30');
const MON_1005_IST = Date.parse('2027-01-04T10:05:00+05:30');
const MON_2110_IST = Date.parse('2027-01-04T21:10:00+05:30');
const SUN_1100_IST = Date.parse('2027-01-03T11:00:00+05:30');
const SAT_1100_IST = Date.parse('2027-01-02T11:00:00+05:30');

describe('evaluateGoogleReviewNudge', () => {
  it('waits until 1 hour after today opening time on open days', () => {
    const base = {
      salonId: 'salon-1',
      googleReviewUrl: null,
      pathname: '/admin/trilok/desk',
      timezone: 'Asia/Kolkata',
      workingHours: SAMPLE_HOURS,
      servicesCount: 3,
      stylistsCount: 2,
    };

    expect(
      evaluateGoogleReviewNudge({ ...base, nowMs: MON_0930_IST }).reason,
    ).toBe('CLOSED_OR_BEFORE_WINDOW');

    const active = evaluateGoogleReviewNudge({ ...base, nowMs: MON_1005_IST });
    expect(active.visible).toBe(true);
    expect(active.reason).toBe('SHOW_STANDARD');

    expect(
      evaluateGoogleReviewNudge({ ...base, nowMs: MON_2110_IST }).reason,
    ).toBe('CLOSED_OR_BEFORE_WINDOW');

    expect(
      evaluateGoogleReviewNudge({ ...base, nowMs: SUN_1100_IST }).reason,
    ).toBe('CLOSED_OR_BEFORE_WINDOW');
  });

  it('switches to high-urgency copy when positive WhatsApp reviews exist', () => {
    const res = evaluateGoogleReviewNudge({
      salonId: 'salon-1',
      googleReviewUrl: '',
      pathname: '/admin/trilok/desk',
      nowMs: MON_1005_IST,
      timezone: 'Asia/Kolkata',
      workingHours: SAMPLE_HOURS,
      servicesCount: 2,
      stylistsCount: 1,
      positiveReviewsCount: 4,
    });

    expect(res.visible).toBe(true);
    expect(res.variant).toBe('URGENT_OPPORTUNITY');
    expect(res.title).toContain('4 happy visits');
  });

  it('suppresses immediately on settings routes, incomplete stores, or configured review URL', () => {
    const base = {
      salonId: 'salon-1',
      pathname: '/admin/trilok/desk',
      nowMs: MON_1005_IST,
      timezone: 'Asia/Kolkata',
      workingHours: SAMPLE_HOURS,
      servicesCount: 2,
      stylistsCount: 1,
    };

    expect(
      evaluateGoogleReviewNudge({
        ...base,
        googleReviewUrl: 'https://g.page/r/test/review',
      }).reason,
    ).toBe('HAS_REVIEW_URL');

    expect(
      evaluateGoogleReviewNudge({
        ...base,
        pathname: '/admin/trilok/settings',
      }).reason,
    ).toBe('SUPPRESSED_ROUTE');

    expect(
      evaluateGoogleReviewNudge({
        ...base,
        servicesCount: 0,
        stylistsCount: 0,
        positiveReviewsCount: 0,
      }).reason,
    ).toBe('CATALOG_NOT_READY');
  });

  it('tapers snooze duration (1d -> 1d -> 3d -> 7d) and skips closed days', () => {
    expect(getSnoozeDaysForDismissCount(1)).toBe(1);
    expect(getSnoozeDaysForDismissCount(2)).toBe(1);
    expect(getSnoozeDaysForDismissCount(3)).toBe(3);
    expect(getSnoozeDaysForDismissCount(4)).toBe(7);

    // Dismissed on Saturday 11:00 -> Sunday is closed, so next open morning is Monday 10:00 IST
    const nextMs = computeNextEligibleTimestamp(
      SAT_1100_IST,
      1,
      SAMPLE_HOURS,
      'Asia/Kolkata',
    );
    const nextParts = getZonedClockParts(nextMs, 'Asia/Kolkata');
    expect(nextParts.dayOfWeek).toBe('MONDAY');
    expect(nextParts.minutesSinceMidnight).toBe(10 * 60);

    const whileSnoozed = evaluateGoogleReviewNudge({
      salonId: 'salon-1',
      pathname: '/admin/trilok/desk',
      nowMs: SUN_1100_IST,
      timezone: 'Asia/Kolkata',
      workingHours: SAMPLE_HOURS,
      servicesCount: 2,
      stylistsCount: 1,
      dismissState: {
        dismissCount: 1,
        nextEligibleAtMs: nextMs,
        lastDismissedAtMs: SAT_1100_IST,
      },
    });
    expect(whileSnoozed.visible).toBe(false);
    expect(whileSnoozed.reason).toBe('SNOOZED');
  });
});
