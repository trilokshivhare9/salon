export type ServiceTargetGender = 'MALE' | 'FEMALE' | 'UNISEX' | 'KIDS';

export type ServiceStatusFilter = 'ALL' | 'ACTIVE' | 'PAUSED' | 'UNASSIGNED';

export interface ServiceCategoryRecord {
  id: string;
  name: string;
  icon: string;
  sortOrder: number;
  servicesCount: number;
}

export interface ServiceAssignedStylist {
  id: string;
  name: string;
  specialization?: string | null;
  status?: string;
}

export interface ServiceRecord {
  id: string;
  name: string;
  description: string | null;
  price: number;
  durationMinutes: number;
  category: string;
  categoryId: string | null;
  categoryIcon: string;
  targetGender: ServiceTargetGender;
  status: 'ACTIVE' | 'INACTIVE';
  stylists: ServiceAssignedStylist[];
  stylistsCount: number;
  createdAt?: string | null;
}

export interface AiExtractedService {
  tempId: string;
  selected: boolean;
  name: string;
  category: string;
  price: number;
  durationMinutes: number;
  targetGender: ServiceTargetGender;
  description: string;
}

export interface ServicesFilterState {
  searchQuery: string;
  category: string; // 'ALL' | category name
  gender: 'ALL' | ServiceTargetGender;
  statusFilter: ServiceStatusFilter;
}

export interface ServicesKpiSummary {
  total: number;
  active: number;
  paused: number;
  categoriesCount: number;
  unassignedCount: number;
}

export interface ServiceTrendPoint {
  key: string;
  label: string;
  fullLabel: string;
  bookings: number;
  completedBookings: number;
  activeBookings: number;
  revenue: number;
}

export interface ServiceStylistPerformance {
  id: string;
  name: string;
  bookings: number;
  revenue: number;
  sharePct: number;
  isAssigned: boolean;
}

export interface ServiceChannelMetric {
  channel: 'WhatsApp' | 'Walk-In' | 'Quick Book';
  bookings: number;
  sharePct: number;
}

export interface ServiceRecentBooking {
  id: string;
  appointmentNumber?: string;
  clientName: string;
  stylistName: string;
  startAt: string;
  status: string;
  source: string;
  linePrice: number;
  visitTotalPrice: number;
  lineCount: number;
}

export interface ServiceDetailInsights {
  totalBookings: number;
  completedBookings: number;
  activeBookings: number;
  cancelledBookings: number;
  totalRevenue: number;
  completionRatePct: number;
  assignedStylistsCount: number;
  totalActiveStylists: number;
  floorCoveragePct: number;
  trendSeries: ServiceTrendPoint[];
  stylistPerformance: ServiceStylistPerformance[];
  channelSplit: ServiceChannelMetric[];
  recentBookings: ServiceRecentBooking[];
}

export interface ServiceMenuBookingStats {
  countsByServiceId: Record<string, { bookings: number; completedRevenue: number }>;
  topServiceIds: Set<string>;
}
