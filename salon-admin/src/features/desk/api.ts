import { ENDPOINTS } from '@/config/endpoints';
import { apiRequest } from '@/lib/http/http-client';
import type {
  CatalogService,
  DashboardSummary,
  EligibleAddonService,
  EligibleAddonsPayload,
  QueueItem,
  QueuePayload,
  SalonProfile,
  StaffMember,
  WalkInAvailabilityResponse,
} from '@/features/desk/types';

function unwrapArray<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (raw && typeof raw === 'object') {
    const rec = raw as Record<string, unknown>;
    if (Array.isArray(rec.items)) return rec.items as T[];
    if (Array.isArray(rec.staff)) return rec.staff as T[];
    if (Array.isArray(rec.services)) return rec.services as T[];
  }
  return [];
}

export const deskApi = {
  getDashboardSummary(date?: string): Promise<DashboardSummary> {
    return apiRequest<DashboardSummary>(ENDPOINTS.REPORTS.DASHBOARD(date), { method: 'GET' });
  },

  getQueue(params: {
    date: string;
    status?: string;
    stylistId?: string;
    page?: number;
    limit?: number;
  }): Promise<QueuePayload> {
    return apiRequest<QueuePayload>(ENDPOINTS.APPOINTMENTS.QUEUE(params), { method: 'GET' });
  },

  getSalonProfile(): Promise<SalonProfile> {
    return apiRequest<SalonProfile>(ENDPOINTS.SALONS.PROFILE, { method: 'GET' });
  },

  async getStaffList(): Promise<StaffMember[]> {
    const res = await apiRequest<unknown>(ENDPOINTS.STAFF.LIST, { method: 'GET' });
    return unwrapArray<StaffMember>(res);
  },

  async getServicesList(): Promise<CatalogService[]> {
    const res = await apiRequest<unknown>(ENDPOINTS.SERVICES.LIST, { method: 'GET' });
    return unwrapArray<CatalogService>(res);
  },

  getWalkInAvailability(
    serviceIds: string[],
    stylistId?: string,
    date?: string,
  ): Promise<WalkInAvailabilityResponse> {
    return apiRequest<WalkInAvailabilityResponse>(
      ENDPOINTS.APPOINTMENTS.WALK_IN_AVAILABILITY({ serviceIds, stylistId, date }),
      { method: 'GET' },
    );
  },

  createWalkIn(payload: {
    customerPhone: string;
    customerName?: string;
    serviceIds: string[];
    stylistId?: string;
    date?: string;
    startTime: string;
    notes?: string;
  }): Promise<QueueItem> {
    return apiRequest<QueueItem>(ENDPOINTS.APPOINTMENTS.CREATE, {
      method: 'POST',
      body: {
        customerPhone: payload.customerPhone,
        customerName: payload.customerName || undefined,
        serviceIds: payload.serviceIds,
        serviceId: payload.serviceIds[0],
        stylistId: payload.stylistId || undefined,
        ...(payload.date ? { date: payload.date } : {}),
        startTime: payload.startTime,
        source: 'WALK_IN',
        notes: payload.notes || undefined,
      },
    });
  },

  updateAppointmentStatus(
    appointmentId: string,
    status: 'CONFIRMED' | 'ON_THE_WAY' | 'CHECKED_IN' | 'SEATED_IN_CHAIR' | 'COMPLETED',
    reason?: string,
  ): Promise<QueueItem> {
    return apiRequest<QueueItem>(ENDPOINTS.APPOINTMENTS.STATUS(appointmentId), {
      method: 'PATCH',
      body: reason ? { status, reason } : { status },
    });
  },

  acceptQuickBooking(appointmentId: string): Promise<QueueItem> {
    return apiRequest<QueueItem>(ENDPOINTS.APPOINTMENTS.ACCEPT_QUICK_BOOKING(appointmentId), {
      method: 'POST',
      body: {},
    });
  },

  declineQuickBooking(appointmentId: string, reason?: string): Promise<QueueItem> {
    return apiRequest<QueueItem>(ENDPOINTS.APPOINTMENTS.DECLINE_QUICK_BOOKING(appointmentId), {
      method: 'POST',
      body: reason ? { reason } : {},
    });
  },

  cancelAppointment(
    appointmentId: string,
    payload: {
      fault: 'CLIENT' | 'SALON';
      reasonCategory: string;
      reason?: string;
      noPenalty: boolean;
    },
  ): Promise<{ appointment: QueueItem; penaltyApplied: boolean }> {
    return apiRequest<{ appointment: QueueItem; penaltyApplied: boolean }>(
      ENDPOINTS.APPOINTMENTS.CANCEL(appointmentId),
      {
        method: 'POST',
        body: {
          source: 'ADMIN_DASHBOARD',
          fault: payload.fault,
          reasonCategory: payload.reasonCategory,
          reason: payload.reason || undefined,
          noPenalty: payload.noPenalty,
          applyPenalty: !payload.noPenalty,
        },
      },
    );
  },

  async getEligibleAddons(appointmentId: string): Promise<EligibleAddonsPayload> {
    const res = await apiRequest<unknown>(ENDPOINTS.APPOINTMENTS.ELIGIBLE_ADDONS(appointmentId), {
      method: 'GET',
    });

    if (res && typeof res === 'object' && !Array.isArray(res) && 'services' in res) {
      const payload = res as Partial<EligibleAddonsPayload>;
      const services = Array.isArray(payload.services) ? payload.services : [];
      return {
        appointmentId: payload.appointmentId || appointmentId,
        currentEndAt: payload.currentEndAt ?? null,
        currentEndTimeStr: payload.currentEndTimeStr ?? null,
        stylist: payload.stylist ?? null,
        maxContinuousMinutes:
          typeof payload.maxContinuousMinutes === 'number'
            ? payload.maxContinuousMinutes
            : 180,
        blocker: payload.blocker || {
          type: 'NONE',
          title: 'No upcoming blockers today',
          timeStr: null,
        },
        eligibleCount:
          typeof payload.eligibleCount === 'number'
            ? payload.eligibleCount
            : services.filter((s) => s.isEligible).length,
        totalCount:
          typeof payload.totalCount === 'number' ? payload.totalCount : services.length,
        services,
      };
    }

    const fallbackList = unwrapArray<EligibleAddonService>(res);
    return {
      appointmentId,
      maxContinuousMinutes: 180,
      blocker: { type: 'NONE', title: 'Available window', timeStr: null },
      eligibleCount: fallbackList.length,
      totalCount: fallbackList.length,
      services: fallbackList.map((s) => ({
        ...s,
        isEligible: s.isEligible !== false,
      })),
    };
  },

  addAddonService(appointmentId: string, serviceId: string): Promise<QueueItem> {
    return apiRequest<QueueItem>(ENDPOINTS.APPOINTMENTS.ADDONS(appointmentId), {
      method: 'POST',
      body: { serviceId },
    });
  },
};
