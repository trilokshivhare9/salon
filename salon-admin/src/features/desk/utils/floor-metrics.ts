import type {
  CatalogService,
  QueueItem,
  SalonProfile,
  StaffMember,
} from '@/features/desk/types';
import { formatTime12h, getLocalIsoDate } from '@/lib/utils/date-time';

export type FloorState = 'FREE' | 'IN_CHAIR' | 'BREAK' | 'OFF';

export interface FloorStylistEntry {
  id: string;
  name: string;
  specialization: string;
  floorState: FloorState;
  statusTitle: string;
  statusDetail: string;
  shiftWindow: string;
  servicesCount: number;
  todayVisitsCount: number;
  activeClient: string;
}

export interface FloorMetricsSummary {
  total: number;
  free: number;
  inChair: number;
  onBreak: number;
  offDuty: number;
  roster: FloorStylistEntry[];
}

export interface SetupReadinessResult {
  stylistCount: number;
  serviceCount: number;
  readySteps: number;
  isSetupRequired: boolean;
  isDeactivated: boolean;
}

const DAY_NAMES = [
  'SUNDAY',
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
];

export function computeSetupReadiness(params: {
  profile?: SalonProfile | null;
  staff: StaffMember[];
  services: CatalogService[];
  hasLoadedLists: boolean;
}): SetupReadinessResult {
  const { profile, staff, services, hasLoadedLists } = params;
  const activeStaff = hasLoadedLists
    ? staff.filter((s) => !s.status || s.status === 'ACTIVE').length
    : (profile?._count?.stylists ?? staff.length);
  const activeServices = hasLoadedLists
    ? services.filter((s) => (s.status ? s.status === 'ACTIVE' : s.isActive !== false)).length
    : (profile?._count?.services ?? services.length);

  const isDeactivated = profile?.status === 'DEACTIVATED';
  const readySteps = (activeStaff >= 1 ? 1 : 0) + (activeServices >= 1 ? 1 : 0);
  const isSetupRequired =
    !isDeactivated && (activeStaff === 0 || activeServices === 0 || profile?.status === 'INACTIVE');

  return {
    stylistCount: activeStaff,
    serviceCount: activeServices,
    readySteps,
    isSetupRequired,
    isDeactivated,
  };
}

export function computeStylistFloor(params: {
  staff: StaffMember[];
  appointments: QueueItem[];
  isClosedToday?: boolean;
  selectedDate?: string;
  now?: Date;
}): FloorMetricsSummary {
  const { staff, appointments, isClosedToday = false, now = new Date() } = params;
  const targetIso = params.selectedDate || getLocalIsoDate(now);
  const curHHmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const currentDay = DAY_NAMES[now.getDay()];

  let free = 0;
  let inChair = 0;
  let onBreak = 0;
  let offDuty = 0;

  const roster: FloorStylistEntry[] = staff.map((st) => {
    const todayHours = (st.workingHours || []).find((wh) => wh.dayOfWeek === currentDay);
    const shiftStart = todayHours?.startTime || st.statusMetadata?.startTime || null;
    const shiftEnd = todayHours?.endTime || st.statusMetadata?.endTime || null;
    const shiftWindow =
      shiftStart && shiftEnd
        ? `${formatTime12h(shiftStart)} – ${formatTime12h(shiftEnd)}`
        : todayHours && (todayHours.isClosed || todayHours.isOff)
          ? 'Weekly Off'
          : 'Follows Salon Hours';

    const todayVisitsCount = appointments.filter(
      (a) =>
        a.stylist?.id === st.id &&
        a.status !== 'CANCELLED' &&
        a.status !== 'REJECTED',
    ).length;

    const servicesCount = Array.isArray(st.services) ? st.services.length : 0;

    const isAbsent = (st.absences || []).some((ab) => {
      if (ab.status !== 'ACTIVE') return false;
      const start = (ab.startDate || '').split('T')[0];
      const end = (ab.endDate || start).split('T')[0];
      return targetIso >= start && targetIso <= end;
    });

    const isOffDay = Boolean(todayHours && (todayHours.isClosed || todayHours.isOff));

    const activeAppt = appointments.find(
      (a) =>
        a.stylist?.id === st.id &&
        (a.status === 'SEATED_IN_CHAIR' || a.status === 'IN_SERVICE'),
    );

    let floorState: FloorState = 'FREE';
    let statusTitle = 'Available Now';
    let statusDetail = shiftWindow;
    let activeClient = '';

    if (
      isClosedToday ||
      isAbsent ||
      isOffDay ||
      st.status === 'INACTIVE' ||
      st.operationalStatus === 'ON_LEAVE' ||
      st.operationalStatus === 'WEEKLY_OFF' ||
      st.operationalStatus === 'SALON_OFF'
    ) {
      floorState = 'OFF';
      if (st.statusReason) {
        statusTitle = st.statusLabel || 'Closed / Off';
        statusDetail = st.statusReason;
      } else if (isClosedToday) {
        statusTitle = 'Salon Closed';
        statusDetail = 'Holiday / store closure';
      } else if (isAbsent || st.operationalStatus === 'ON_LEAVE') {
        statusTitle = 'On Leave';
        statusDetail = 'Scheduled absence';
      } else if (isOffDay || st.operationalStatus === 'WEEKLY_OFF') {
        statusTitle = 'Weekly Off';
        statusDetail = `${currentDay.charAt(0) + currentDay.slice(1).toLowerCase()} off`;
      } else {
        statusTitle = st.statusLabel || 'Off Duty';
        statusDetail = shiftWindow;
      }
      offDuty++;
    } else if (activeAppt || st.operationalStatus === 'WORKING') {
      floorState = 'IN_CHAIR';
      activeClient = activeAppt?.customer?.name || st.statusMetadata?.customerName || '';
      statusTitle = activeClient ? `With ${activeClient}` : 'In Chair';
      statusDetail = activeAppt?.endAt
        ? `Ends around ${formatTime12h(activeAppt.endAt)}`
        : shiftWindow;
      inChair++;
    } else {
      const activeBreak = (st.breaks || []).find((b) => {
        const matchesDay = Array.isArray(b.days)
          ? b.days.includes(currentDay)
          : !b.dayOfWeek || b.dayOfWeek === currentDay;
        return (
          matchesDay &&
          Boolean(b.startTime && b.endTime) &&
          curHHmm >= b.startTime! &&
          curHHmm <= b.endTime!
        );
      });
      const onScheduledBreak = st.operationalStatus === 'ON_BREAK' || Boolean(activeBreak);

      if (onScheduledBreak) {
        floorState = 'BREAK';
        const brkEnd =
          activeBreak?.endTime || st.statusMetadata?.breakWindow?.end || null;
        statusTitle = 'On Break';
        statusDetail = brkEnd ? `Back at ${formatTime12h(brkEnd)}` : st.statusReason || shiftWindow;
        onBreak++;
      } else {
        floorState = 'FREE';
        statusTitle = 'Available';
        statusDetail = st.statusReason || shiftWindow;
        free++;
      }
    }

    return {
      id: st.id,
      name: st.name,
      specialization: st.specialization || st.role || 'Hair & Grooming Specialist',
      floorState,
      statusTitle,
      statusDetail,
      shiftWindow,
      servicesCount,
      todayVisitsCount,
      activeClient,
    };
  });

  return {
    total: roster.length,
    free,
    inChair,
    onBreak,
    offDuty,
    roster,
  };
}
