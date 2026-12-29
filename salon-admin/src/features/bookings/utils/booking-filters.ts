import {
  AppointmentActionType,
  AppointmentStatus,
  BookingAction,
  hasBookingAction,
  isTerminalAppointmentStatus,
  normalizeAppointmentStatus,
} from '@/config/booking-enums';
import type { QueueItem } from '@/features/desk/types';
import type { BookingRecord } from '@/features/bookings/types';
import { getLocalIsoDate } from '@/lib/utils/date-time';

export const BOOKING_STATUS_FILTERS = [
  { key: 'ALL', label: 'All' },
  { key: 'PENDING_ACTION', label: 'Needs Action' },
  { key: 'UPCOMING', label: 'Booked' },
  { key: 'IN_CHAIR', label: 'In Chair' },
  { key: 'COMPLETED', label: 'Completed' },
  { key: 'CANCELLED', label: 'Cancelled' },
] as const;

export type BookingStatusFilterKey = (typeof BOOKING_STATUS_FILTERS)[number]['key'];

export const URGENT_CUTOFF_THRESHOLD_MS = 5 * 60 * 1000;

export function matchesBookingStatusBucket(
  rawStatus: string,
  bucket: string,
): boolean {
  if (!bucket || bucket === 'ALL') return true;
  const s = normalizeAppointmentStatus(rawStatus);

  switch (bucket) {
    case 'PENDING_ACTION':
      return (
        s === AppointmentStatus.PENDING_ACCEPTANCE ||
        s === AppointmentStatus.PENDING_RESCHEDULE
      );
    case 'UPCOMING':
      return (
        s === AppointmentStatus.BOOKED ||
        s === AppointmentStatus.CONFIRMED ||
        s === AppointmentStatus.CHECKED_IN ||
        s === AppointmentStatus.ON_THE_WAY
      );
    case 'IN_CHAIR':
      return s === AppointmentStatus.SEATED_IN_CHAIR;
    case 'COMPLETED':
      return s === AppointmentStatus.COMPLETED;
    case 'CANCELLED':
      return s === AppointmentStatus.CANCELLED || s === AppointmentStatus.REJECTED;
    default:
      return s === bucket;
  }
}

export type SortableBookingItem = Pick<QueueItem, 'status' | 'startAt'> &
  Partial<
    Pick<
      QueueItem,
      | 'endAt'
      | 'proposedStartAt'
      | 'totalDurationMinutes'
      | 'nextActionType'
      | 'nextActionAt'
      | 'expiresAt'
      | 'createdAt'
    >
  >;

/**
 * Returns true if an active booking needs immediate owner attention:
 * - Quick Requests (`PENDING_ACCEPTANCE`), or
 * - Any active cutoff (`<= 5m` before auto-cancel or expiry).
 */
export function isUrgentAttentionBooking(
  booking: SortableBookingItem,
  nowMs = Date.now(),
): boolean {
  const status = normalizeAppointmentStatus(booking.status);
  if (isTerminalAppointmentStatus(status)) return false;
  if (status === AppointmentStatus.PENDING_ACCEPTANCE) return true;
  return resolveNextActionClock(booking, nowMs).urgent;
}

export interface UrgentAttentionEntry<T extends SortableBookingItem> {
  item: T;
  clock: NextActionClockInfo;
}

/**
 * Selects all urgent items (imminent <=5m cutoffs + Quick Requests) sorted
 * with most imminent deadlines first so owners can act without scrolling.
 */
export function selectUrgentAttentionBookings<T extends SortableBookingItem>(
  items: T[],
  nowMs = Date.now(),
): UrgentAttentionEntry<T>[] {
  const entries: UrgentAttentionEntry<T>[] = [];
  for (const item of items) {
    const status = normalizeAppointmentStatus(item.status);
    if (isTerminalAppointmentStatus(status)) continue;
    const clock = resolveNextActionClock(item, nowMs);
    if (!clock.urgent && status !== AppointmentStatus.PENDING_ACCEPTANCE) continue;
    entries.push({ item, clock });
  }

  return entries.sort((a, b) => {
    if (a.clock.urgent !== b.clock.urgent) return a.clock.urgent ? -1 : 1;
    const aDeadline =
      a.clock.targetMs ?? (new Date(a.item.startAt).getTime() || Number.MAX_SAFE_INTEGER);
    const bDeadline =
      b.clock.targetMs ?? (new Date(b.item.startAt).getTime() || Number.MAX_SAFE_INTEGER);
    if (aDeadline !== bDeadline) return aDeadline - bDeadline;
    return (new Date(a.item.startAt).getTime() || 0) - (new Date(b.item.startAt).getTime() || 0);
  });
}

/**
 * Operational sort:
 * 1) Urgent items (<=5m cutoffs & Quick Requests) ALWAYS float to the top by soonest deadline
 * 2) Active & upcoming appointments follow in chronological order ascending
 * 3) Completed/Cancelled/Rejected visits sink to bottom (most recent first)
 */
export function sortBookingsForDesk<T extends SortableBookingItem>(
  items: T[],
  nowMs = Date.now(),
): T[] {
  return [...items].sort((a, b) => {
    const aTerm = isTerminalAppointmentStatus(a.status);
    const bTerm = isTerminalAppointmentStatus(b.status);
    if (aTerm !== bTerm) return aTerm ? 1 : -1;

    if (!aTerm) {
      const aClock = resolveNextActionClock(a, nowMs);
      const bClock = resolveNextActionClock(b, nowMs);
      const aUrgent =
        aClock.urgent || normalizeAppointmentStatus(a.status) === AppointmentStatus.PENDING_ACCEPTANCE;
      const bUrgent =
        bClock.urgent || normalizeAppointmentStatus(b.status) === AppointmentStatus.PENDING_ACCEPTANCE;

      if (aUrgent !== bUrgent) return aUrgent ? -1 : 1;

      if (aUrgent && bUrgent) {
        if (aClock.urgent !== bClock.urgent) return aClock.urgent ? -1 : 1;
        const aDeadline =
          aClock.targetMs ?? (new Date(a.startAt).getTime() || Number.MAX_SAFE_INTEGER);
        const bDeadline =
          bClock.targetMs ?? (new Date(b.startAt).getTime() || Number.MAX_SAFE_INTEGER);
        if (aDeadline !== bDeadline) return aDeadline - bDeadline;
      }
    }

    const aTime = new Date(a.startAt).getTime() || 0;
    const bTime = new Date(b.startAt).getTime() || 0;
    return aTerm ? bTime - aTime : aTime - bTime;
  });
}

/**
 * Matches bookings that require immediate owner attention or follow-up:
 * Quick Requests (`PENDING_ACCEPTANCE`), Pending Reschedule proposals,
 * or any active cutoff currently inside the <= 5m urgent window.
 */
export function bookingMatchesNeedsAction(
  booking: SortableBookingItem,
  nowMs = Date.now(),
): boolean {
  const status = normalizeAppointmentStatus(booking.status);
  if (isTerminalAppointmentStatus(status)) return false;
  if (
    status === AppointmentStatus.PENDING_ACCEPTANCE ||
    status === AppointmentStatus.PENDING_RESCHEDULE
  ) {
    return true;
  }
  return resolveNextActionClock(booking, nowMs).urgent;
}

export interface NeedsActionBadgeSummary {
  total: number;
  urgentCount: number;
}

export function getNeedsActionBadgeSummary(
  items: SortableBookingItem[],
  nowMs = Date.now(),
): NeedsActionBadgeSummary {
  let total = 0;
  let urgentCount = 0;
  for (const item of items) {
    if (!bookingMatchesNeedsAction(item, nowMs)) continue;
    total += 1;
    if (isUrgentAttentionBooking(item, nowMs)) {
      urgentCount += 1;
    }
  }
  return { total, urgentCount };
}

export interface UpcomingDateChip {
  isoDate: string;
  label: string;
  count: number;
}

export interface UpcomingBookingsSummary {
  totalActive: number;
  todayCount: number;
  bookedCount: number;
  needsAction: NeedsActionBadgeSummary;
  dates: UpcomingDateChip[];
}

/**
 * Summarizes today's active count alongside strictly future (after Today)
 * appointments so Today & Upcoming scope tabs never overlap or duplicate Today.
 */
export function summarizeUpcomingBookings(
  items: BookingRecord[],
  todayIso: string,
  stylistId = '',
  nowMs = Date.now(),
): UpcomingBookingsSummary {
  const countsByDate = new Map<string, number>();
  const futureScoped: BookingRecord[] = [];
  let todayCount = 0;
  let bookedCount = 0;

  for (const b of items) {
    if (stylistId && b.stylist?.id !== stylistId) continue;
    const status = normalizeAppointmentStatus(b.status);
    if (isTerminalAppointmentStatus(status)) continue;

    const dt = new Date(b.startAt);
    const localIso = Number.isNaN(dt.getTime())
      ? String(b.startAt).slice(0, 10)
      : getLocalIsoDate(dt);
    if (localIso < todayIso) continue;

    if (localIso === todayIso) {
      todayCount += 1;
      continue;
    }

    futureScoped.push(b);
    countsByDate.set(localIso, (countsByDate.get(localIso) ?? 0) + 1);
    if (matchesBookingStatusBucket(status, 'UPCOMING')) {
      bookedCount += 1;
    }
  }

  const dates = Array.from(countsByDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([isoDate, count]) => ({
      isoDate,
      label: new Date(`${isoDate}T00:00:00`).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
      }),
      count,
    }));

  return {
    totalActive: futureScoped.length,
    todayCount,
    bookedCount,
    needsAction: getNeedsActionBadgeSummary(futureScoped, nowMs),
    dates,
  };
}

export interface BookingDateBadgeMeta {
  label: string;
  isToday: boolean;
  isUpcoming: boolean;
  badgeClass: string;
}

/**
 * Shared semantic date badge styling for booking & chair queue cards:
 * - Today -> emerald green
 * - Upcoming future date -> warm golden amber
 * - Past date -> muted neutral
 */
export function getBookingDateBadgeMeta(iso: string): BookingDateBadgeMeta | null {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;

  const dateIso = getLocalIsoDate(dt);
  const todayIso = getLocalIsoDate();

  if (dateIso === todayIso) {
    return {
      label: 'Today',
      isToday: true,
      isUpcoming: false,
      badgeClass:
        'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-300',
    };
  }

  const shortDate = dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });

  if (dateIso > todayIso) {
    return {
      label: shortDate,
      isToday: false,
      isUpcoming: true,
      badgeClass:
        'border-amber-500/45 bg-amber-500/14 text-amber-800 dark:border-amber-400/40 dark:bg-amber-500/15 dark:text-amber-200',
    };
  }

  return {
    label: shortDate,
    isToday: false,
    isUpcoming: false,
    badgeClass: 'border-hairline bg-canvas text-ink-muted',
  };
}

export function filterBookings(
  items: BookingRecord[],
  options: {
    searchQuery: string;
    statusBucket: string;
    stylistId: string;
    nowMs?: number;
  },
): BookingRecord[] {
  const q = options.searchQuery.trim().toLowerCase();

  const matched = items.filter((item) => {
    if (options.statusBucket === 'PENDING_ACTION') {
      if (!bookingMatchesNeedsAction(item, options.nowMs)) return false;
    } else if (!matchesBookingStatusBucket(item.status, options.statusBucket)) {
      return false;
    }

    if (options.stylistId && item.stylist?.id !== options.stylistId) {
      return false;
    }

    if (!q) return true;

    const haystacks = [
      item.customer?.name || '',
      item.customer?.phone || '',
      item.appointmentNumber || '',
      item.stylist?.name || '',
      ...item.services.map((s) => s.name),
    ];

    return haystacks.some((h) => h.toLowerCase().includes(q));
  });

  return sortBookingsForDesk(matched, options.nowMs);
}

export function formatProposalCountdown(
  expiresAtIso: string | null | undefined,
  nowMs = Date.now(),
): { text: string; expired: boolean } | null {
  if (!expiresAtIso) return null;
  const targetMs = new Date(expiresAtIso).getTime();
  if (Number.isNaN(targetMs)) return null;

  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) {
    return { text: 'Proposal expired', expired: true };
  }

  const totalSecs = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSecs / 86400);
  const hours = Math.floor((totalSecs % 86400) / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;

  return {
    text:
      days >= 1
        ? `${days}d ${hours}h ${mins}m left`
        : hours > 0
          ? `${hours}h ${mins}m ${String(secs).padStart(2, '0')}s left`
          : `${mins}m ${secs}s left`,
    expired: false,
  };
}

export function canRescheduleBooking(status: string): {
  canInstantMove: boolean;
  canProposeWhatsApp: boolean;
} {
  return {
    canInstantMove: hasBookingAction(status, BookingAction.INSTANT_RESCHEDULE),
    canProposeWhatsApp: hasBookingAction(status, BookingAction.PROPOSE_RESCHEDULE),
  };
}

export function canChangeStylist(status: string): boolean {
  return hasBookingAction(status, BookingAction.CHANGE_STYLIST);
}

export interface NextActionClockInfo {
  actionType: string;
  badgeLabel: string;
  titleLabel: string;
  helperHint?: string;
  countdownText: string | null;
  targetMs: number | null;
  expired: boolean;
  urgent: boolean;
  isCutoffAlert: boolean;
  showCallAction: boolean;
  tone: 'emerald' | 'teal' | 'sky' | 'amber' | 'rose' | 'neutral';
}

function formatReverseDuration(diffMs: number): string {
  const totalSecs = Math.max(0, Math.floor(diffMs / 1000));
  const days = Math.floor(totalSecs / 86400);
  const hrs = Math.floor((totalSecs % 86400) / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  if (days >= 1) return `${days}d ${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h ${mins}m ${String(secs).padStart(2, '0')}s`;
  if (mins > 0) return `${mins}m ${String(secs).padStart(2, '0')}s`;
  return `${secs}s`;
}

/**
 * Resolves clear, human-friendly Next-Action wording, urgent <=5m cutoff
 * highlighting, and Call/Skip eligibility across all 11 lifecycle scenarios.
 */
export function resolveNextActionClock(
  booking: SortableBookingItem,
  nowMs = Date.now(),
): NextActionClockInfo {
  const status = normalizeAppointmentStatus(booking.status);
  const startMs = booking.startAt ? new Date(booking.startAt).getTime() : nowMs;
  const endMs = booking.endAt
    ? new Date(booking.endAt).getTime()
    : startMs + (booking.totalDurationMinutes || 30) * 60_000;

  let actionType = booking.nextActionType ? booking.nextActionType.toUpperCase() : '';
  let targetMs: number | null = booking.nextActionAt
    ? new Date(booking.nextActionAt).getTime()
    : null;

  if (!actionType || !targetMs || Number.isNaN(targetMs)) {
    if (isTerminalAppointmentStatus(status)) {
      actionType = AppointmentActionType.NONE;
      targetMs = null;
    } else if (
      status === AppointmentStatus.SEATED_IN_CHAIR ||
      status === AppointmentStatus.CHECKED_IN ||
      status === AppointmentStatus.ON_THE_WAY
    ) {
      actionType = AppointmentActionType.AUTO_COMPLETE;
      targetMs = endMs;
    } else if (status === AppointmentStatus.CONFIRMED) {
      const arrivalLeadMs = 15 * 60 * 1000;
      if (nowMs >= startMs - arrivalLeadMs) {
        actionType = AppointmentActionType.AUTO_COMPLETE;
        targetMs = endMs;
      } else {
        actionType = AppointmentActionType.ARRIVAL_15M;
        targetMs = startMs - arrivalLeadMs;
      }
    } else if (status === AppointmentStatus.BOOKED) {
      const reminder2hLeadMs = 120 * 60 * 1000;
      const cutoff60mLeadMs = 60 * 60 * 1000;
      if (nowMs < startMs - reminder2hLeadMs) {
        actionType = AppointmentActionType.REMINDER_2H;
        targetMs = startMs - reminder2hLeadMs;
      } else {
        actionType = AppointmentActionType.CUTOFF_60M;
        targetMs = startMs - cutoff60mLeadMs;
      }
    } else if (status === AppointmentStatus.PENDING_ACCEPTANCE) {
      actionType = AppointmentActionType.CUTOFF_5M;
      if (booking.expiresAt) {
        targetMs = new Date(booking.expiresAt).getTime();
      } else if (booking.createdAt) {
        const createdMs = new Date(booking.createdAt).getTime();
        targetMs = Number.isNaN(createdMs)
          ? null
          : Math.min(createdMs + 5 * 60 * 1000, startMs);
      } else {
        targetMs = null;
      }
    } else if (status === AppointmentStatus.PENDING_RESCHEDULE) {
      actionType = 'PROPOSAL_EXPIRY';
      targetMs = booking.expiresAt
        ? new Date(booking.expiresAt).getTime()
        : null;
    } else {
      actionType = AppointmentActionType.NONE;
      targetMs = null;
    }
  }

  let badgeLabel = 'Next Step';
  let titleLabel = 'Scheduled booking';
  let helperHint: string | undefined;
  let tone: NextActionClockInfo['tone'] = 'neutral';
  let isCutoffAlert = false;
  let showCallAction = false;

  // Handle Pending Reschedule & Quick Request explicitly even when backend shares CUTOFF_60M / CUTOFF_5M
  if (status === AppointmentStatus.PENDING_RESCHEDULE) {
    const proposedDisplay = booking.proposedStartAt
      ? new Date(booking.proposedStartAt).toLocaleTimeString('en-US', {
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        })
      : '';
    badgeLabel = 'Pending Reschedule';
    titleLabel = proposedDisplay
      ? `New slot ${proposedDisplay} sent on WhatsApp`
      : 'New slot time sent on WhatsApp';
    helperHint = 'Waiting for client reply — auto-cancels when timer ends';
    tone = 'amber';
    isCutoffAlert = true;
    showCallAction = true;
  } else if (status === AppointmentStatus.PENDING_ACCEPTANCE) {
    badgeLabel = 'Quick Request';
    titleLabel = 'Tap Accept before timer runs out';
    tone = 'amber';
    isCutoffAlert = true;
    showCallAction = true;
  } else {
    switch (actionType) {
      case AppointmentActionType.REMINDER_2H:
        badgeLabel = 'Next Reminder';
        titleLabel = '2h WhatsApp check sends in';
        tone = 'sky';
        break;
      case AppointmentActionType.ARRIVAL_15M:
        badgeLabel = 'Next Reminder';
        titleLabel = '15m arrival check sends in';
        tone = 'sky';
        break;
      case AppointmentActionType.CUTOFF_60M:
        badgeLabel = 'Client Confirmation Pending';
        titleLabel = 'Auto-cancels if no WhatsApp reply';
        helperHint = 'Call client to confirm, or tap Confirm Slot to keep booking';
        tone = 'amber';
        isCutoffAlert = true;
        showCallAction = true;
        break;
      case AppointmentActionType.CUTOFF_10M:
        badgeLabel = 'Arrival Reply Pending';
        titleLabel = 'Auto-cancels if no arrival reply';
        helperHint = 'Call client to check ETA, or tap Mark On The Way';
        tone = 'amber';
        isCutoffAlert = true;
        showCallAction = true;
        break;
      case AppointmentActionType.AUTO_COMPLETE:
        badgeLabel = 'Complete in';
        if (status === AppointmentStatus.SEATED_IN_CHAIR) {
          titleLabel = 'Chair wraps up automatically';
          tone = 'emerald';
        } else if (status === AppointmentStatus.CHECKED_IN) {
          titleLabel = 'Waiting at desk — seat client';
          tone = 'teal';
        } else if (status === AppointmentStatus.ON_THE_WAY) {
          titleLabel = 'Client on the way — slot ends';
          tone = 'teal';
        } else {
          titleLabel = 'Confirmed visit — check in soon';
          tone = 'teal';
        }
        break;
      default:
        badgeLabel = status === AppointmentStatus.COMPLETED ? 'Done' : 'Closed';
        titleLabel =
          status === AppointmentStatus.COMPLETED
            ? 'Visit completed'
            : 'Booking closed';
        tone = status === AppointmentStatus.COMPLETED ? 'emerald' : 'rose';
        break;
    }
  }

  if (!targetMs || Number.isNaN(targetMs)) {
    return {
      actionType,
      badgeLabel,
      titleLabel,
      helperHint,
      countdownText: null,
      targetMs: null,
      expired: false,
      urgent: false,
      isCutoffAlert,
      showCallAction,
      tone,
    };
  }

  const diffMs = targetMs - nowMs;
  const expired = diffMs <= 0;
  const urgent = isCutoffAlert && diffMs <= URGENT_CUTOFF_THRESHOLD_MS;

  const expiredLabel =
    status === AppointmentStatus.PENDING_ACCEPTANCE
      ? 'Closing...'
      : isCutoffAlert
        ? 'Closing...'
        : 'Due now';

  return {
    actionType,
    badgeLabel,
    titleLabel,
    helperHint,
    countdownText: expired ? expiredLabel : formatReverseDuration(diffMs),
    targetMs,
    expired,
    urgent,
    isCutoffAlert,
    showCallAction,
    tone: urgent ? 'rose' : tone,
  };
}
