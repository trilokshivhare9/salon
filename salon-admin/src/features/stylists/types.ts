export type DayOfWeek =
  | 'MONDAY'
  | 'TUESDAY'
  | 'WEDNESDAY'
  | 'THURSDAY'
  | 'FRIDAY'
  | 'SATURDAY'
  | 'SUNDAY';

export type StylistAccountStatus = 'ACTIVE' | 'INACTIVE';

export type StylistLeaveType =
  | 'SICK_LEAVE'
  | 'CASUAL_LEAVE'
  | 'EMERGENCY_LEAVE'
  | 'UNPAID_LEAVE'
  | 'OTHER';

export type SalonClosureType =
  | 'HOLIDAY'
  | 'FESTIVAL'
  | 'EMERGENCY_CLOSURE'
  | 'OTHER';

export type StylistFilterStatus =
  | 'ALL'
  | 'WORKING_TODAY'
  | 'ON_LEAVE'
  | 'PAUSED'
  | 'NO_SERVICES';

export interface StylistBreakRecord {
  id: string;
  salonBreakId?: string | null;
  title: string;
  startTime: string;
  endTime: string;
  days: DayOfWeek[];
  isCustomized?: boolean;
}

export interface InheritableSalonBreak {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  days: DayOfWeek[];
}

export interface StylistBreaksPayload {
  byDay: Record<DayOfWeek, Array<{ id: string; title: string; startTime: string; endTime: string; isCustomized?: boolean; salonBreakId?: string | null }>>;
  routineBreaks: Array<{
    routineKey: string;
    salonBreakId: string | null;
    title: string;
    startTime: string;
    endTime: string;
    days: DayOfWeek[];
    breakIds: Partial<Record<DayOfWeek, string>>;
    isCustomized?: boolean;
  }>;
  inheritableSalonBreaks: InheritableSalonBreak[];
}

export interface StylistDayWorkingHour {
  id?: string;
  dayOfWeek: DayOfWeek;
  isWorking: boolean;
  isCustomized: boolean;
  startTime: string;
  endTime: string;
  salonIsClosed?: boolean;
  canWork?: boolean;
  breaks?: Array<{
    id: string;
    title: string;
    startTime: string;
    endTime: string;
    isCustomized?: boolean;
  }>;
}

export interface StylistWorkingHoursPayload {
  stylistId: string;
  stylistName: string;
  followsSalonSchedule: boolean;
  hours: StylistDayWorkingHour[];
}

export interface SalonDayWorkingHour {
  id?: string;
  dayOfWeek: DayOfWeek;
  isClosed: boolean;
  startTime: string;
  endTime: string;
  activeStylistCount?: number;
}

export interface SalonBreakRoutine {
  id?: string;
  title: string;
  startTime: string;
  endTime: string;
  days: DayOfWeek[];
  breakIds?: Partial<Record<DayOfWeek, string>>;
}

export interface SalonWorkingHoursPayload {
  hours: SalonDayWorkingHour[];
  breaks?: SalonBreakRoutine[];
}

export interface StylistLeaveRecord {
  id: string;
  stylistId: string;
  startDate: string;
  endDate: string;
  isPartialDay: boolean;
  startTime?: string | null;
  endTime?: string | null;
  leaveType: StylistLeaveType;
  reason?: string | null;
  notes?: string | null;
  status: 'ACTIVE' | 'CANCELLED' | string;
  createdAt?: string | null;
}

export type LeaveTemporalState =
  | 'ACTIVE_TODAY'
  | 'UPCOMING'
  | 'COMPLETED'
  | 'CANCELLED';

export interface RescheduledBookingDetail {
  appointmentId?: string;
  appointmentNumber?: string;
  customerName?: string;
  customerPhone?: string;
  action?: 'PROPOSED_RESCHEDULE' | 'CANCELLED_ZERO_PENALTY' | string;
  proposedSlot?: string;
  reason?: string;
}

export interface LeaveMutationResult {
  absence: StylistLeaveRecord | null;
  rescheduledBookings: RescheduledBookingDetail[];
  message?: string;
}

export interface LeavePreviewConflict {
  id: string;
  appointmentNumber?: string;
  startAt: string;
  endAt: string;
  customerName?: string;
  serviceName?: string;
  status?: string;
}

export interface StylistProfileRecord {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  bio: string | null;
  profileImageUrl: string | null;
  status: StylistAccountStatus;
  followsSalonSchedule: boolean;
  operationalStatus: string;
  statusLabel: string;
  statusReason?: string | null;
  statusMetadata?: {
    startTime?: string | null;
    endTime?: string | null;
    customerName?: string;
    breakWindow?: { start: string; end: string; name?: string };
    closureReason?: string;
  } | null;
  assignedServiceIds: string[];
  bookingsCount?: number;
  workingHours: StylistDayWorkingHour[];
  breaks: StylistBreakRecord[];
  absences: StylistLeaveRecord[];
}

export interface SalonClosureRecord {
  id: string;
  closureType: SalonClosureType;
  startDate: string;
  endDate: string;
  isPartialDay: boolean;
  startTime?: string | null;
  endTime?: string | null;
  reason?: string | null;
  notes?: string | null;
}

export interface ClosureMutationResult {
  closure?: SalonClosureRecord;
  rescheduledCount: number;
  message?: string;
}

export interface PublicHolidaySuggestion {
  date: string;
  name: string;
  type?: string;
}

export interface SalonCalendarFestival extends PublicHolidaySuggestion {
  isPast: boolean;
  isClosed: boolean;
  isSalonWeeklyOff: boolean;
  canClose: boolean;
}

export interface SalonCalendarStylistLeave {
  id: string;
  stylistId: string;
  stylistName: string;
  profileImageUrl?: string | null;
  startDate: string;
  endDate: string;
  isPartialDay: boolean;
  startTime?: string | null;
  endTime?: string | null;
  leaveType: StylistLeaveType;
  status: string;
  reason?: string | null;
}

export interface SalonCalendarPayload {
  closures: SalonClosureRecord[];
  weeklyHours: SalonDayWorkingHour[];
  festivals: SalonCalendarFestival[];
  leaves: SalonCalendarStylistLeave[];
}

export interface StylistsKpiSummary {
  total: number;
  active: number;
  workingToday: number;
  busyOrBreak: number;
  onLeaveToday: number;
  noServices: number;
}

export interface StylistDetailInsights {
  completedBookings: number;
  upcomingBookings: number;
  revenue: number;
  topServices: Array<{
    name: string;
    bookings: number;
    revenue: number;
  }>;
  nextBookings: Array<{
    id: string;
    appointmentNumber?: string;
    clientName: string;
    serviceName: string;
    startAt: string;
    status: string;
    price: number;
  }>;
}
