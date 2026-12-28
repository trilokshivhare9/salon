/**
 * Single Source of Truth (SSOT) for Booking / Appointment Enums & Rules.
 * Strictly mirrors PostgreSQL Prisma enums and backend policy engines:
 * - backend/prisma/schema.prisma
 * - backend/src/common/constants/booking-policy.constants.ts
 * - backend/src/modules/salon-admin/appointments/utils/appointment-helpers.ts
 */

export enum AppointmentStatus {
  PENDING_ACCEPTANCE = 'PENDING_ACCEPTANCE',
  REJECTED = 'REJECTED',
  BOOKED = 'BOOKED',
  CONFIRMED = 'CONFIRMED',
  ON_THE_WAY = 'ON_THE_WAY',
  CHECKED_IN = 'CHECKED_IN',
  SEATED_IN_CHAIR = 'SEATED_IN_CHAIR',
  COMPLETED = 'COMPLETED',
  PENDING_RESCHEDULE = 'PENDING_RESCHEDULE',
  CANCELLED = 'CANCELLED',
}

export enum AppointmentActionType {
  REMINDER_2H = 'REMINDER_2H',
  CUTOFF_60M = 'CUTOFF_60M',
  CUTOFF_5M = 'CUTOFF_5M',
  ARRIVAL_15M = 'ARRIVAL_15M',
  CUTOFF_10M = 'CUTOFF_10M',
  AUTO_COMPLETE = 'AUTO_COMPLETE',
  NONE = 'NONE',
}

export enum BookingType {
  NORMAL = 'NORMAL',
  QUICK = 'QUICK',
}

export enum BookingSource {
  WHATSAPP = 'WHATSAPP',
  WEB = 'WEB',
  CUSTOMER_APP = 'CUSTOMER_APP',
  PHONE = 'PHONE',
  WALK_IN = 'WALK_IN',
  MANUAL = 'MANUAL',
  QUICK_BOOK = 'QUICK_BOOK',
}

export enum ClientEtaStatus {
  ON_THE_WAY = 'ON_THE_WAY',
  ON_TIME = 'ON_TIME',
  RUNNING_LATE_10M = 'RUNNING_LATE_10M',
  RUNNING_LATE_20M = 'RUNNING_LATE_20M',
  CANCEL_REQUESTED = 'CANCEL_REQUESTED',
  ARRIVED = 'ARRIVED',
}

export enum BookingAction {
  ACCEPT_QUICK = 'ACCEPT_QUICK',
  DECLINE_QUICK = 'DECLINE_QUICK',
  SKIP_CUTOFF = 'SKIP_CUTOFF',
  CHECK_IN = 'CHECK_IN',
  SEAT_NOW = 'SEAT_NOW',
  COMPLETE_VISIT = 'COMPLETE_VISIT',
  ADD_SERVICE = 'ADD_SERVICE',
  INSTANT_RESCHEDULE = 'INSTANT_RESCHEDULE',
  PROPOSE_RESCHEDULE = 'PROPOSE_RESCHEDULE',
  CHANGE_STYLIST = 'CHANGE_STYLIST',
  CANCEL = 'CANCEL',
}

export const STATUS_ALIAS_MAP: Record<string, AppointmentStatus> = {
  IN_SERVICE: AppointmentStatus.SEATED_IN_CHAIR,
  ARRIVED: AppointmentStatus.CHECKED_IN,
  DONE: AppointmentStatus.COMPLETED,
  REJECT: AppointmentStatus.REJECTED,
};

export function normalizeAppointmentStatus(raw: string | null | undefined): AppointmentStatus {
  const key = String(raw || AppointmentStatus.BOOKED).trim().toUpperCase();
  if (key in STATUS_ALIAS_MAP) {
    return STATUS_ALIAS_MAP[key];
  }
  if ((Object.values(AppointmentStatus) as string[]).includes(key)) {
    return key as AppointmentStatus;
  }
  return AppointmentStatus.BOOKED;
}

export interface HappyFlowStep {
  status: AppointmentStatus;
  stepNumber: number;
  label: string;
  shortLabel: string;
  barClass: string;
  textClass: string;
  dotClass: string;
}

export const HAPPY_FLOW_STEPS: readonly HappyFlowStep[] = [
  {
    status: AppointmentStatus.BOOKED,
    stepNumber: 1,
    label: 'Booked',
    shortLabel: 'Booked',
    barClass: 'bg-sky-500',
    textClass: 'text-sky-600 dark:text-sky-400',
    dotClass: 'bg-sky-500',
  },
  {
    status: AppointmentStatus.CONFIRMED,
    stepNumber: 2,
    label: 'Confirmed',
    shortLabel: 'Confirm',
    barClass: 'bg-sky-600',
    textClass: 'text-sky-700 dark:text-sky-300',
    dotClass: 'bg-sky-600',
  },
  {
    status: AppointmentStatus.ON_THE_WAY,
    stepNumber: 3,
    label: 'On The Way',
    shortLabel: 'On Way',
    barClass: 'bg-amber-500',
    textClass: 'text-amber-700 dark:text-amber-400',
    dotClass: 'bg-amber-500',
  },
  {
    status: AppointmentStatus.CHECKED_IN,
    stepNumber: 4,
    label: 'Arrived',
    shortLabel: 'Arrived',
    barClass: 'bg-teal-500',
    textClass: 'text-teal-700 dark:text-teal-400',
    dotClass: 'bg-teal-500',
  },
  {
    status: AppointmentStatus.SEATED_IN_CHAIR,
    stepNumber: 5,
    label: 'In Chair',
    shortLabel: 'Chair',
    barClass: 'bg-emerald-500',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    dotClass: 'bg-emerald-500',
  },
  {
    status: AppointmentStatus.COMPLETED,
    stepNumber: 6,
    label: 'Completed',
    shortLabel: 'Done',
    barClass: 'bg-emerald-600',
    textClass: 'text-emerald-700 dark:text-emerald-300',
    dotClass: 'bg-emerald-600',
  },
] as const;

export type BadgeTone = 'brand' | 'neutral' | 'warning' | 'danger';

export interface AppointmentStatusMeta {
  status: AppointmentStatus;
  label: string;
  badgeTone: BadgeTone;
  stripeClass: string;
  conditionSummary: string;
  happyStepIndex: number; // 0..5 for happy flow, -1 for special/exception states
  isTerminal: boolean;
  allowedActions: readonly BookingAction[];
}

export const APPOINTMENT_STATUS_META: Record<AppointmentStatus, AppointmentStatusMeta> = {
  [AppointmentStatus.BOOKED]: {
    status: AppointmentStatus.BOOKED,
    label: 'Booked',
    badgeTone: 'neutral',
    stripeClass: 'border-l-[3px] border-l-sky-500',
    conditionSummary: 'Slot reserved — awaiting client confirmation',
    happyStepIndex: 0,
    isTerminal: false,
    allowedActions: [
      BookingAction.SKIP_CUTOFF,
      BookingAction.CHECK_IN,
      BookingAction.SEAT_NOW,
      BookingAction.ADD_SERVICE,
      BookingAction.INSTANT_RESCHEDULE,
      BookingAction.PROPOSE_RESCHEDULE,
      BookingAction.CHANGE_STYLIST,
      BookingAction.CANCEL,
    ],
  },
  [AppointmentStatus.CONFIRMED]: {
    status: AppointmentStatus.CONFIRMED,
    label: 'Confirmed',
    badgeTone: 'brand',
    stripeClass: 'border-l-[3px] border-l-sky-600',
    conditionSummary: 'Confirmed booking — awaiting client arrival',
    happyStepIndex: 1,
    isTerminal: false,
    allowedActions: [
      BookingAction.CHECK_IN,
      BookingAction.SEAT_NOW,
      BookingAction.SKIP_CUTOFF,
      BookingAction.ADD_SERVICE,
      BookingAction.INSTANT_RESCHEDULE,
      BookingAction.PROPOSE_RESCHEDULE,
      BookingAction.CHANGE_STYLIST,
      BookingAction.CANCEL,
    ],
  },
  [AppointmentStatus.ON_THE_WAY]: {
    status: AppointmentStatus.ON_THE_WAY,
    label: 'On The Way',
    badgeTone: 'warning',
    stripeClass: 'border-l-[3px] border-l-amber-500',
    conditionSummary: 'Client is heading to the salon now',
    happyStepIndex: 2,
    isTerminal: false,
    allowedActions: [
      BookingAction.CHECK_IN,
      BookingAction.SEAT_NOW,
      BookingAction.ADD_SERVICE,
      BookingAction.PROPOSE_RESCHEDULE,
      BookingAction.CHANGE_STYLIST,
      BookingAction.CANCEL,
    ],
  },
  [AppointmentStatus.CHECKED_IN]: {
    status: AppointmentStatus.CHECKED_IN,
    label: 'Arrived',
    badgeTone: 'brand',
    stripeClass: 'border-l-[3px] border-l-teal-500',
    conditionSummary: 'Client checked in at reception — ready for chair',
    happyStepIndex: 3,
    isTerminal: false,
    allowedActions: [
      BookingAction.SEAT_NOW,
      BookingAction.ADD_SERVICE,
      BookingAction.PROPOSE_RESCHEDULE,
      BookingAction.CHANGE_STYLIST,
      BookingAction.CANCEL,
    ],
  },
  [AppointmentStatus.SEATED_IN_CHAIR]: {
    status: AppointmentStatus.SEATED_IN_CHAIR,
    label: 'In Chair',
    badgeTone: 'brand',
    stripeClass: 'border-l-[3px] border-l-emerald-500',
    conditionSummary: 'Service currently in progress with stylist',
    happyStepIndex: 4,
    isTerminal: false,
    allowedActions: [
      BookingAction.COMPLETE_VISIT,
      BookingAction.ADD_SERVICE,
      BookingAction.PROPOSE_RESCHEDULE,
      BookingAction.CHANGE_STYLIST,
      BookingAction.CANCEL,
    ],
  },
  [AppointmentStatus.COMPLETED]: {
    status: AppointmentStatus.COMPLETED,
    label: 'Completed',
    badgeTone: 'brand',
    stripeClass: 'border-l-[3px] border-l-emerald-600',
    conditionSummary: 'Service completed and added to salon revenue',
    happyStepIndex: 5,
    isTerminal: true,
    allowedActions: [],
  },
  [AppointmentStatus.PENDING_ACCEPTANCE]: {
    status: AppointmentStatus.PENDING_ACCEPTANCE,
    label: 'Quick Request',
    badgeTone: 'warning',
    stripeClass: 'border-l-[3px] border-l-amber-500',
    conditionSummary: 'Urgent Quick Request — needs Accept or Decline',
    happyStepIndex: -1,
    isTerminal: false,
    allowedActions: [
      BookingAction.ACCEPT_QUICK,
      BookingAction.DECLINE_QUICK,
      BookingAction.CHANGE_STYLIST,
      BookingAction.CANCEL,
    ],
  },
  [AppointmentStatus.PENDING_RESCHEDULE]: {
    status: AppointmentStatus.PENDING_RESCHEDULE,
    label: 'Rescheduling',
    badgeTone: 'warning',
    stripeClass: 'border-l-[3px] border-l-amber-500',
    conditionSummary: 'New time proposed — awaiting client reply on WhatsApp',
    happyStepIndex: -1,
    isTerminal: false,
    allowedActions: [BookingAction.CHANGE_STYLIST, BookingAction.CANCEL],
  },
  [AppointmentStatus.CANCELLED]: {
    status: AppointmentStatus.CANCELLED,
    label: 'Cancelled',
    badgeTone: 'danger',
    stripeClass: 'border-l-[3px] border-l-rose-500',
    conditionSummary: 'Booking cancelled and stylist slot released',
    happyStepIndex: -1,
    isTerminal: true,
    allowedActions: [],
  },
  [AppointmentStatus.REJECTED]: {
    status: AppointmentStatus.REJECTED,
    label: 'Declined',
    badgeTone: 'danger',
    stripeClass: 'border-l-[3px] border-l-rose-500',
    conditionSummary: 'Quick request declined or expired',
    happyStepIndex: -1,
    isTerminal: true,
    allowedActions: [],
  },
};

export function getStatusMeta(rawStatus: string | null | undefined): AppointmentStatusMeta {
  const normalized = normalizeAppointmentStatus(rawStatus);
  return APPOINTMENT_STATUS_META[normalized];
}

export function isTerminalAppointmentStatus(rawStatus: string | null | undefined): boolean {
  return getStatusMeta(rawStatus).isTerminal;
}

export function hasBookingAction(
  rawStatus: string | null | undefined,
  action: BookingAction,
): boolean {
  return getStatusMeta(rawStatus).allowedActions.includes(action);
}

const SOURCE_LABELS: Record<string, string> = {
  [BookingSource.WALK_IN]: 'Walk-In',
  [BookingSource.QUICK_BOOK]: 'Quick Book',
  [BookingSource.WHATSAPP]: 'WhatsApp',
  [BookingSource.WEB]: 'Web',
  [BookingSource.CUSTOMER_APP]: 'App',
  [BookingSource.PHONE]: 'Phone',
  [BookingSource.MANUAL]: 'Manual',
};

export function formatBookingSourceLabel(source: string | null | undefined): string {
  const key = String(source || BookingSource.WHATSAPP).trim().toUpperCase();
  return SOURCE_LABELS[key] || key.replace(/_/g, ' ');
}

const ETA_LABELS: Record<string, string> = {
  [ClientEtaStatus.ON_THE_WAY]: 'On the way',
  [ClientEtaStatus.ON_TIME]: 'Arriving on time',
  [ClientEtaStatus.RUNNING_LATE_10M]: 'Running 10m late',
  [ClientEtaStatus.RUNNING_LATE_20M]: 'Running 20m late',
  [ClientEtaStatus.CANCEL_REQUESTED]: 'Requested cancel',
  [ClientEtaStatus.ARRIVED]: 'Arrived at salon',
};

export function formatClientEtaLabel(eta: string | null | undefined): string | null {
  if (!eta) return null;
  const key = String(eta).trim().toUpperCase();
  return ETA_LABELS[key] || key.replace(/_/g, ' ');
}

const CANCELLATION_REASON_LABELS: Record<string, string> = {
  CANCELLED_BY_CLIENT_BEFORE_ACCEPTANCE:
    'Client cancelled request before confirmation',
  CLIENT_CANCELLED: 'Cancelled by client',
  CLIENT_UNRESPONSIVE: 'Client did not arrive or respond',
  CLIENT_MISTAKE: 'Cancelled at client request',
  SALON_EMERGENCY: 'Stylist or salon unavailable',
  SALON_DECLINED: 'Declined by salon desk',
  SALON_REJECTED: 'Declined by salon desk',
  DECLINED_SALON_RESCHEDULE: 'Client declined the proposed new time',
  GHOSTED_2H_REMINDER: 'Auto-cancelled after missed 2-hour confirmation',
  GHOSTED_15M_ALERT: 'Auto-cancelled after missed 15-minute arrival check',
  UNRESPONSIVE_RESCHEDULE_PROPOSAL_EXPIRED:
    'Reschedule offer expired without client reply',
  QUICK_BOOKING_EXPIRED: 'Quick request expired before salon confirmation',
  SYSTEM_AUTO_EXPIRED: 'Quick request expired before salon confirmation',
  SYSTEM_AUTO_NOSHOW: 'Auto-cancelled because client did not arrive',
  SYSTEM_AUTO_CUTOFF: 'Auto-cancelled after unconfirmed cutoff window',
  SYSTEM_SALON_DEACTIVATION: 'Cancelled because salon bookings were paused',
};

const FRIENDLY_PHRASE_OVERRIDES: Record<string, string> = {
  'cancelled by customer via whatsapp active hub':
    'Cancelled by client on WhatsApp',
  'cancelled by customer via whatsapp confirmation':
    'Cancelled by client on WhatsApp',
  'quick booking expired before salon acceptance':
    'Quick request expired before salon confirmation',
  'stylist slot accepted for another customer':
    'Slot was assigned to another guest before approval',
  'auto-declined: appointment start time passed without salon check-in approval':
    'Quick request expired after appointment start time passed',
};

export function formatCancellationReason(
  reason: string | null | undefined,
): string | null {
  if (!reason) return null;
  const trimmed = String(reason).trim();
  if (!trimmed) return null;

  const upperKey = trimmed.toUpperCase();
  if (CANCELLATION_REASON_LABELS[upperKey]) {
    return CANCELLATION_REASON_LABELS[upperKey];
  }

  const lowerKey = trimmed.toLowerCase();
  if (FRIENDLY_PHRASE_OVERRIDES[lowerKey]) {
    return FRIENDLY_PHRASE_OVERRIDES[lowerKey];
  }

  // Fallback for any SCREAMING_SNAKE_CASE internal code
  if (/^[A-Z0-9]+(?:_[A-Z0-9]+)+$/.test(trimmed)) {
    const words = trimmed.toLowerCase().replace(/_/g, ' ');
    return words.charAt(0).toUpperCase() + words.slice(1);
  }

  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

const CANCELLED_BY_LABELS: Record<string, string> = {
  USER: 'Client',
  CLIENT: 'Client',
  CUSTOMER: 'Client',
  SALON: 'Salon Desk',
  SYSTEM: 'Auto-System',
};

export function formatCancelledByLabel(
  cancelledBy: string | null | undefined,
): string {
  const key = String(cancelledBy || 'SALON').trim().toUpperCase();
  return CANCELLED_BY_LABELS[key] || 'Salon Desk';
}
