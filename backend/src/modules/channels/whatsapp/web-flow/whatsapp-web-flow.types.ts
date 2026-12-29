import { ServiceGender } from '@prisma/client';

/**
 * Encrypted self-contained payload embedded inside the 24-hour WhatsApp Web-Flow link.
 * Survives server and Redis restarts while keeping customerPhone private and tamper-proof.
 */
export interface WhatsAppWebFlowTokenPayload {
  nonce: string;
  salonId: string;
  salonSlug: string;
  customerPhone: string;
  phoneNumberId: string;
  conversationId: string;
  exp: number; // Epoch ms (+24h from creation)
}

export interface WhatsAppWebFlowReceiptItem {
  name: string;
  price: number;
  durationMinutes: number;
}

export interface WhatsAppWebFlowReceipt {
  appointmentId: string;
  appointmentNumber: string;
  status: string;
  isPendingAcceptance: boolean;
  salonName: string;
  salonPhone?: string | null;
  salonAddress?: string | null;
  directionsUrl?: string | null;
  whatsappBookingUrl?: string | null;
  serviceNames: string[];
  items?: WhatsAppWebFlowReceiptItem[];
  totalDurationMinutes: number;
  totalPrice: number;
  stylistName: string;
  date: string;
  startTime: string;
  displayDate: string;
  displayTime: string;
  customerName: string;
  confirmedAt: string;
}

export interface WhatsAppWebFlowSessionResponse {
  status: 'ACTIVE' | 'CONSUMED' | 'BLOCKED' | 'ACTIVE_BOOKING_EXISTS';
  expiresAt: string;
  maskedPhone?: string;
  customerName?: string | null;
  savedGender?: ServiceGender | null;
  blockReason?: string;
  activeAppointment?: {
    id: string;
    appointmentNumber?: string;
    salonName: string;
    serviceName: string;
    displayDate: string;
    displayTime: string;
    status: string;
  };
  receipt?: WhatsAppWebFlowReceipt;
  salon?: {
    id: string;
    name: string;
    slug: string;
    city?: string | null;
    address?: string | null;
    phone?: string | null;
    logoUrl?: string | null;
    timezone: string;
    maxAdvanceDays: number;
    allowSpecificStylist: boolean;
    todayHoursText?: string | null;
    directionsUrl?: string | null;
    whatsappDisplayPhoneNumber?: string | null;
    availableGenders: ServiceGender[];
    requireGenderSelection: boolean;
    categories: Array<{
      id: string;
      name: string;
      icon?: string | null;
      description?: string | null;
    }>;
    services: Array<{
      id: string;
      name: string;
      description?: string | null;
      price: number;
      durationMinutes: number;
      category: string;
      categoryIcon?: string | null;
      categoryId: string | null;
      targetGender: ServiceGender;
    }>;
    stylists: Array<{
      id: string;
      name: string;
      profileImageUrl?: string | null;
      serviceIds: string[];
    }>;
  };
}

