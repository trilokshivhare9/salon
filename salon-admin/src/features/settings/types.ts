export type StoreSettingsTab = 'qr' | 'profile' | 'policies' | 'security';

export interface PersonalProfileOwner {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: string;
  status?: string;
  createdAt?: string;
}

export interface PersonalProfileSalon {
  id: string;
  name: string;
  slug: string;
  salonCode?: string | null;
  whatsappMode?: string;
  whatsappBookingUrl?: string | null;
  whatsappDisplayPhoneNumber?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  googleMapsUrl?: string | null;
  googleReviewUrl?: string | null;
  locationType?: string | null;
  timezone?: string | null;
  description?: string | null;
  status?: string;
  maxAdvanceDays?: number;
  cancelWindowHours?: number;
  allowSpecificStylist?: boolean;
  autoCancelOn15mNoReply?: boolean;
  _count?: {
    stylists?: number;
    services?: number;
    appointments?: number;
  };
}

export interface StoreSettingsData {
  owner: PersonalProfileOwner;
  salon: PersonalProfileSalon;
}

export interface UpdatePersonalProfilePayload {
  owner?: {
    name?: string;
    email?: string;
  };
  salon?: {
    name?: string;
    city?: string;
    state?: string;
    address?: string;
    pincode?: string;
    latitude?: number;
    longitude?: number;
    googleMapsUrl?: string;
    googleReviewUrl?: string;
    locationType?: string;
  };
}

export interface UpdateSalonProfilePayload {
  name?: string;
  description?: string;
  maxAdvanceDays?: number;
  cancelWindowHours?: number;
  allowSpecificStylist?: boolean;
  autoCancelOn15mNoReply?: boolean;
  googleReviewUrl?: string;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export interface ParsedAddressParts {
  street: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
}

export interface WhatsAppQrInfo {
  isShared: boolean;
  mode: string;
  salonCode: string;
  bookingUrl: string;
  whatsappUrl: string;
  hasWaUrl: boolean;
  targetUrl: string;
  shareUrl: string;
  displayPhone: string;
  step2Text: string;
  badgeLabel: string;
}

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  tone: 'neutral' | 'rose' | 'amber' | 'brand';
  minLengthMet: boolean;
  hasUppercaseOrDigit: boolean;
  hasSymbol: boolean;
}

export interface DetectedGpsLocation {
  latitude: number;
  longitude: number;
  googleMapsUrl: string;
  locationType: 'GPS' | 'NETWORK_IP';
  street: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
}
