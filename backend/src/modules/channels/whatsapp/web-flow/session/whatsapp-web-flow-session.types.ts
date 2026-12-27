import { WhatsAppWebFlowReceipt } from '../whatsapp-web-flow.types';

export type WebFlowSessionStatus = 'ACTIVE' | 'CONSUMED' | 'REVOKED' | 'EXPIRED';

export type WebFlowSessionIntent = 'BOOK' | 'WALKIN' | 'RESCHEDULE' | 'ADD_SERVICE';

/**
 * Extensible metadata attached to a booking session for future feature variations
 * (e.g., pre-selected categories/services, walk-in flags, campaign source).
 */
export interface WebFlowSessionMetadata {
  preferredGender?: string;
  preselectedCategoryId?: string;
  preselectedServiceIds?: string[];
  preferredStylistId?: string;
  sourceChannel?: string;
  [key: string]: unknown;
}

export interface CreateWebFlowSessionInput {
  salonId: string;
  salonSlug: string;
  customerPhone: string;
  phoneNumberId?: string;
  conversationId: string;
  intent?: WebFlowSessionIntent;
  metadata?: WebFlowSessionMetadata | null;
  revokePrevious?: boolean;
}

/**
 * Canonical resolved session record returned by WhatsAppWebFlowSessionService.
 * Note: Raw opaque tokens are never persisted or exposed inside this object.
 */
export interface WebFlowSessionRecord {
  id: string;
  tokenHash: string;
  nonce: string; // Equals tokenHash for opaque sessions, or AES nonce for legacy links
  salonId: string;
  salonSlug: string;
  customerPhone: string;
  phoneNumberId: string;
  conversationId: string;
  intent: WebFlowSessionIntent;
  metadata?: WebFlowSessionMetadata | null;
  status: WebFlowSessionStatus;
  exp: number;
  appointmentId?: string | null;
  receipt?: WhatsAppWebFlowReceipt | null;
  isLegacy?: boolean;
}
