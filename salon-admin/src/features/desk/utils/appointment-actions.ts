import {
  AppointmentActionType,
  AppointmentStatus,
  BookingAction,
  hasBookingAction,
  normalizeAppointmentStatus,
} from '@/config/booking-enums';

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

  if (
    status === AppointmentStatus.CONFIRMED &&
    act === AppointmentActionType.CUTOFF_10M
  ) {
    return {
      nextStatus: AppointmentStatus.ON_THE_WAY,
      label: 'Mark On The Way',
      reason: 'Salon staff confirmed client is on the way',
    };
  }

  return null;
}
