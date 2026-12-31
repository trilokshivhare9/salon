import type {
  DayOfWeek,
  LeaveTemporalState,
  SalonClosureRecord,
  SalonDayWorkingHour,
  StylistBreakRecord,
  StylistDayWorkingHour,
  StylistLeaveRecord,
  StylistLeaveType,
  StylistProfileRecord,
} from '@/features/stylists/types';
import { formatTime12h } from '@/lib/utils/date-time';
import { DAY_ORDER } from '@/features/stylists/schemas';
import { formatTimeCompact12h, toIsoLocalDate, toMinutes } from '@/features/stylists/utils/schedule-summary';

export interface TimeSlotOption {
  value: string; // HH:mm
  label: string; // e.g. 09:00 AM
}

export function build15MinTimeOptions(
  startHour = 6,
  endHour = 23,
  endMinute = 50,
): TimeSlotOption[] {
  const maxMinutes = endHour * 60 + endMinute;
  const out: TimeSlotOption[] = [];
  for (let h = startHour; h <= endHour; h++) {
    for (const m of [0, 15, 30, 45]) {
      if (h * 60 + m > maxMinutes) break;
      const value = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      out.push({ value, label: formatTime12h(value) });
    }
  }
  const exactEndValue = `${String(endHour).padStart(2, '0')}:${String(endMinute).padStart(2, '0')}`;
  if (out.length > 0 && out[out.length - 1].value !== exactEndValue && endMinute % 15 !== 0) {
    out.push({ value: exactEndValue, label: formatTime12h(exactEndValue) });
  }
  return out;
}

export const LEAVE_TYPE_META: Record<
  StylistLeaveType,
  { label: string; badgeClass: string }
> = {
  SICK_LEAVE: {
    label: 'Sick Leave',
    badgeClass:
      'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300',
  },
  CASUAL_LEAVE: {
    label: 'Casual Leave',
    badgeClass:
      'border-teal-500/35 bg-teal-500/12 text-teal-700 dark:text-teal-300',
  },
  EMERGENCY_LEAVE: {
    label: 'Emergency',
    badgeClass:
      'border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-300',
  },
  UNPAID_LEAVE: {
    label: 'Unpaid Leave',
    badgeClass:
      'border-violet-500/35 bg-violet-500/12 text-violet-700 dark:text-violet-300',
  },
  OTHER: {
    label: 'Other Leave',
    badgeClass: 'border-hairline bg-canvas text-ink-secondary',
  },
};

export function formatShortDateLabel(isoDate: string): string {
  const clean = String(isoDate || '').slice(0, 10);
  const parts = clean.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function computeLeaveDayCount(startDate: string, endDate?: string): number {
  const s = String(startDate || '').slice(0, 10);
  const e = String(endDate || startDate || '').slice(0, 10);
  const sDt = new Date(`${s}T00:00:00`);
  const eDt = new Date(`${e}T00:00:00`);
  if (Number.isNaN(sDt.getTime()) || Number.isNaN(eDt.getTime())) return 1;
  return Math.max(1, Math.round((eDt.getTime() - sDt.getTime()) / 86_400_000) + 1);
}

/**
 * Checks client-side whether a candidate break overlaps an existing break on any selected day.
 */
export function findOverlappingBreak(
  candidate: { startTime: string; endTime: string; days: DayOfWeek[] },
  existingBreaks: StylistBreakRecord[],
  ignoreBreakIds: string[] = [],
): StylistBreakRecord | null {
  const cStart = toMinutes(candidate.startTime);
  const cEnd = toMinutes(candidate.endTime);
  const targetDays = new Set(candidate.days);
  const ignore = new Set(ignoreBreakIds);

  for (const b of existingBreaks) {
    if (ignore.has(b.id)) continue;
    const sharesDay = (b.days || []).some((d) => targetDays.has(d));
    if (!sharesDay) continue;
    const bStart = toMinutes(b.startTime);
    const bEnd = toMinutes(b.endTime);
    if (cStart < bEnd && cEnd > bStart) {
      return b;
    }
  }
  return null;
}

const DAY_NAMES: Record<DayOfWeek, string> = {
  MONDAY: 'Monday',
  TUESDAY: 'Tuesday',
  WEDNESDAY: 'Wednesday',
  THURSDAY: 'Thursday',
  FRIDAY: 'Friday',
  SATURDAY: 'Saturday',
  SUNDAY: 'Sunday',
};

/**
 * Validates that a salon break falls strictly inside configured open hours
 * for every selected day and never targets a closed weekday.
 */
export function validateBreakAgainstSalonHours(
  candidate: { startTime: string; endTime: string; days: DayOfWeek[] },
  salonHours: SalonDayWorkingHour[],
): string | null {
  if (!salonHours || salonHours.length === 0) return null;
  const byDay = new Map(salonHours.map((h) => [h.dayOfWeek, h]));
  const cStart = toMinutes(candidate.startTime);
  const cEnd = toMinutes(candidate.endTime);

  for (const day of candidate.days) {
    const h = byDay.get(day);
    if (!h) continue;
    if (h.isClosed) {
      return `Your salon is closed on ${DAY_NAMES[day]}. Store breaks can only be added on open days.`;
    }
    if (cStart < toMinutes(h.startTime) || cEnd > toMinutes(h.endTime)) {
      return `On ${DAY_NAMES[day]}, salon is open ${formatTimeCompact12h(h.startTime)} – ${formatTimeCompact12h(h.endTime)}. Please keep this break inside store hours.`;
    }
  }
  return null;
}

/**
 * Returns the nearest date >= fromIso (within 30 days) where stylist is working and store is open.
 */
export function findNextWorkingDateIso(
  fromIso: string,
  hours: StylistDayWorkingHour[],
  closures: SalonClosureRecord[] = [],
): string {
  if (!fromIso) return fromIso;
  const dayMap = new Map(hours.map((h) => [h.dayOfWeek, h]));
  const enumMap: DayOfWeek[] = [
    'SUNDAY',
    'MONDAY',
    'TUESDAY',
    'WEDNESDAY',
    'THURSDAY',
    'FRIDAY',
    'SATURDAY',
  ];
  const cur = new Date(`${String(fromIso).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(cur.getTime())) return fromIso;

  for (let i = 0; i < 30; i++) {
    const iso = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(
      2,
      '0',
    )}-${String(cur.getDate()).padStart(2, '0')}`;
    const dow = enumMap[cur.getDay()];
    const shift = dayMap.get(dow);
    const isWorking = !shift || (shift.isWorking && !shift.salonIsClosed);
    const isClosedHoliday = closures.some((c) => {
      if (c.isPartialDay) return false;
      const cs = String(c.startDate || '').slice(0, 10);
      const ce = String(c.endDate || cs).slice(0, 10);
      return iso >= cs && iso <= ce;
    });
    if (isWorking && !isClosedHoliday) {
      return iso;
    }
    cur.setDate(cur.getDate() + 1);
  }
  return fromIso;
}

/**
 * Validates leave date boundaries:
 * - Single-day leave cannot be recorded on an existing weekly off / closed day.
 * - Multi-day long leave is allowed to start/end on off/closed days as long as >= 1 working day is covered.
 */
export function validateLeaveBoundariesClient(
  startDate: string,
  endDate: string,
  hours: StylistDayWorkingHour[],
): string | null {
  if (!startDate || !endDate) return null;
  if (endDate < startDate) {
    return 'End date cannot be earlier than start date.';
  }

  const dayMap = new Map(hours.map((h) => [h.dayOfWeek, h]));
  const getEnum = (dateStr: string): DayOfWeek => {
    const dt = new Date(`${dateStr}T00:00:00`);
    const map: DayOfWeek[] = [
      'SUNDAY',
      'MONDAY',
      'TUESDAY',
      'WEDNESDAY',
      'THURSDAY',
      'FRIDAY',
      'SATURDAY',
    ];
    return map[dt.getDay()];
  };

  if (startDate === endDate) {
    const sDay = getEnum(startDate);
    const sShift = dayMap.get(sDay);
    if (sShift && (!sShift.isWorking || sShift.salonIsClosed)) {
      return `${sDay.charAt(0) + sDay.slice(1).toLowerCase()} is already an off/closed day—pick a working day.`;
    }
    return null;
  }

  if (dayMap.size === 0) return null;

  const cur = new Date(`${startDate}T00:00:00`);
  const last = new Date(`${endDate}T00:00:00`);
  let safety = 0;
  while (cur <= last && safety < 370) {
    const dow = getEnum(
      `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(
        2,
        '0',
      )}-${String(cur.getDate()).padStart(2, '0')}`,
    );
    const shift = dayMap.get(dow);
    if (!shift || (shift.isWorking && !shift.salonIsClosed)) {
      return null;
    }
    cur.setDate(cur.getDate() + 1);
    safety += 1;
  }

  return 'Every selected date is already off/closed—pick a range with at least one working day.';
}

export function formatDaysSummary(days: DayOfWeek[]): string {
  const sorted = [...days].sort(
    (a, b) => DAY_ORDER.indexOf(a) - DAY_ORDER.indexOf(b),
  );
  if (sorted.length === 7) return 'All Days';
  if (
    sorted.length === 6 &&
    !sorted.includes('SUNDAY')
  ) {
    return 'Mon – Sat';
  }
  if (
    sorted.length === 5 &&
    !sorted.includes('SATURDAY') &&
    !sorted.includes('SUNDAY')
  ) {
    return 'Mon – Fri';
  }
  return sorted
    .map((d) => d.charAt(0) + d.slice(1, 3).toLowerCase())
    .join(', ');
}

export function normalizeLeaveRecord(raw: unknown): StylistLeaveRecord {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    id: String(r.id || ''),
    stylistId: String(r.stylistId || r.staffId || ''),
    startDate: String(r.startDate || '').slice(0, 10),
    endDate: String(r.endDate || r.startDate || '').slice(0, 10),
    isPartialDay: Boolean(r.isPartialDay),
    startTime: r.startTime ? String(r.startTime) : null,
    endTime: r.endTime ? String(r.endTime) : null,
    leaveType: (String(r.leaveType || 'CASUAL_LEAVE').toUpperCase() as StylistLeaveType),
    reason: r.reason ? String(r.reason) : null,
    notes: r.notes ? String(r.notes) : null,
    status: String(r.status || 'ACTIVE').toUpperCase(),
    createdAt: r.createdAt ? String(r.createdAt) : null,
  };
}

export type CalendarDayStatus =
  | 'WORKING'
  | 'WEEKLY_OFF'
  | 'SALON_CLOSED'
  | 'HOLIDAY_CLOSURE'
  | 'ON_LEAVE'
  | 'PARTIAL_LEAVE';

export interface LeaveCalendarCell {
  isoDate: string | null; // null = leading/trailing blank cell
  dayNumber: number | null;
  isToday: boolean;
  isPast: boolean;
  status: CalendarDayStatus;
  leaveRecord: StylistLeaveRecord | null;
  leaveRecords: StylistLeaveRecord[];
  closureRecord: SalonClosureRecord | null;
}

function getDayOfWeekEnumFromIso(dateStr: string): DayOfWeek {
  const dt = new Date(`${dateStr}T00:00:00`);
  const map: DayOfWeek[] = [
    'SUNDAY',
    'MONDAY',
    'TUESDAY',
    'WEDNESDAY',
    'THURSDAY',
    'FRIDAY',
    'SATURDAY',
  ];
  return map[dt.getDay()];
}

export function resolveLeaveTemporalState(
  leave: StylistLeaveRecord,
  todayIso = toIsoLocalDate(),
): LeaveTemporalState {
  if (String(leave.status || '').toUpperCase() === 'CANCELLED') {
    return 'CANCELLED';
  }
  const start = String(leave.startDate || '').slice(0, 10);
  const end = String(leave.endDate || start).slice(0, 10);
  if (end < todayIso) return 'COMPLETED';
  if (start <= todayIso && end >= todayIso) return 'ACTIVE_TODAY';
  return 'UPCOMING';
}

export function canCancelOrExtendLeave(
  leave: StylistLeaveRecord,
  todayIso = toIsoLocalDate(),
): {
  temporalState: LeaveTemporalState;
  canCancel: boolean;
  canExtend: boolean;
} {
  const temporalState = resolveLeaveTemporalState(leave, todayIso);
  const canCancel =
    temporalState === 'ACTIVE_TODAY' || temporalState === 'UPCOMING';
  return {
    temporalState,
    canCancel,
    canExtend: canCancel && !leave.isPartialDay,
  };
}

export function computeLeaveStats(
  leaves: StylistLeaveRecord[],
  year: number,
  monthZeroBased: number,
  todayIso = toIsoLocalDate(),
): {
  activeToday: boolean;
  upcomingCount: number;
  upcomingDays: number;
  monthDays: number;
  yearDays: number;
} {
  const activeLeaves = leaves.filter(
    (l) => String(l.status || '').toUpperCase() !== 'CANCELLED',
  );
  const monthStart = `${year}-${String(monthZeroBased + 1).padStart(2, '0')}-01`;
  const monthEnd = `${year}-${String(monthZeroBased + 1).padStart(2, '0')}-${String(
    new Date(year, monthZeroBased + 1, 0).getDate(),
  ).padStart(2, '0')}`;
  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;

  const monthSet = new Set<string>();
  const yearSet = new Set<string>();
  let activeToday = false;
  let upcomingCount = 0;
  let upcomingDays = 0;

  for (const lv of activeLeaves) {
    const start = String(lv.startDate || '').slice(0, 10);
    const end = String(lv.endDate || start).slice(0, 10);
    if (!start || !end) continue;

    if (start <= todayIso && end >= todayIso) activeToday = true;
    if (start > todayIso) {
      upcomingCount += 1;
      upcomingDays += computeLeaveDayCount(start, end);
    }

    // Clamp iteration cleanly within target year to count covered days accurately
    const iterStart = start < yearStart ? yearStart : start;
    const iterEnd = end > yearEnd ? yearEnd : end;
    if (iterStart <= iterEnd) {
      const cur = new Date(`${iterStart}T00:00:00`);
      const last = new Date(`${iterEnd}T00:00:00`);
      let safety = 0;
      while (cur <= last && safety < 370) {
        const iso = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(
          2,
          '0',
        )}-${String(cur.getDate()).padStart(2, '0')}`;
        yearSet.add(iso);
        if (iso >= monthStart && iso <= monthEnd) monthSet.add(iso);
        cur.setDate(cur.getDate() + 1);
        safety += 1;
      }
    }
  }

  return {
    activeToday,
    upcomingCount,
    upcomingDays,
    monthDays: monthSet.size,
    yearDays: yearSet.size,
  };
}

export function validatePartialLeaveShiftBounds(
  startDate: string,
  endDate: string,
  startTime: string,
  endTime: string,
  hours: StylistDayWorkingHour[],
): string | null {
  if (!startDate) return null;
  if (endDate && endDate !== startDate) {
    return 'Partial-day leave can only be set for a single date.';
  }
  const sMin = toMinutes(startTime);
  const eMin = toMinutes(endTime);
  if (sMin >= eMin) {
    return 'Partial leave end time must be later than start time.';
  }
  if (eMin - sMin < 15) {
    return 'Partial-day leave must be at least 15 minutes long.';
  }
  const dow = getDayOfWeekEnumFromIso(startDate);
  const shift = hours.find((h) => h.dayOfWeek === dow);
  if (shift) {
    if (!shift.isWorking || shift.salonIsClosed) {
      return `${dow.charAt(0) + dow.slice(1).toLowerCase()} is not a working day.`;
    }
    if (shift.startTime && sMin < toMinutes(shift.startTime)) {
      return `Cannot start before stylist shift (${formatTime12h(shift.startTime)}).`;
    }
    if (shift.endTime && eMin > toMinutes(shift.endTime)) {
      return `Cannot end after stylist shift (${formatTime12h(shift.endTime)}).`;
    }
  }
  return null;
}

export function findOverlappingLeave(
  candidate: {
    startDate: string;
    endDate: string;
    isPartialDay?: boolean;
    startTime?: string;
    endTime?: string;
    ignoreLeaveId?: string;
  },
  existingLeaves: StylistLeaveRecord[],
): StylistLeaveRecord | null {
  const cStart = String(candidate.startDate || '').slice(0, 10);
  const cEnd = String(candidate.endDate || cStart).slice(0, 10);
  if (!cStart || !cEnd) return null;

  for (const lv of existingLeaves) {
    if (candidate.ignoreLeaveId && lv.id === candidate.ignoreLeaveId) continue;
    if (String(lv.status || '').toUpperCase() === 'CANCELLED') continue;
    const lStart = String(lv.startDate || '').slice(0, 10);
    const lEnd = String(lv.endDate || lStart).slice(0, 10);
    if (lStart > cEnd || lEnd < cStart) continue;

    // Both partial on same single day -> check interval overlap
    if (
      candidate.isPartialDay &&
      lv.isPartialDay &&
      cStart === cEnd &&
      lStart === lEnd &&
      candidate.startTime &&
      candidate.endTime &&
      lv.startTime &&
      lv.endTime
    ) {
      const cS = toMinutes(candidate.startTime);
      const cE = toMinutes(candidate.endTime);
      const lS = toMinutes(lv.startTime);
      const lE = toMinutes(lv.endTime);
      if (cS < lE && cE > lS) return lv;
      continue;
    }

    return lv;
  }
  return null;
}

export function evaluateClosureImpactForLeave(
  startDate: string,
  endDate: string,
  closures: SalonClosureRecord[],
): {
  blockedBySingleClosure: SalonClosureRecord | null;
  skippedHolidays: Array<{ date: string; reason: string }>;
} {
  if (!startDate || !endDate || endDate < startDate || closures.length === 0) {
    return { blockedBySingleClosure: null, skippedHolidays: [] };
  }

  const skippedHolidays: Array<{ date: string; reason: string }> = [];
  const cur = new Date(`${startDate}T00:00:00`);
  const last = new Date(`${endDate}T00:00:00`);
  let safety = 0;

  while (cur <= last && safety < 60) {
    const iso = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(
      2,
      '0',
    )}-${String(cur.getDate()).padStart(2, '0')}`;
    const closure = closures.find((c) => {
      if (c.isPartialDay) return false;
      const cs = String(c.startDate || '').slice(0, 10);
      const ce = String(c.endDate || cs).slice(0, 10);
      return iso >= cs && iso <= ce;
    });
    if (closure) {
      skippedHolidays.push({
        date: iso,
        reason: closure.reason || closure.closureType || 'Salon Closure',
      });
    }
    cur.setDate(cur.getDate() + 1);
    safety += 1;
  }

  if (startDate === endDate && skippedHolidays.length > 0) {
    const closure =
      closures.find((c) => {
        if (c.isPartialDay) return false;
        const cs = String(c.startDate || '').slice(0, 10);
        const ce = String(c.endDate || cs).slice(0, 10);
        return startDate >= cs && startDate <= ce;
      }) ?? null;
    return { blockedBySingleClosure: closure, skippedHolidays };
  }

  return { blockedBySingleClosure: null, skippedHolidays };
}

export function evaluateTeamCoverageImpact(params: {
  stylist: StylistProfileRecord;
  allStylists: StylistProfileRecord[];
  salonHours: SalonDayWorkingHour[];
  startDate: string;
  endDate: string;
  serviceNameMap?: Map<string, string>;
}): {
  otherWorkingMin: number;
  riskLevel: 'SAFE' | 'LOW' | 'ZERO_BACKUP';
  uncoveredServices: string[];
  summaryText: string;
} {
  const {
    stylist,
    allStylists,
    salonHours,
    startDate,
    endDate,
    serviceNameMap,
  } = params;
  const peers = allStylists.filter(
    (s) => s.id !== stylist.id && s.status === 'ACTIVE',
  );
  if (!startDate || !endDate || endDate < startDate || allStylists.length <= 1) {
    return {
      otherWorkingMin: peers.length,
      riskLevel: peers.length === 0 ? 'ZERO_BACKUP' : 'SAFE',
      uncoveredServices: [],
      summaryText:
        peers.length === 0
          ? `${stylist.name} is currently your only active stylist.`
          : `${peers.length} peer stylist(s) active.`,
    };
  }

  const salonByDay = new Map(salonHours.map((h) => [h.dayOfWeek, h]));
  let minPeersWorking = peers.length;
  const uncoveredSet = new Set<string>();

  const cur = new Date(`${startDate}T00:00:00`);
  const last = new Date(`${endDate}T00:00:00`);
  let openDaysChecked = 0;

  while (cur <= last && openDaysChecked < 14) {
    const iso = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(
      2,
      '0',
    )}-${String(cur.getDate()).padStart(2, '0')}`;
    const dow = getDayOfWeekEnumFromIso(iso);
    const sDay = salonByDay.get(dow);
    if (!sDay?.isClosed) {
      openDaysChecked += 1;
      const workingPeersOnDay = peers.filter((p) => {
        const shift = p.workingHours?.find((w) => w.dayOfWeek === dow);
        if (shift && (!shift.isWorking || shift.salonIsClosed)) return false;
        const hasFullLeave = (p.absences || []).some((l) => {
          if (String(l.status || '').toUpperCase() === 'CANCELLED') return false;
          if (l.isPartialDay) return false;
          const ls = String(l.startDate || '').slice(0, 10);
          const le = String(l.endDate || ls).slice(0, 10);
          return iso >= ls && iso <= le;
        });
        return !hasFullLeave;
      });

      if (workingPeersOnDay.length < minPeersWorking) {
        minPeersWorking = workingPeersOnDay.length;
      }

      for (const svcId of stylist.assignedServiceIds || []) {
        const peerCovers = workingPeersOnDay.some((p) =>
          (p.assignedServiceIds || []).includes(svcId),
        );
        if (!peerCovers) {
          uncoveredSet.add(serviceNameMap?.get(svcId) || 'Assigned Service');
        }
      }
    }
    cur.setDate(cur.getDate() + 1);
  }

  const uncoveredServices = Array.from(uncoveredSet);
  let riskLevel: 'SAFE' | 'LOW' | 'ZERO_BACKUP' = 'SAFE';
  if (minPeersWorking === 0) {
    riskLevel = 'ZERO_BACKUP';
  } else if (uncoveredServices.length > 0 || minPeersWorking === 1) {
    riskLevel = 'LOW';
  }

  let summaryText = `Safe coverage · ${minPeersWorking} peer stylist${
    minPeersWorking === 1 ? '' : 's'
  } available on shift`;
  if (minPeersWorking === 0) {
    summaryText = 'No other stylists scheduled on floor during part of this leave.';
  } else if (uncoveredServices.length > 0) {
    const first = uncoveredServices.slice(0, 2).join(', ');
    const more =
      uncoveredServices.length > 2 ? ` +${uncoveredServices.length - 2} more` : '';
    summaryText = `${minPeersWorking} peer(s) working, but 0 peers cover ${first}${more}.`;
  }

  return {
    otherWorkingMin: minPeersWorking,
    riskLevel,
    uncoveredServices,
    summaryText,
  };
}

/**
 * Generates a Monday-first calendar grid (null padding cells + real dates) for YYYY-MM
 * combining stylist leaves, salon holiday closures, weekly off days, and salon closed days.
 */
export function buildLeaveCalendarGrid(
  year: number,
  monthZeroBased: number,
  params: {
    stylistHours: StylistDayWorkingHour[];
    salonHours: SalonDayWorkingHour[];
    leaves: StylistLeaveRecord[];
    closures: SalonClosureRecord[];
    todayIso?: string;
  },
): LeaveCalendarCell[] {
  const todayIso = params.todayIso || toIsoLocalDate();
  const firstDay = new Date(year, monthZeroBased, 1);
  const daysInMonth = new Date(year, monthZeroBased + 1, 0).getDate();

  // Monday-first leading offset (Sun=0 -> 6, Mon=1 -> 0, ...)
  const jsWeekday = firstDay.getDay();
  const leadingBlanks = (jsWeekday + 6) % 7;

  const staffByDay = new Map(params.stylistHours.map((h) => [h.dayOfWeek, h]));
  const salonByDay = new Map(params.salonHours.map((h) => [h.dayOfWeek, h]));
  const enumMap: DayOfWeek[] = [
    'SUNDAY',
    'MONDAY',
    'TUESDAY',
    'WEDNESDAY',
    'THURSDAY',
    'FRIDAY',
    'SATURDAY',
  ];

  const activeLeaves = params.leaves.filter(
    (l) => String(l.status || '').toUpperCase() !== 'CANCELLED',
  );

  const cells: LeaveCalendarCell[] = [];

  for (let i = 0; i < leadingBlanks; i++) {
    cells.push({
      isoDate: null,
      dayNumber: null,
      isToday: false,
      isPast: false,
      status: 'WORKING',
      leaveRecord: null,
      leaveRecords: [],
      closureRecord: null,
    });
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const dt = new Date(year, monthZeroBased, day);
    const iso = `${year}-${String(monthZeroBased + 1).padStart(2, '0')}-${String(
      day,
    ).padStart(2, '0')}`;
    const dow = enumMap[dt.getDay()];

    const salonDay = salonByDay.get(dow);
    const staffDay = staffByDay.get(dow);
    const isSalonClosed = Boolean(salonDay?.isClosed || staffDay?.salonIsClosed);
    const isWeeklyOff = !isSalonClosed && Boolean(staffDay && !staffDay.isWorking);

    const closure =
      params.closures.find((c) => {
        const s = String(c.startDate || '').slice(0, 10);
        const e = String(c.endDate || c.startDate || '').slice(0, 10);
        return s <= iso && e >= iso;
      }) ?? null;

    const matchingLeaves = activeLeaves.filter((l) => {
      const s = String(l.startDate || '').slice(0, 10);
      const e = String(l.endDate || l.startDate || '').slice(0, 10);
      return s <= iso && e >= iso;
    });
    const leave = matchingLeaves[0] ?? null;

    let status: CalendarDayStatus = 'WORKING';
    if (closure) {
      status = 'HOLIDAY_CLOSURE';
    } else if (isSalonClosed) {
      status = 'SALON_CLOSED';
    } else if (matchingLeaves.length > 0) {
      const hasFullDay = matchingLeaves.some((l) => !l.isPartialDay);
      status = hasFullDay ? 'ON_LEAVE' : 'PARTIAL_LEAVE';
    } else if (isWeeklyOff) {
      status = 'WEEKLY_OFF';
    }

    cells.push({
      isoDate: iso,
      dayNumber: day,
      isToday: iso === todayIso,
      isPast: iso < todayIso,
      status,
      leaveRecord: leave,
      leaveRecords: matchingLeaves,
      closureRecord: closure,
    });
  }

  return cells;
}
