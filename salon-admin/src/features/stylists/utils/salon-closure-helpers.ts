import type { BookingRecord } from '@/features/bookings/types';
import type {
  DayOfWeek,
  SalonBreakRoutine,
  SalonCalendarFestival,
  SalonCalendarStylistLeave,
  SalonClosureRecord,
  SalonDayWorkingHour,
} from '@/features/stylists/types';
import { computeLeaveDayCount } from '@/features/stylists/utils/break-and-leave-helpers';
import {
  formatTimeCompact12h,
  toIsoLocalDate,
  toMinutes,
} from '@/features/stylists/utils/schedule-summary';

export type SalonCalendarDayStatus =
  | 'OPEN'
  | 'WEEKLY_OFF'
  | 'FULL_CLOSURE'
  | 'PARTIAL_CLOSURE'
  | 'FESTIVAL_OPEN';

export interface SalonCalendarCell {
  isoDate: string | null;
  dayNumber: number | null;
  isToday: boolean;
  isPast: boolean;
  status: SalonCalendarDayStatus;
  shiftStart: string | null;
  shiftEnd: string | null;
  closures: SalonClosureRecord[];
  festivals: SalonCalendarFestival[];
  staffLeaves: SalonCalendarStylistLeave[];
}

const ENUM_MAP: DayOfWeek[] = [
  'SUNDAY',
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
];

export function getDayEnumFromIso(isoDate: string): DayOfWeek {
  const dt = new Date(`${isoDate}T00:00:00`);
  return ENUM_MAP[dt.getDay()];
}

export function computeSalonTimingSummary(
  hours: SalonDayWorkingHour[],
  breaks: SalonBreakRoutine[],
  todayIso = toIsoLocalDate(),
): {
  openDaysCount: number;
  todayStatusText: string;
  closedDaysLabel: string;
} {
  const openDaysCount = hours.filter((h) => !h.isClosed).length;
  const dow = getDayEnumFromIso(todayIso);
  const todayShift = hours.find((h) => h.dayOfWeek === dow);

  const todayStatusText = todayShift
    ? todayShift.isClosed
      ? 'Closed Today (Weekly Off)'
      : `Open Today · ${formatTimeCompact12h(todayShift.startTime)} – ${formatTimeCompact12h(todayShift.endTime)}`
    : 'Configure store hours';

  const closedNames = hours
    .filter((h) => h.isClosed)
    .map((h) => h.dayOfWeek.charAt(0) + h.dayOfWeek.slice(1, 3).toLowerCase());

  const breaksSummary =
    breaks.length === 0
      ? 'No daily breaks'
      : `${breaks.length} daily break${breaks.length > 1 ? 's' : ''}`;

  const closedDaysLabel =
    closedNames.length > 0
      ? `Weekly off: ${closedNames.join(', ')} · ${breaksSummary}`
      : `Open all 7 days · ${breaksSummary}`;

  return { openDaysCount, todayStatusText, closedDaysLabel };
}

export function validateSalonClosureInput(params: {
  startDate: string;
  endDate: string;
  isPartialDay: boolean;
  startTime: string;
  endTime: string;
  closures: SalonClosureRecord[];
  salonHours: SalonDayWorkingHour[];
  todayIso?: string;
  nowMinutes?: number;
}): string | null {
  const todayIso = params.todayIso || toIsoLocalDate();
  const { startDate, endDate, isPartialDay, startTime, endTime, closures, salonHours } =
    params;

  if (!startDate || !endDate) return null;
  if (startDate < todayIso) {
    return 'Cannot schedule closures for past dates.';
  }
  const effectiveEnd = isPartialDay ? startDate : endDate;
  if (effectiveEnd < startDate) {
    return 'End date cannot be earlier than start date.';
  }
  if (computeLeaveDayCount(startDate, effectiveEnd) > 60) {
    return 'A single closure range cannot exceed 60 consecutive days.';
  }

  const salonByDay = new Map(salonHours.map((h) => [h.dayOfWeek, h]));
  if (startDate === effectiveEnd) {
    const dow = getDayEnumFromIso(startDate);
    const sDay = salonByDay.get(dow);
    if (sDay?.isClosed) {
      return `${dow.charAt(0) + dow.slice(1).toLowerCase()} is already a regular salon weekly off.`;
    }
    if (isPartialDay) {
      const sMin = toMinutes(startTime);
      const eMin = toMinutes(endTime);
      if (sMin >= eMin) {
        return 'Partial closure end time must be after start time.';
      }
      if (eMin - sMin < 15) {
        return 'Partial closure must be at least 15 minutes long.';
      }
      if (sDay?.startTime && sMin < toMinutes(sDay.startTime)) {
        return `Cannot start before salon opens (${formatTimeCompact12h(sDay.startTime)}).`;
      }
      if (sDay?.endTime && eMin > toMinutes(sDay.endTime)) {
        return `Cannot end after salon closes (${formatTimeCompact12h(sDay.endTime)}).`;
      }
      if (
        startDate === todayIso &&
        params.nowMinutes !== undefined &&
        eMin <= params.nowMinutes
      ) {
        return 'Selected closing hours have already passed today.';
      }
    }
  }

  const overlap = closures.find((existing) => {
    const es = String(existing.startDate || '').slice(0, 10);
    const ee = String(existing.endDate || es).slice(0, 10);
    if (es > effectiveEnd || ee < startDate) return false;
    if (
      isPartialDay &&
      existing.isPartialDay &&
      startDate === effectiveEnd &&
      es === ee &&
      existing.startTime &&
      existing.endTime
    ) {
      return (
        toMinutes(startTime) < toMinutes(existing.endTime) &&
        toMinutes(endTime) > toMinutes(existing.startTime)
      );
    }
    return true;
  });

  if (overlap) {
    return `Overlaps existing closure "${overlap.reason || overlap.closureType}".`;
  }
  return null;
}

const CLOSURE_IMPACTED_STATUSES = new Set([
  'PENDING_ACCEPTANCE',
  'BOOKED',
  'CONFIRMED',
  'ON_THE_WAY',
  'CHECKED_IN',
  'SEATED_IN_CHAIR',
  'PENDING_RESCHEDULE',
]);

/**
 * Filters active bookings overlapping a proposed full-day or partial-day salon closure.
 */
export function filterBookingsImpactedByClosure(
  bookings: BookingRecord[],
  params: { isPartialDay: boolean; startTime: string; endTime: string },
): BookingRecord[] {
  const cStartMin = toMinutes(params.startTime);
  const cEndMin = toMinutes(params.endTime);

  return bookings.filter((b) => {
    const st = String(b.status || '').toUpperCase();
    if (!CLOSURE_IMPACTED_STATUSES.has(st)) return false;
    if (!params.isPartialDay) return true;

    const startDt = new Date(b.startAt);
    if (Number.isNaN(startDt.getTime())) return true;
    const apptStartMin = startDt.getHours() * 60 + startDt.getMinutes();

    let apptEndMin = apptStartMin + Math.max(15, Number(b.totalDurationMinutes || 30));
    if (b.endAt) {
      const endDt = new Date(b.endAt);
      if (!Number.isNaN(endDt.getTime())) {
        const parsedEndMin = endDt.getHours() * 60 + endDt.getMinutes();
        if (parsedEndMin > apptStartMin) apptEndMin = parsedEndMin;
      }
    }

    return apptStartMin < cEndMin && apptEndMin > cStartMin;
  });
}

/**
 * Summarizes a booking's services cleanly for modal impact previews.
 */
export function formatClosureBookingServicesSummary(booking: BookingRecord): string {
  const names = (booking.services || [])
    .map((s) => String(s.name || '').trim())
    .filter(Boolean);
  if (names.length === 0) return 'Service';

  const counts = new Map<string, number>();
  for (const name of names) {
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([name, count]) => (count > 1 ? `${count}× ${name}` : name))
    .join(', ');
}

/**
 * Generates a Monday-first store calendar grid combining salon weekly hours,
 * store closures (full & partial), Indian festivals, and active stylist leaves.
 */
export function buildSalonClosureCalendarGrid(
  year: number,
  monthZeroBased: number,
  params: {
    salonHours: SalonDayWorkingHour[];
    closures: SalonClosureRecord[];
    festivals: SalonCalendarFestival[];
    staffLeaves: SalonCalendarStylistLeave[];
    todayIso?: string;
  },
): SalonCalendarCell[] {
  const todayIso = params.todayIso || toIsoLocalDate();
  const firstDay = new Date(year, monthZeroBased, 1);
  const daysInMonth = new Date(year, monthZeroBased + 1, 0).getDate();
  const leadingBlanks = (firstDay.getDay() + 6) % 7;

  const salonByDay = new Map(params.salonHours.map((h) => [h.dayOfWeek, h]));
  const activeLeaves = params.staffLeaves.filter(
    (l) => String(l.status || '').toUpperCase() !== 'CANCELLED',
  );

  const cells: SalonCalendarCell[] = [];

  for (let i = 0; i < leadingBlanks; i++) {
    cells.push({
      isoDate: null,
      dayNumber: null,
      isToday: false,
      isPast: false,
      status: 'OPEN',
      shiftStart: null,
      shiftEnd: null,
      closures: [],
      festivals: [],
      staffLeaves: [],
    });
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const iso = `${year}-${String(monthZeroBased + 1).padStart(2, '0')}-${String(
      day,
    ).padStart(2, '0')}`;
    const dow = getDayEnumFromIso(iso);
    const salonDay = salonByDay.get(dow);
    const isWeeklyOff = Boolean(salonDay?.isClosed);

    const dayClosures = params.closures.filter((c) => {
      const s = String(c.startDate || '').slice(0, 10);
      const e = String(c.endDate || s).slice(0, 10);
      return iso >= s && iso <= e;
    });

    const dayFestivals = params.festivals.filter((f) => f.date === iso);
    const dayLeaves = activeLeaves.filter((l) => {
      const s = String(l.startDate || '').slice(0, 10);
      const e = String(l.endDate || s).slice(0, 10);
      return iso >= s && iso <= e;
    });

    const hasFullClosure = dayClosures.some((c) => !c.isPartialDay);
    const hasPartialClosure = dayClosures.some((c) => c.isPartialDay);

    let status: SalonCalendarDayStatus = 'OPEN';
    if (hasFullClosure) {
      status = 'FULL_CLOSURE';
    } else if (isWeeklyOff) {
      status = 'WEEKLY_OFF';
    } else if (hasPartialClosure) {
      status = 'PARTIAL_CLOSURE';
    } else if (dayFestivals.length > 0) {
      status = 'FESTIVAL_OPEN';
    }

    cells.push({
      isoDate: iso,
      dayNumber: day,
      isToday: iso === todayIso,
      isPast: iso < todayIso,
      status,
      shiftStart: salonDay && !salonDay.isClosed ? salonDay.startTime : null,
      shiftEnd: salonDay && !salonDay.isClosed ? salonDay.endTime : null,
      closures: dayClosures,
      festivals: dayFestivals,
      staffLeaves: dayLeaves,
    });
  }

  return cells;
}
