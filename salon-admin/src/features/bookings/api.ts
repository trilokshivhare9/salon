import { ENDPOINTS } from '@/config/endpoints';
import { apiRequest } from '@/lib/http/http-client';
import type {
  AvailabilitySlot,
  BookingRecord,
  CustomerDetail,
  CustomerListPayload,
} from '@/features/bookings/types';
import {
  appointmentsRangeQuerySchema,
  availabilityQuerySchema,
  customerDetailSchema,
  customerListPayloadSchema,
  customerNotesSchema,
  customerStrikesSchema,
  instantRescheduleSchema,
  proposeRescheduleSchema,
  reassignStylistSchema,
} from '@/features/bookings/schemas';
import { normalizeAppointmentRecord } from '@/features/bookings/utils/normalize-appointment';

function parseWithContext<T>(
  schema: { safeParse: (input: unknown) => { success: boolean; data?: T; error?: { issues: Array<{ message: string }> } } },
  input: unknown,
  fallbackMessage: string,
): T {
  const result = schema.safeParse(input);
  if (!result.success || result.data === undefined) {
    throw new Error(result.error?.issues[0]?.message || fallbackMessage);
  }
  return result.data;
}

export const bookingsApi = {
  async getAppointmentsRange(params: {
    startDate: string;
    endDate: string;
    stylistId?: string;
    status?: string;
  }): Promise<BookingRecord[]> {
    const query = parseWithContext(
      appointmentsRangeQuerySchema,
      params,
      'Invalid appointment date range filter.',
    );

    const raw = await apiRequest<unknown>(
      ENDPOINTS.APPOINTMENTS.LIST(query),
      { method: 'GET' },
    );

    const list = Array.isArray(raw)
      ? raw
      : raw && typeof raw === 'object' && Array.isArray((raw as { items?: unknown[] }).items)
        ? (raw as { items: unknown[] }).items
        : [];

    return list.map(normalizeAppointmentRecord);
  },

  async getAppointmentDetail(id: string): Promise<BookingRecord> {
    if (!id.trim()) {
      throw new Error('Appointment ID is required.');
    }
    const raw = await apiRequest<unknown>(ENDPOINTS.APPOINTMENTS.DETAIL(id), {
      method: 'GET',
    });
    return normalizeAppointmentRecord(raw);
  },

  async getAvailableSlots(params: {
    salonSlug: string;
    serviceId: string;
    serviceIds?: string[];
    date: string;
    stylistId?: string;
    minLeadTimeMinutes?: number;
    excludeAppointmentId?: string;
    stepMinutes?: number;
  }): Promise<{
    slots: AvailabilitySlot[];
    serviceDurationMinutes?: number;
    status?: string;
    statusReason?: string;
    message?: string;
  }> {
    const query = parseWithContext(
      availabilityQuerySchema,
      params,
      'Missing required availability lookup fields.',
    );

    const res = await apiRequest<{
      availableSlots?: AvailabilitySlot[];
      serviceDurationMinutes?: number;
      status?: string;
      statusReason?: string;
      message?: string;
    }>(
      ENDPOINTS.BOOKING.AVAILABILITY({
        slug: query.salonSlug,
        serviceId: query.serviceId,
        serviceIds: query.serviceIds,
        date: query.date,
        staffId: query.stylistId,
        minLeadTimeMinutes: query.minLeadTimeMinutes,
        excludeAppointmentId: query.excludeAppointmentId,
        stepMinutes: query.stepMinutes,
      }),
      { method: 'GET' },
    );

    return {
      slots: Array.isArray(res?.availableSlots) ? res.availableSlots : [],
      serviceDurationMinutes: res?.serviceDurationMinutes,
      status: res?.status,
      statusReason: res?.statusReason,
      message: res?.message,
    };
  },

  rescheduleInstant(
    id: string,
    payload: { newDate: string; newStartTime: string; stylistId?: string },
  ) {
    const body = parseWithContext(
      instantRescheduleSchema,
      payload,
      'Invalid reschedule request details.',
    );

    return apiRequest<unknown>(ENDPOINTS.APPOINTMENTS.RESCHEDULE(id), {
      method: 'POST',
      body,
    });
  },

  proposeWhatsAppReschedule(
    id: string,
    payload: { newStartAt: string; newEndAt: string; proposedStylistId?: string },
  ) {
    const body = parseWithContext(
      proposeRescheduleSchema,
      payload,
      'Invalid WhatsApp reschedule proposal details.',
    );

    return apiRequest<unknown>(ENDPOINTS.APPOINTMENTS.PROPOSE_RESCHEDULE(id), {
      method: 'PATCH',
      body,
    });
  },

  reassignStylist(
    id: string,
    payload: { stylistId: string; reason?: string },
  ) {
    const body = parseWithContext(
      reassignStylistSchema,
      payload,
      'Select a valid specialist.',
    );

    return apiRequest<unknown>(ENDPOINTS.APPOINTMENTS.REASSIGN_STYLIST(id), {
      method: 'PATCH',
      body,
    });
  },
};

export const customersApi = {
  async getCustomers(params: {
    search?: string;
    segment?: string;
    sort?: string;
    page?: number;
    limit?: number;
  }): Promise<CustomerListPayload> {
    const raw = await apiRequest<unknown>(ENDPOINTS.CUSTOMERS.LIST(params), {
      method: 'GET',
    });
    const normalized = Array.isArray(raw)
      ? {
          data: raw,
          meta: {
            total: raw.length,
            page: params.page ?? 1,
            limit: params.limit ?? 50,
            totalPages: 1,
          },
        }
      : raw;

    return parseWithContext(
      customerListPayloadSchema,
      normalized,
      'Unexpected client directory response format.',
    );
  },

  async getCustomerById(
    id: string,
    params?: { appointmentsPage?: number; appointmentsLimit?: number },
  ): Promise<CustomerDetail> {
    if (!id.trim()) {
      throw new Error('Customer ID is required.');
    }
    const raw = await apiRequest<unknown>(ENDPOINTS.CUSTOMERS.DETAIL(id, params), {
      method: 'GET',
    });
    return parseWithContext(
      customerDetailSchema,
      raw,
      'Unexpected client profile response format.',
    );
  },

  updateCustomerNotes(id: string, notes: string) {
    if (!id.trim()) {
      throw new Error('Customer ID is required.');
    }
    const body = parseWithContext(
      customerNotesSchema,
      { notes },
      'Salon note must be 500 characters or fewer.',
    );

    return apiRequest<{
      message?: string;
      customer?: { id: string; notes: string | null };
    }>(ENDPOINTS.CUSTOMERS.NOTES(id), {
      method: 'PATCH',
      body,
    });
  },

  unblockCustomer(id: string) {
    if (!id.trim()) {
      throw new Error('Customer ID is required.');
    }
    return apiRequest<unknown>(ENDPOINTS.CUSTOMERS.UNBLOCK(id), {
      method: 'PATCH',
      body: {},
    });
  },

  updateCustomerStrikes(
    id: string,
    payload: { yearlyNoShowCount: number; isBookingBlocked: boolean },
  ) {
    const body = parseWithContext(
      customerStrikesSchema,
      payload,
      'Invalid strike update payload.',
    );

    return apiRequest<unknown>(ENDPOINTS.CUSTOMERS.STRIKES(id), {
      method: 'PATCH',
      body,
    });
  },
};
