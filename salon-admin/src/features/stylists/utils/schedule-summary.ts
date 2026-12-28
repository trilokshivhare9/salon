import type {
  DayOfWeek,
  SalonDayWorkingHour,
  StylistFilterStatus,
  StylistLeaveRecord,
  StylistProfileRecord,
  StylistsKpiSummary,
} from '@/features/stylists/types';
import { DAY_ORDER } from '@/features/stylists/schemas';
import { formatTime12h } from '@/lib/utils/date-time';

const FULL_DAY_LABEL: Record<DayOfWeek, string> = {
  MONDAY: 'Monday',
  TUESDAY: 'Tuesday',
  WEDNESDAY: 'Wednesday',
  THURSDAY: 'Thursday',
  FRIDAY: 'Friday',
  SATURDAY: 'Saturday',
  SUNDAY: 'Sunday',
};

const SHORT_DAY_LABEL: Record<DayOfWeek, string> = {
  MONDAY: 'Mon',
  TUESDAY: 'Tue',
  WEDNESDAY: 'Wed',
  THURSDAY: 'Thu',
  FRIDAY: 'Fri',
  SATURDAY: 'Sat',
  SUNDAY: 'Sun',
};

const LETTER_DAY_LABEL: Record<DayOfWeek, string> = {
  MONDAY: 'M',
  TUESDAY: 'T',
  WEDNESDAY: 'W',
  THURSDAY: 'T',
  FRIDAY: 'F',
  SATURDAY: 'S',
  SUNDAY: 'S',
};

export interface StylistDayPill {
  dayOfWeek: DayOfWeek;
  shortLabel: string;
  letter: string;
  isToday: boolean;
  isWorking: boolean;
  salonIsClosed: boolean;
  startTime: string;
  endTime: string;
  hoursLabel: string;
}

export interface StylistScheduleOverview {
  workingDaysCount: number;
  totalWeeklyHours: number;
  isScheduledToday: boolean;
  isWorkingToday: boolean;
  isOnLeaveToday: boolean;
  isSalonClosedToday: boolean;
  todayShiftLabel: string;
  todaySubLabel: string;
  weeklyOffLabel: string | null;
  hasPersonalWeeklyOff: boolean;
  activeLeaveToday: StylistLeaveRecord | null;
  dayPills: StylistDayPill[];
}

export function getTodayDayOfWeek(now = new Date()): DayOfWeek {
  const map: DayOfWeek[] = [
    'SUNDAY',
    'MONDAY',
    'TUESDAY',
    'WEDNESDAY',
    'THURSDAY',
    'FRIDAY',
    'SATURDAY',
  ];
  return map[now.getDay()];
}

export function toIsoLocalDate(dt = new Date()): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function toMinutes(hhmm: string | undefined | null): number {
  if (!hhmm || !hhmm.includes(':')) return 0;
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function formatTimeCompact12h(hhmm: string | undefined | null): string {
  if (!hhmm) return '';
  const [hRaw, mRaw] = hhmm.split(':');
  const hNum = Number(hRaw);
  const mins = mRaw || '00';
  if (Number.isNaN(hNum)) return formatTime12h(hhmm);
  const ampm = hNum >= 12 ? 'PM' : 'AM';
  const h12 = hNum % 12 === 0 ? 12 : hNum % 12;
  return mins === '00' ? `${h12} ${ampm}` : `${h12}:${mins} ${ampm}`;
}

export function computeStylistScheduleOverview(
  stylist: StylistProfileRecord,
  salonHours: SalonDayWorkingHour[] = [],
  now = new Date(),
): StylistScheduleOverview {
  const todayDay = getTodayDayOfWeek(now);
  const todayIso = toIsoLocalDate(now);

  const salonMap = new Map(salonHours.map((h) => [h.dayOfWeek, h]));
  const staffMap = new Map((stylist.workingHours || []).map((h) => [h.dayOfWeek, h]));

  const activeLeaveToday =
    (stylist.absences || []).find((a) => {
      if (String(a.status || '').toUpperCase() === 'CANCELLED') return false;
      const start = String(a.startDate || '').slice(0, 10);
      const end = String(a.endDate || a.startDate || '').slice(0, 10);
      return start <= todayIso && end >= todayIso;
    }) ?? null;

  const isOnLeaveToday =
    Boolean(activeLeaveToday) ||
    String(stylist.operationalStatus || '').toUpperCase() === 'ON_LEAVE';

  const salonToday = salonMap.get(todayDay);
  const isSalonClosedToday = Boolean(salonToday?.isClosed);

  let workingDaysCount = 0;
  let totalWeeklyHours = 0;
  let isScheduledToday = false;
  let todayStart = '';
  let todayEnd = '';

  const dayPills: StylistDayPill[] = DAY_ORDER.map((day) => {
    const salonDay = salonMap.get(day);
    const staffDay = staffMap.get(day);
    const salonClosed = Boolean(salonDay?.isClosed || staffDay?.salonIsClosed);

    const startTime =
      staffDay && staffDay.isCustomized !== false
        ? staffDay.startTime || salonDay?.startTime || '09:00'
        : salonDay?.startTime || staffDay?.startTime || '09:00';
    const endTime =
      staffDay && staffDay.isCustomized !== false
        ? staffDay.endTime || salonDay?.endTime || '21:00'
        : salonDay?.endTime || staffDay?.endTime || '21:00';

    let isWorking = false;
    if (!salonClosed) {
      if (stylist.followsSalonSchedule && !staffDay?.isCustomized) {
        isWorking = true;
      } else if (staffDay) {
        isWorking = Boolean(staffDay.isWorking);
      } else {
        isWorking = true;
      }
    }

    const diffMins = Math.max(0, toMinutes(endTime) - toMinutes(startTime));
    const hoursNum = Math.round((diffMins / 60) * 10) / 10;

    if (isWorking) {
      workingDaysCount += 1;
      totalWeeklyHours += hoursNum;
      if (day === todayDay) {
        isScheduledToday = true;
        todayStart = startTime;
        todayEnd = endTime;
      }
    }

    return {
      dayOfWeek: day,
      shortLabel: SHORT_DAY_LABEL[day],
      letter: LETTER_DAY_LABEL[day],
      isToday: day === todayDay,
      isWorking,
      salonIsClosed: salonClosed,
      startTime,
      endTime,
      hoursLabel: salonClosed ? 'Closed' : isWorking ? `${Math.round(hoursNum)}h` : 'Off',
    };
  });

  const isWorkingToday =
    stylist.status === 'ACTIVE' &&
    isScheduledToday &&
    !isOnLeaveToday &&
    !isSalonClosedToday;

  let todayShiftLabel = 'Weekly Off';
  let todaySubLabel = `${workingDaysCount} working days/wk`;

  if (stylist.status === 'INACTIVE') {
    todayShiftLabel = 'Inactive';
    todaySubLabel = 'Hidden from WhatsApp bookings';
  } else if (isOnLeaveToday) {
    todayShiftLabel = activeLeaveToday?.isPartialDay && activeLeaveToday.startTime && activeLeaveToday.endTime
      ? `Partial Leave (${formatTimeCompact12h(activeLeaveToday.startTime)}–${formatTimeCompact12h(activeLeaveToday.endTime)})`
      : 'On Leave Today';
    todaySubLabel = activeLeaveToday?.reason || 'Approved leave';
  } else if (isSalonClosedToday) {
    todayShiftLabel = 'Salon Closed';
    todaySubLabel = 'Weekly store holiday';
  } else if (isScheduledToday && todayStart && todayEnd) {
    todayShiftLabel = `${formatTimeCompact12h(todayStart)} – ${formatTimeCompact12h(todayEnd)}`;
    todaySubLabel = `${workingDaysCount} days active · ${Math.round(totalWeeklyHours)}h/wk`;
  }

  const allOffPills = dayPills.filter((d) => !d.isWorking);
  const hasPersonalWeeklyOff = allOffPills.some((d) => !d.salonIsClosed);
  const weeklyOffLabel =
    allOffPills.length === 0
      ? null
      : allOffPills.length === 1
        ? `Off every ${FULL_DAY_LABEL[allOffPills[0].dayOfWeek]}`
        : `Weekly off: ${allOffPills.map((d) => d.shortLabel).join(', ')}`;

  return {
    workingDaysCount,
    totalWeeklyHours: Math.round(totalWeeklyHours * 10) / 10,
    isScheduledToday,
    isWorkingToday,
    isOnLeaveToday,
    isSalonClosedToday,
    todayShiftLabel,
    todaySubLabel,
    weeklyOffLabel,
    hasPersonalWeeklyOff,
    activeLeaveToday,
    dayPills,
  };
}

export function computeStylistsKpis(
  stylists: StylistProfileRecord[],
  salonHours: SalonDayWorkingHour[] = [],
  now = new Date(),
): StylistsKpiSummary {
  let active = 0;
  let workingToday = 0;
  let busyOrBreak = 0;
  let onLeaveToday = 0;
  let noServices = 0;

  for (const st of stylists) {
    const overview = computeStylistScheduleOverview(st, salonHours, now);
    if (st.status === 'ACTIVE') active += 1;
    if (overview.isWorkingToday) workingToday += 1;
    if (overview.isOnLeaveToday) onLeaveToday += 1;
    if (st.assignedServiceIds.length === 0) noServices += 1;

    const op = String(st.operationalStatus || '').toUpperCase();
    if (op === 'IN_CHAIR' || op === 'BUSY' || op === 'ON_BREAK' || op === 'BREAK') {
      busyOrBreak += 1;
    }
  }

  return {
    total: stylists.length,
    active,
    workingToday,
    busyOrBreak,
    onLeaveToday,
    noServices,
  };
}

export function filterStylists(
  stylists: StylistProfileRecord[],
  searchQuery: string,
  statusFilter: StylistFilterStatus,
  salonHours: SalonDayWorkingHour[] = [],
  serviceNameMap: Map<string, string> = new Map(),
  now = new Date(),
): StylistProfileRecord[] {
  const q = searchQuery.trim().toLowerCase();

  return stylists.filter((st) => {
    const overview = computeStylistScheduleOverview(st, salonHours, now);

    if (statusFilter === 'WORKING_TODAY' && !overview.isWorkingToday) return false;
    if (statusFilter === 'ON_LEAVE' && !overview.isOnLeaveToday) return false;
    if (statusFilter === 'PAUSED' && st.status !== 'INACTIVE') return false;
    if (statusFilter === 'NO_SERVICES' && st.assignedServiceIds.length > 0) return false;

    if (!q) return true;
    const servicesText = st.assignedServiceIds
      .map((id) => serviceNameMap.get(id) || '')
      .join(' ')
      .toLowerCase();

    return (
      st.name.toLowerCase().includes(q) ||
      (st.phone || '').toLowerCase().includes(q) ||
      (st.email || '').toLowerCase().includes(q) ||
      servicesText.includes(q)
    );
  });
}
