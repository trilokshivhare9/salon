import type { QueueItem, QueueItemService } from '@/features/desk/types';
import type { AppointmentFeedbackSummary } from '@/features/reviews/types';

export type BookingsMainTab = 'schedule' | 'clients';

export type BookingDatePreset =
  | 'day'
  | 'tomorrow'
  | 'next7d'
  | 'upcoming30d'
  | 'past7d'
  | 'custom';

export type BookingsViewMode = 'agenda' | 'grid';

export type RescheduleMode = 'instant' | 'propose';

export interface BookingRecord extends QueueItem {
  serviceId?: string | null;
  expiresAt?: string | null;
  nextActionType?: string | null;
  nextActionAt?: string | null;
  clientEtaStatus?: string | null;
  reminder2hSentAt?: string | null;
  reminder10mSentAt?: string | null;
  lateFollowUpSentAt?: string | null;
  cancelledBy?: string | null;
  cancelledAt?: string | null;
  penaltyApplied?: boolean;
  createdAt?: string | null;
  updatedAt?: string | null;
  customerStrikes?: number;
  customerBlocked?: boolean;
  customerLastNoShowDate?: string | null;
  customerNotes?: string | null;
  stylistSpecialization?: string | null;
  stylistPhone?: string | null;
  feedback?: AppointmentFeedbackSummary | null;
  services: Array<QueueItemService & { category?: string | null }>;
}

export interface AvailabilitySlot {
  startTime: string;
  endTime?: string;
  isoStartTime?: string;
  isoEndTime?: string;
  eligibleStaffIds?: string[];
  availableStaffCount?: number;
  availableStaff?: Array<{ id: string; name: string }>;
}

export type StrikeTier = 'CLEAN' | 'WARNING' | 'BLOCKED';

export type LoyaltyTier = 'VIP' | 'GOLD' | 'RETURNING' | 'NEW';

export type RetentionHealth =
  | 'ON_TRACK'
  | 'DUE_SOON'
  | 'OVERDUE'
  | 'BLOCKED'
  | 'NEW';

export type CustomerDirectoryFilter =
  | 'ALL'
  | 'VIP'
  | 'REPEAT'
  | 'ATTENTION'
  | 'BLOCKED';

export type CustomerDirectorySort =
  | 'HIGHLIGHTED'
  | 'FREQUENT'
  | 'SPEND'
  | 'RECENT'
  | 'STRIKES';

export interface ClientSalonStats {
  completedVisits: number;
  upcomingVisits: number;
  cancelledCount: number;
  totalSpend: number;
  avgTicket: number;
  lastVisitAt: string | null;
  avgVisitGapDays: number | null;
  topService: string | null;
  topStylist: string | null;
}

export interface CustomerRecord {
  id: string;
  userId?: string;
  salonId?: string;
  name: string;
  phone: string;
  email?: string | null;
  status?: string;
  notes?: string | null;
  yearlyNoShowCount: number;
  lastNoShowDate?: string | null;
  isBookingBlocked: boolean;
  createdAt?: string;
  stats?: ClientSalonStats;
}

export interface CustomerHistoryBooking {
  id: string;
  appointmentNumber?: string;
  status: string;
  source?: string;
  startAt: string;
  endAt?: string;
  price: number;
  cancellationReason?: string | null;
  penaltyApplied?: boolean;
  notes?: string | null;
  isShowcaseSample?: boolean;
  service?: { id: string; name: string; durationMinutes?: number; price?: number } | null;
  serviceNameSnapshot?: string | null;
  stylist?: { id: string; name: string } | null;
  feedback?: AppointmentFeedbackSummary | null;
  services?: Array<{
    id?: string;
    serviceId?: string | null;
    serviceNameSnapshot?: string | null;
    durationMinutes?: number;
    price?: number;
    service?: { id?: string; name: string } | null;
  }>;
}

export interface CustomerTopServiceItem {
  name: string;
  count: number;
  spend: number;
}

export interface CustomerDetail extends CustomerRecord {
  appointments: CustomerHistoryBooking[];
  topServices?: CustomerTopServiceItem[];
  appointmentsMeta?: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface CustomerDirectorySummary {
  allCount: number;
  vipCount?: number;
  repeatCount: number;
  attentionCount: number;
  blockedCount: number;
}

export interface CustomerListPayload {
  data: CustomerRecord[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    summary?: CustomerDirectorySummary;
  };
}
