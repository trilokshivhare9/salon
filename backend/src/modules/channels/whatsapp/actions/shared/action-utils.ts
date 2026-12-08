import { AppointmentStatus, SalonStatus, ServiceGender } from '@prisma/client';
import { TimeUtility } from '../../../../../common/utils/time.utility';

export const ACTIVE_LOCK_BOOKING_STATUSES: AppointmentStatus[] = [
  AppointmentStatus.PENDING_ACCEPTANCE,
  AppointmentStatus.BOOKED,
  AppointmentStatus.CONFIRMED,
  AppointmentStatus.ON_THE_WAY,
  AppointmentStatus.CHECKED_IN,
  AppointmentStatus.SEATED_IN_CHAIR,
  AppointmentStatus.PENDING_RESCHEDULE,
];

export interface UnwrappedButtonAction {
  rawInput: string;
  salonCode?: string;
  appointmentId?: string;
}

export class ActionUtils {
  /**
   * Builds a salon-scoped (and optionally appointment-scoped) WhatsApp interactive ID:
   * `s:<SALON_CODE>:<buttonId>` or `s:<SALON_CODE>:<buttonId>:<appointmentId>`.
   */
  static scopeButtonId(
    salonCode: string | null | undefined,
    buttonId: string,
    appointmentId?: string | null,
  ): string {
    const code = (salonCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!code) {
      return buttonId;
    }
    return appointmentId
      ? `s:${code}:${buttonId}:${appointmentId}`
      : `s:${code}:${buttonId}`;
  }

  /**
   * Extracts salonCode / appointmentId from scoped or appointment-prefixed interactive IDs.
   */
  static unwrapScopedButtonId(input: string | null | undefined): UnwrappedButtonAction {
    const trimmed = (input || '').trim();
    if (!trimmed) return { rawInput: '' };

    const scopedMatch = trimmed.match(/^s:([A-Za-z0-9]+):([^:]+)(?::([A-Za-z0-9-]+))?$/);
    if (scopedMatch) {
      return {
        salonCode: scopedMatch[1].toUpperCase(),
        rawInput: scopedMatch[2],
        appointmentId: scopedMatch[3] || undefined,
      };
    }

    if (trimmed.startsWith('propose_accept_')) {
      return {
        rawInput: trimmed,
        appointmentId: trimmed.slice('propose_accept_'.length) || undefined,
      };
    }
    if (trimmed.startsWith('propose_decline_')) {
      return {
        rawInput: trimmed,
        appointmentId: trimmed.slice('propose_decline_'.length) || undefined,
      };
    }
    const moveUpAcceptMatch = trimmed.match(/^move_up_accept_([^_]+)_([^_]+)$/);
    if (moveUpAcceptMatch) {
      return {
        rawInput: trimmed,
        appointmentId: moveUpAcceptMatch[1],
      };
    }
    if (trimmed.startsWith('move_up_decline_')) {
      return {
        rawInput: trimmed,
        appointmentId: trimmed.slice('move_up_decline_'.length) || undefined,
      };
    }

    return { rawInput: trimmed };
  }

  /**
   * Returns any active locking appointment for a customer user (optionally excluding `excludeSalonId`).
   * Only considers ACTIVE salons so a deactivated salon never traps a user.
   */
  static async findActiveBookingLock(
    prisma: any,
    userId: string | null | undefined,
    excludeSalonId?: string,
  ): Promise<any | null> {
    if (!userId || !prisma?.appointment?.findFirst) return null;
    return prisma.appointment.findFirst({
      where: {
        salonUser: { userId },
        status: { in: ACTIVE_LOCK_BOOKING_STATUSES },
        salon: { status: SalonStatus.ACTIVE },
        ...(excludeSalonId ? { salonId: { not: excludeSalonId } } : {}),
      },
      include: {
        salon: {
          select: {
            id: true,
            name: true,
            salonCode: true,
            timezone: true,
            whatsappAccount: true,
          },
        },
        service: { select: { name: true } },
      },
      orderBy: { startAt: 'asc' },
    });
  }

  /**
   * Standard draft reset object to clear in-flight booking state
   */
  static getClearDraftData() {
    return {
      selectedCategoryId: null,
      selectedServiceId: null,
      selectedStaffId: null,
      selectedDate: null,
      selectedStartTime: null,
      tempBookingGender: null,
      pendingAddonServiceId: null,
      quickCodeVerifiedAt: null,
      quickCodeAttempts: 0,
      quickCodeLockedUntil: null,
    };
  }

  /**
   * Filters service categories based on active customer gender selection
   */
  static filterCategoriesByGender(categories: any[], services: any[], gender?: ServiceGender | null): any[] {
    if (!categories || categories.length === 0) return [];
    if (!gender || gender === 'UNISEX') return categories;

    return categories.filter((cat: any) => {
      return (services || []).some(
        (s: any) =>
          (s.categoryId || s.serviceCategoryId) === cat.id &&
          ((s.targetGender || s.gender) === gender || (s.targetGender || s.gender) === 'UNISEX'),
      );
    });
  }

  /**
   * Filters services in a category matching target gender
   */
  static filterCategoryServices(
    services: any[],
    categoryId: string,
    gender?: ServiceGender | null,
  ): any[] {
    return (services || []).filter((s: any) => {
      const inCat =
        (s.categoryId || s.serviceCategoryId) === categoryId ||
        (categoryId === 'uncategorized' && !s.categoryId && !s.serviceCategoryId);
      if (!inCat) return false;
      if (!gender || gender === 'UNISEX') return true;
      return (s.targetGender || s.gender) === gender || (s.targetGender || s.gender) === 'UNISEX';
    });
  }

  /**
   * Checks whether user record has a legitimate non-placeholder name
   */
  static hasRealName(user: any): boolean {
    if (!user?.name) return false;
    const trimmed = user.name.trim();
    if (trimmed.length < 2) return false;
    const genericPlaceholders = ['WhatsApp Customer', 'Customer', 'Valued Client', 'Valued Customer'];
    return !genericPlaceholders.includes(trimmed);
  }

  /**
   * Formats time to 12h representation
   */
  static formatTime12h(timeStr: string | Date | number | null | undefined, zone?: string): string {
    return TimeUtility.formatTime12h(timeStr, zone);
  }

  /**
   * Formats date to friendly representation (e.g. 15 Oct, Wednesday)
   */
  static formatDateFriendly(date: string | Date, zone?: string, formatStr?: string): string {
    return TimeUtility.formatDateFriendly(date, zone, formatStr);
  }
}
