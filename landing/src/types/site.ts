export interface FeaturedSalonItem {
  name: string;
  city: string;
  salonCode: string;
}

export interface PlatformStatsSnapshot {
  registeredSalons: number;
  totalCustomers: number;
  totalAppointments: number;
  activeServices: number;
  featuredSalons?: FeaturedSalonItem[];
  updatedAt?: string;
}

export interface FeatureItem {
  id: string;
  title: string;
  description: string;
  badge: string;
  visualTag?: string;
  accent?: 'emerald' | 'sky' | 'violet' | 'amber' | 'rose' | 'teal';
  icon: 'MessageSquare' | 'Scissors' | 'ShieldCheck' | 'Zap' | 'BellRing' | 'Sparkles';
}

export interface WorkflowStep {
  step: string;
  title: string;
  description: string;
  highlight: string;
}

export interface ComparisonRow {
  topic: string;
  before: string;
  after: string;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export type DayOfWeekKey =
  | 'MONDAY'
  | 'TUESDAY'
  | 'WEDNESDAY'
  | 'THURSDAY'
  | 'FRIDAY'
  | 'SATURDAY'
  | 'SUNDAY';

export type LocationCaptureType = 'GPS' | 'MAPS_PIN' | 'MANUAL';

export interface RegisterSalonDaySchedule {
  dayOfWeek: DayOfWeekKey;
  isClosed: boolean;
  startTime?: string;
  endTime?: string;
}

export interface RegisterSalonBreak {
  title: string;
  startTime: string;
  endTime: string;
  days?: DayOfWeekKey[];
}

export interface RegisterSalonPayload {
  name: string;
  city: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  googleMapsUrl?: string;
  locationType?: LocationCaptureType;
  openTime?: string;
  closeTime?: string;
  closedDay?: string;
  schedule?: RegisterSalonDaySchedule[];
  breaks?: RegisterSalonBreak[];
  salonCode?: string;
  ownerName: string;
  phone: string;
  email: string;
  emailVerificationToken: string;
  password: string;
  website?: string;
}

export interface SendRegistrationOtpResult {
  success: boolean;
  maskedEmail: string;
  expiresInSeconds: number;
  cooldownSeconds: number;
}

export interface ConfirmRegistrationOtpResult {
  verified: boolean;
  emailVerificationToken: string;
  expiresInSeconds: number;
}

export interface CheckSalonCodeResult {
  code: string;
  available: boolean;
  reason?: 'INVALID_FORMAT' | 'RESERVED' | 'TAKEN';
  message: string;
  suggestions: string[];
}

export interface RegisterSalonResult {
  id: string;
  name: string;
  slug: string;
  salonCode: string;
  ownerName: string;
  email: string;
  phone: string;
  city: string;
  status: string;
  whatsappMode: string;
  welcomeEmailSent?: boolean;
}
