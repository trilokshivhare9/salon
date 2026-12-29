import {
  AppointmentActionType,
  AppointmentStatus,
  BookingAction,
  hasBookingAction,
  isTerminalAppointmentStatus,
  normalizeAppointmentStatus,
} from '@/config/booking-enums';
import {
  sortBookingsForDesk,
  type SortableBookingItem,
} from '@/features/bookings/utils/booking-filters';

export type DeskNextStatus =
  | AppointmentStatus.CONFIRMED
  | AppointmentStatus.ON_THE_WAY
  | AppointmentStatus.CHECKED_IN
  | AppointmentStatus.SEATED_IN_CHAIR
  | AppointmentStatus.COMPLETED;

export interface QueueCardActionSpec {
  primaryAction: {
    label: string;
    nextStatus: DeskNextStatus;
  } | null;
  secondarySeatAction: {
    label: string;
    nextStatus: AppointmentStatus.SEATED_IN_CHAIR;
  } | null;
  canAddAddon: boolean;
  canCancel: boolean;
}

export interface CutoffBypassSpec {
  nextStatus: AppointmentStatus.CONFIRMED | AppointmentStatus.ON_THE_WAY;
  label: string;
  reason: string;
}

/**
 * Maps canonical AppointmentStatus via centralized enum rules
 * to allowed front-desk actions.
 */
export function getQueueActionsForStatus(rawStatus: string): QueueCardActionSpec {
  const status = normalizeAppointmentStatus(rawStatus);
  const canAddAddon = hasBookingAction(status, BookingAction.ADD_SERVICE);
  const canCancel = hasBookingAction(status, BookingAction.CANCEL);

  switch (status) {
    case AppointmentStatus.BOOKED:
    case AppointmentStatus.CONFIRMED:
      return {
        primaryAction: { label: 'Check In', nextStatus: AppointmentStatus.CHECKED_IN },
        secondarySeatAction: {
          label: 'Seat Now',
          nextStatus: AppointmentStatus.SEATED_IN_CHAIR,
        },
        canAddAddon,
        canCancel,
      };
    case AppointmentStatus.CHECKED_IN:
    case AppointmentStatus.ON_THE_WAY:
      return {
        primaryAction: {
          label: 'Seat in Chair',
          nextStatus: AppointmentStatus.SEATED_IN_CHAIR,
        },
        secondarySeatAction: null,
        canAddAddon,
        canCancel,
      };
    case AppointmentStatus.SEATED_IN_CHAIR:
      return {
        primaryAction: {
          label: 'Complete Visit',
          nextStatus: AppointmentStatus.COMPLETED,
        },
        secondarySeatAction: null,
        canAddAddon,
        canCancel,
      };
    default:
      return {
        primaryAction: null,
        secondarySeatAction: null,
        canAddAddon,
        canCancel,
      };
  }
}

/**
 * Resolves how a salon admin can bypass an active client-response cutoff
 * (e.g. after manually calling the client on phone).
 */
export function getCutoffBypassAction(
  rawStatus: string,
  actionType?: string | null,
): CutoffBypassSpec | null {
  const status = normalizeAppointmentStatus(rawStatus);
  const act = String(actionType || '').toUpperCase();

  if (status === AppointmentStatus.BOOKED) {
    if (act === AppointmentActionType.REMINDER_2H) {
      return {
        nextStatus: AppointmentStatus.CONFIRMED,
        label: 'Skip Reminder',
        reason: 'Salon staff confirmed booking ahead of reminder window',
      };
    }
    return {
      nextStatus: AppointmentStatus.CONFIRMED,
      label: 'Confirm Slot',
      reason: 'Salon staff confirmed booking directly with client',
    };
  }

  if (status === AppointmentStatus.CONFIRMED) {
    if (act === AppointmentActionType.ARRIVAL_15M) {
      return {
        nextStatus: AppointmentStatus.ON_THE_WAY,
        label: 'Skip Reminder',
        reason: 'Salon staff confirmed arrival ahead of 15m reminder window',
      };
    }
    if (act === AppointmentActionType.CUTOFF_10M) {
      return {
        nextStatus: AppointmentStatus.ON_THE_WAY,
        label: 'Mark On The Way',
        reason: 'Salon staff confirmed client is on the way',
      };
    }
  }

  return null;
}

/**
 * Matches Desk Chair Queue status filter pills consistently for both
 * Today queue items and Upcoming multi-day queue items.
 */
export function matchesDeskQueueStatusFilter(
  rawStatus: string,
  statusFilter: string,
): boolean {
  const status = normalizeAppointmentStatus(rawStatus);
  switch (statusFilter) {
    case 'ALL':
      return true;
    case 'IN_CHAIR':
      return status === AppointmentStatus.SEATED_IN_CHAIR;
    case 'CHECKED_IN':
      return status === AppointmentStatus.CHECKED_IN;
    case 'CONFIRMED':
      return (
        status === AppointmentStatus.BOOKED ||
        status === AppointmentStatus.CONFIRMED ||
        status === AppointmentStatus.ON_THE_WAY ||
        status === AppointmentStatus.PENDING_ACCEPTANCE ||
        status === AppointmentStatus.PENDING_RESCHEDULE
      );
    case 'COMPLETED':
      return status === AppointmentStatus.COMPLETED;
    case 'CANCELLED':
      return (
        status === AppointmentStatus.CANCELLED ||
        status === AppointmentStatus.REJECTED
      );
    default:
      return status === statusFilter;
  }
}

export function filterDeskQueueItems<
  T extends SortableBookingItem & { stylist?: { id: string } | null },
>(
  items: T[],
  params: {
    statusFilter: string;
    stylistId?: string;
    nowMs?: number;
    excludePastOnUpcoming?: boolean;
  },
): T[] {
  const { statusFilter, stylistId = '', nowMs = Date.now() } = params;
  const filtered = items.filter((item) => {
    if (stylistId && item.stylist?.id !== stylistId) return false;
    if (!matchesDeskQueueStatusFilter(item.status, statusFilter)) return false;
    if (
      params.excludePastOnUpcoming &&
      statusFilter === 'ALL' &&
      isTerminalAppointmentStatus(item.status)
    ) {
      return false;
    }
    return true;
  });
  return sortBookingsForDesk(filtered, nowMs);
}
