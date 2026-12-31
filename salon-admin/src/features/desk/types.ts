export interface QueueItemService {
  id: string;
  serviceId: string | null;
  name: string;
  durationMinutes: number;
  price: number;
  orderIndex?: number;
}

export interface QueueItemCustomer {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
}

export interface QueueItemStylist {
  id: string;
  name: string;
  avatarUrl?: string | null;
  colorCode?: string;
}

export interface QueueItem {
  id: string;
  appointmentNumber: string;
  status: string;
  source: string;
  bookingType?: string;
  startAt: string;
  endAt: string;
  proposedStartAt?: string | null;
  proposedEndAt?: string | null;
  expiresAt?: string | null;
  nextActionType?: string | null;
  nextActionAt?: string | null;
  clientEtaStatus?: string | null;
  customer: QueueItemCustomer;
  stylist: QueueItemStylist | null;
  services: QueueItemService[];
  totalDurationMinutes: number;
  totalPrice: number;
  cancellationReason?: string | null;
  cancelledAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  notes?: string | null;
}

export interface QueueSummary {
  inChair: number;
  checkedIn: number;
  upcoming: number;
  completed: number;
  cancelled: number;
}

export interface QueuePagination {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface QueuePayload {
  items: QueueItem[];
  queueSummary: QueueSummary;
  pagination: QueuePagination;
}

export interface StaffMember {
  id: string;
  name: string;
  role?: string | null;
  specialization?: string | null;
  status?: string;
  operationalStatus?: string;
  statusLabel?: string;
  statusReason?: string;
  statusMetadata?: {
    startTime?: string | null;
    endTime?: string | null;
    customerName?: string;
    breakWindow?: { start: string; end: string; name?: string };
    closureReason?: string;
  } | null;
  services?: Array<{ serviceId?: string; service?: { id?: string; name?: string } }>;
  workingHours?: Array<{
    dayOfWeek: string;
    isClosed?: boolean;
    isOff?: boolean;
    startTime?: string;
    endTime?: string;
  }>;
  breaks?: Array<{ dayOfWeek?: string; days?: string[]; startTime?: string; endTime?: string }>;
  absences?: Array<{ status: string; startDate: string; endDate?: string }>;
}

export interface CatalogService {
  id: string;
  name: string;
  category?: string | null;
  categoryId?: string | null;
  serviceCategory?: {
    id?: string;
    name?: string;
    icon?: string | null;
  } | null;
  gender?: string | null;
  targetGender?: string | null;
  durationMinutes: number;
  price: number | string;
  status?: string;
  isActive?: boolean;
  description?: string | null;
}

export interface SalonProfile {
  id: string;
  name: string;
  slug: string;
  salonCode?: string | null;
  city?: string | null;
  address?: string | null;
  status?: string;
  whatsappMode?: string;
  whatsappBookingUrl?: string | null;
  whatsappDisplayPhoneNumber?: string | null;
  googleReviewUrl?: string | null;
  timezone?: string | null;
  createdAt?: string | null;
  workingHours?: Array<{
    dayOfWeek: string;
    isClosed?: boolean;
    isOff?: boolean;
    startTime?: string;
    endTime?: string;
  }>;
  _count?: {
    stylists?: number;
    services?: number;
    appointments?: number;
  };
}

export interface EligibleAddonBlocker {
  type: 'APPOINTMENT' | 'BREAK' | 'CLOSING' | 'ABSENCE' | 'CLOSURE' | 'NONE';
  title: string;
  timeStr: string | null;
}

export interface EligibleAddonService {
  id: string;
  name: string;
  durationMinutes: number;
  price: number;
  categoryId?: string | null;
  categoryName?: string | null;
  categoryIcon?: string | null;
  isEligible: boolean;
  alreadyAdded?: boolean;
  skillMismatch?: boolean;
  projectedEndTimeStr?: string | null;
  remainingAfter?: number;
  reason?: string;
}

export interface EligibleAddonsPayload {
  appointmentId: string;
  currentEndAt?: string | null;
  currentEndTimeStr?: string | null;
  stylist?: {
    id: string;
    name: string;
    profileImageUrl?: string | null;
  } | null;
  maxContinuousMinutes: number;
  blocker: EligibleAddonBlocker;
  eligibleCount: number;
  totalCount: number;
  services: EligibleAddonService[];
}

export interface DashboardSummary {
  date?: string;
  timezone?: string;
  todayRevenue: number;
  todayAppointments?: QueueItem[];
  storeAlert: {
    isClosedToday: boolean;
    closureType: string | null;
    closureReason: string | null;
    salonStatus: string;
  };
  pulse: {
    todayRevenue: number;
    totalBooked: number;
    inQueue: number;
    inChair: number;
    completed: number;
    cancelled: number;
    pendingRequestsCount: number;
    floorCapacity?: {
      onDutyStaff: number;
      availableStaff: number;
    };
  };
  quickRequests?: QueueItem[];
  staffSummary?: {
    total: number;
    free: number;
    inChair: number;
    onBreak: number;
    offDuty: number;
  };
  servicesSummary?: {
    activeCount: number;
  };
  whatsappQuota?: {
    limit: number;
    used: number;
    remaining: number;
    percentUsed: number;
  };
}

export interface WalkInQualifiedStylist {
  id: string;
  name: string;
  operationalStatus: string;
  statusLabel: string | null;
  statusReason: string | null;
  earliestSlotTime?: string | null;
}

export interface WalkInAvailableSlot {
  startTime: string;
  endTime: string;
  isoStartTime: string;
  isoEndTime: string;
  availableStaffCount: number;
  eligibleStaffIds: string[];
  isSqueezed?: boolean;
  squeezedMinutes?: number;
}

export interface WalkInDateOption {
  date: string;
  label: string;
  subLabel: string;
}

export interface WalkInAvailabilityResponse {
  date: string;
  todayDate?: string;
  salonTimezone: string;
  availableDates?: WalkInDateOption[];
  serviceDurationMinutes: number;
  status: string;
  statusReason?: string;
  qualifiedStylists: WalkInQualifiedStylist[];
  availableSlots: WalkInAvailableSlot[];
}
