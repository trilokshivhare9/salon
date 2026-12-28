import { ENDPOINTS } from '@/config/endpoints';
import { apiRequest } from '@/lib/http/http-client';
import type {
  ApplyLeaveFormInput,
  BreakFormInput,
  ClosureFormInput,
  StylistFormInput,
} from '@/features/stylists/schemas';
import type {
  ClosureMutationResult,
  DayOfWeek,
  LeaveMutationResult,
  LeavePreviewConflict,
  PublicHolidaySuggestion,
  RescheduledBookingDetail,
  SalonBreakRoutine,
  SalonCalendarFestival,
  SalonCalendarPayload,
  SalonCalendarStylistLeave,
  SalonClosureRecord,
  SalonClosureType,
  SalonWorkingHoursPayload,
  StylistAccountStatus,
  StylistBreakRecord,
  StylistDetailInsights,
  StylistLeaveRecord,
  StylistLeaveType,
  StylistProfileRecord,
  StylistWorkingHoursPayload,
} from '@/features/stylists/types';
import { stylistDetailInsightsSchema } from '@/features/stylists/schemas';
import { normalizeLeaveRecord } from '@/features/stylists/utils/break-and-leave-helpers';

function unwrapList<T>(raw: unknown, keys: string[] = ['items', 'staff', 'data']): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (raw && typeof raw === 'object') {
    const rec = raw as Record<string, unknown>;
    for (const k of keys) {
      if (Array.isArray(rec[k])) return rec[k] as T[];
    }
  }
  return [];
}

function normalizeStylistProfile(raw: unknown): StylistProfileRecord {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawServices = Array.isArray(r.services) ? r.services : [];
  const assignedServiceIds = rawServices
    .map((item) => {
      if (typeof item === 'string') return item;
      const obj = item as Record<string, unknown>;
      const nested = obj.service as Record<string, unknown> | undefined;
      return String(obj.serviceId || nested?.id || obj.id || '');
    })
    .filter(Boolean);

  const rawHours = Array.isArray(r.workingHours) ? r.workingHours : [];
  const rawBreaks = Array.isArray(r.breaks) ? r.breaks : [];
  const rawAbsences = Array.isArray(r.absences) ? r.absences : [];

  return {
    id: String(r.id || ''),
    name: String(r.name || 'Stylist'),
    phone: r.phone ? String(r.phone) : null,
    email: r.email ? String(r.email) : null,
    bio: r.bio ? String(r.bio) : null,
    profileImageUrl: r.profileImageUrl ? String(r.profileImageUrl) : null,
    status: (String(r.status || 'ACTIVE').toUpperCase() === 'INACTIVE'
      ? 'INACTIVE'
      : 'ACTIVE') as StylistAccountStatus,
    followsSalonSchedule: r.followsSalonSchedule !== false,
    operationalStatus: String(r.operationalStatus || r.status || 'ACTIVE'),
    statusLabel: String(r.statusLabel || (r.status === 'INACTIVE' ? 'Inactive' : 'Active')),
    statusReason: r.statusReason ? String(r.statusReason) : null,
    statusMetadata: (r.statusMetadata as StylistProfileRecord['statusMetadata']) ?? null,
    assignedServiceIds: Array.from(new Set(assignedServiceIds)),
    bookingsCount: Number(
      r.bookingsCount ??
        ((r._count as { appointments?: number } | undefined)?.appointments ?? 0),
    ),
    workingHours: rawHours.map((h) => {
      const hr = h as Record<string, unknown>;
      return {
        id: hr.id ? String(hr.id) : undefined,
        dayOfWeek: String(hr.dayOfWeek || 'MONDAY').toUpperCase() as DayOfWeek,
        isWorking: hr.isWorking !== undefined ? Boolean(hr.isWorking) : !hr.isClosed && !hr.isOff,
        isCustomized: hr.isCustomized !== undefined ? Boolean(hr.isCustomized) : true,
        startTime: String(hr.startTime || '09:00'),
        endTime: String(hr.endTime || '21:00'),
        salonIsClosed: Boolean(hr.salonIsClosed),
        canWork: hr.canWork !== undefined ? Boolean(hr.canWork) : !hr.salonIsClosed,
      };
    }),
    breaks: rawBreaks.map((b) => {
      const br = b as Record<string, unknown>;
      const days = Array.isArray(br.days)
        ? (br.days as DayOfWeek[])
        : br.dayOfWeek
          ? [String(br.dayOfWeek).toUpperCase() as DayOfWeek]
          : [];
      return {
        id: String(br.id || ''),
        salonBreakId: br.salonBreakId ? String(br.salonBreakId) : null,
        title: String(br.title || 'Break'),
        startTime: String(br.startTime || '13:00'),
        endTime: String(br.endTime || '14:00'),
        days,
        isCustomized: br.isCustomized !== undefined ? Boolean(br.isCustomized) : true,
      };
    }),
    absences: rawAbsences.map(normalizeLeaveRecord),
  };
}

function normalizeClosureRecord(raw: unknown): SalonClosureRecord {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    id: String(c.id || ''),
    closureType: String(c.closureType || 'HOLIDAY').toUpperCase() as SalonClosureType,
    startDate: String(c.startDate || '').slice(0, 10),
    endDate: String(c.endDate || c.startDate || '').slice(0, 10),
    isPartialDay: Boolean(c.isPartialDay),
    startTime: c.startTime ? String(c.startTime) : null,
    endTime: c.endTime ? String(c.endTime) : null,
    reason: c.reason ? String(c.reason) : null,
    notes: c.notes ? String(c.notes) : null,
  };
}

function normalizeLeaveMutationResult(raw: unknown): LeaveMutationResult {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawAbsence = r.absence ?? (r.id ? r : null);
  const rawDetails = Array.isArray(r.rescheduledBookings)
    ? r.rescheduledBookings
    : Array.isArray(r.details)
      ? r.details
      : [];

  const rescheduledBookings: RescheduledBookingDetail[] = rawDetails.map(
    (item) => {
      const d = (item && typeof item === 'object' ? item : {}) as Record<
        string,
        unknown
      >;
      return {
        appointmentId: d.appointmentId ? String(d.appointmentId) : undefined,
        appointmentNumber: d.appointmentNumber
          ? String(d.appointmentNumber)
          : undefined,
        customerName: d.customerName ? String(d.customerName) : undefined,
        customerPhone: d.customerPhone ? String(d.customerPhone) : undefined,
        action: d.action ? String(d.action) : undefined,
        proposedSlot: d.proposedSlot ? String(d.proposedSlot) : undefined,
        reason: d.reason ? String(d.reason) : undefined,
      };
    },
  );

  return {
    absence: rawAbsence ? normalizeLeaveRecord(rawAbsence) : null,
    rescheduledBookings,
    message: r.message ? String(r.message) : undefined,
  };
}

export const stylistsApi = {
  async getStylists(date?: string): Promise<StylistProfileRecord[]> {
    const qs = date ? `?date=${encodeURIComponent(date)}` : '';
    const raw = await apiRequest<unknown>(`${ENDPOINTS.STAFF.LIST}${qs}`, {
      method: 'GET',
    });
    return unwrapList<unknown>(raw).map(normalizeStylistProfile);
  },

  async getStylistById(id: string): Promise<StylistProfileRecord> {
    const raw = await apiRequest<unknown>(ENDPOINTS.STAFF.DETAIL(id), {
      method: 'GET',
    });
    return normalizeStylistProfile(raw);
  },

  async getStylistInsights(id: string): Promise<StylistDetailInsights> {
    if (!id.trim()) throw new Error('Stylist ID is required.');
    const raw = await apiRequest<unknown>(ENDPOINTS.STAFF.INSIGHTS(id), {
      method: 'GET',
    });
    const parsed = stylistDetailInsightsSchema.safeParse(raw);
    if (!parsed.success) {
      throw new Error('Unexpected stylist insights format.');
    }
    return parsed.data;
  },

  async createStylist(payload: StylistFormInput): Promise<StylistProfileRecord> {
    const raw = await apiRequest<unknown>(ENDPOINTS.STAFF.CREATE, {
      method: 'POST',
      body: {
        name: payload.name.trim(),
        phone: payload.phone?.trim() || undefined,
        email: payload.email?.trim() || undefined,
        bio: payload.bio?.trim() || undefined,
        profileImageUrl: payload.profileImageUrl || undefined,
        followsSalonSchedule: payload.followsSalonSchedule,
        serviceIds: payload.serviceIds,
      },
    });
    return normalizeStylistProfile(raw);
  },

  async updateStylist(
    id: string,
    payload: Partial<StylistFormInput>,
  ): Promise<StylistProfileRecord> {
    const raw = await apiRequest<unknown>(ENDPOINTS.STAFF.UPDATE(id), {
      method: 'PUT',
      body: {
        ...(payload.name !== undefined ? { name: payload.name.trim() } : {}),
        ...(payload.phone !== undefined ? { phone: payload.phone.trim() } : {}),
        ...(payload.email !== undefined ? { email: payload.email.trim() } : {}),
        ...(payload.bio !== undefined ? { bio: payload.bio.trim() } : {}),
        ...(payload.profileImageUrl !== undefined
          ? { profileImageUrl: payload.profileImageUrl ?? '' }
          : {}),
        ...(payload.followsSalonSchedule !== undefined
          ? { followsSalonSchedule: payload.followsSalonSchedule }
          : {}),
      },
    });
    return normalizeStylistProfile(raw);
  },

  toggleStylistStatus(id: string): Promise<{ status?: string; salonStatus?: string }> {
    return apiRequest(ENDPOINTS.STAFF.TOGGLE_STATUS(id), { method: 'PATCH' });
  },

  deleteStylist(id: string): Promise<{ id?: string; salonStatus?: string }> {
    return apiRequest(ENDPOINTS.STAFF.DELETE(id), { method: 'DELETE' });
  },

  assignServices(id: string, serviceIds: string[]): Promise<unknown> {
    return apiRequest(ENDPOINTS.STAFF.SERVICES(id), {
      method: 'PUT',
      body: { serviceIds },
    });
  },

  async getWorkingHours(id: string): Promise<StylistWorkingHoursPayload> {
    const raw = await apiRequest<Record<string, unknown>>(
      ENDPOINTS.STAFF.WORKING_HOURS(id),
      { method: 'GET' },
    );
    const hours = unwrapList<Record<string, unknown>>(raw.hours ?? raw, ['hours']);
    return {
      stylistId: String(raw.stylistId || id),
      stylistName: String(raw.stylistName || ''),
      followsSalonSchedule: Boolean(raw.followsSalonSchedule),
      hours: hours.map((h) => ({
        id: h.id ? String(h.id) : undefined,
        dayOfWeek: String(h.dayOfWeek || 'MONDAY').toUpperCase() as DayOfWeek,
        isWorking: Boolean(h.isWorking),
        isCustomized: Boolean(h.isCustomized),
        startTime: String(h.startTime || '09:00'),
        endTime: String(h.endTime || '21:00'),
        salonIsClosed: Boolean(h.salonIsClosed),
        canWork: h.canWork !== undefined ? Boolean(h.canWork) : !h.salonIsClosed,
        breaks: Array.isArray(h.breaks) ? (h.breaks as StylistWorkingHoursPayload['hours'][number]['breaks']) : [],
      })),
    };
  },

  updateWorkingHours(
    id: string,
    payload: {
      followsSalonSchedule?: boolean;
      hours: Array<{
        dayOfWeek: DayOfWeek;
        isWorking: boolean;
        startTime: string;
        endTime: string;
        isCustomized?: boolean;
      }>;
    },
  ): Promise<unknown> {
    return apiRequest(ENDPOINTS.STAFF.WORKING_HOURS(id), {
      method: 'PUT',
      body: payload,
    });
  },

  patchDayShift(
    id: string,
    dayOfWeek: DayOfWeek,
    payload: {
      isWorking?: boolean;
      startTime?: string;
      endTime?: string;
      isCustomized?: boolean;
    },
  ): Promise<unknown> {
    return apiRequest(ENDPOINTS.STAFF.WORKING_HOURS_DAY(id, dayOfWeek), {
      method: 'PATCH',
      body: payload,
    });
  },

  resetWorkingHours(id: string): Promise<unknown> {
    return apiRequest(ENDPOINTS.STAFF.WORKING_HOURS_RESET(id), {
      method: 'POST',
    });
  },

  async getStaffBreaks(id: string): Promise<{
    routineBreaks: StylistBreakRecord[];
    inheritableSalonBreaks: Array<{ id: string; title: string; startTime: string; endTime: string; days: DayOfWeek[] }>;
  }> {
    const raw = await apiRequest<Record<string, unknown>>(
      ENDPOINTS.STAFF.BREAKS(id),
      { method: 'GET' },
    );
    const routines = unwrapList<Record<string, unknown>>(raw.routineBreaks, ['routineBreaks']);
    const inheritable = unwrapList<Record<string, unknown>>(
      raw.inheritableSalonBreaks,
      ['inheritableSalonBreaks'],
    );
    return {
      routineBreaks: routines.map((r) => {
        const breakIds = (r.breakIds || {}) as Record<string, string>;
        const firstId = Object.values(breakIds)[0] || String(r.id || r.routineKey || '');
        return {
          id: firstId,
          salonBreakId: r.salonBreakId ? String(r.salonBreakId) : null,
          title: String(r.title || 'Break'),
          startTime: String(r.startTime || '13:00'),
          endTime: String(r.endTime || '14:00'),
          days: Array.isArray(r.days) ? (r.days as DayOfWeek[]) : [],
          isCustomized: r.isCustomized !== undefined ? Boolean(r.isCustomized) : true,
        };
      }),
      inheritableSalonBreaks: inheritable.map((b) => ({
        id: String(b.salonBreakId || b.id || ''),
        title: String(b.title || 'Salon Break'),
        startTime: String(b.startTime || '13:00'),
        endTime: String(b.endTime || '14:00'),
        days: Array.isArray(b.days) ? (b.days as DayOfWeek[]) : [],
      })),
    };
  },

  createStaffBreak(id: string, payload: BreakFormInput): Promise<unknown> {
    return apiRequest(ENDPOINTS.STAFF.BREAKS(id), {
      method: 'POST',
      body: {
        title: payload.title.trim(),
        startTime: payload.startTime,
        endTime: payload.endTime,
        days: payload.days,
      },
    });
  },

  updateStaffBreak(
    id: string,
    breakId: string,
    payload: { title?: string; startTime?: string; endTime?: string },
  ): Promise<unknown> {
    return apiRequest(ENDPOINTS.STAFF.BREAK_BY_ID(id, breakId), {
      method: 'PUT',
      body: payload,
    });
  },

  updateStaffRoutineBreak(
    id: string,
    payload: {
      title: string;
      startTime: string;
      endTime: string;
      days: DayOfWeek[];
      originalStartTime?: string;
      originalEndTime?: string;
      salonBreakId?: string | null;
    },
  ): Promise<unknown> {
    return apiRequest(ENDPOINTS.STAFF.BREAKS_ROUTINE(id), {
      method: 'PUT',
      body: {
        title: payload.title.trim(),
        startTime: payload.startTime,
        endTime: payload.endTime,
        days: payload.days,
        ...(payload.originalStartTime ? { originalStartTime: payload.originalStartTime } : {}),
        ...(payload.originalEndTime ? { originalEndTime: payload.originalEndTime } : {}),
        ...(payload.salonBreakId ? { salonBreakId: payload.salonBreakId } : {}),
      },
    });
  },

  inheritSalonBreak(id: string, salonBreakId: string): Promise<unknown> {
    return apiRequest(ENDPOINTS.STAFF.BREAK_INHERIT(id), {
      method: 'POST',
      body: { salonBreakId },
    });
  },

  resetStaffBreak(id: string, breakId: string): Promise<unknown> {
    return apiRequest(ENDPOINTS.STAFF.BREAK_RESET(id, breakId), {
      method: 'POST',
    });
  },

  deleteStaffBreak(id: string, breakId: string): Promise<unknown> {
    return apiRequest(ENDPOINTS.STAFF.BREAK_BY_ID(id, breakId), {
      method: 'DELETE',
    });
  },

  async getLeaves(id: string): Promise<StylistLeaveRecord[]> {
    const raw = await apiRequest<unknown>(ENDPOINTS.STAFF.LEAVES(id), {
      method: 'GET',
    });
    return unwrapList<unknown>(raw, ['absences', 'leaves', 'items', 'data']).map(
      normalizeLeaveRecord,
    );
  },

  async previewLeave(
    id: string,
    params: { startDate: string; endDate: string; startTime?: string; endTime?: string },
  ): Promise<LeavePreviewConflict[]> {
    const raw = await apiRequest<Record<string, unknown>>(
      ENDPOINTS.STAFF.LEAVES_PREVIEW(id, params),
      { method: 'GET' },
    );
    const list = unwrapList<Record<string, unknown>>(raw.conflicts ?? raw, ['conflicts']);
    return list.map((c) => {
      const cust = c.customer as Record<string, unknown> | undefined;
      const svc = c.service as Record<string, unknown> | undefined;
      return {
        id: String(c.id || ''),
        appointmentNumber: c.appointmentNumber ? String(c.appointmentNumber) : undefined,
        startAt: String(c.startAt || ''),
        endAt: String(c.endAt || ''),
        customerName: String(cust?.name || c.customerName || 'Client'),
        serviceName: String(svc?.name || c.serviceNameSnapshot || c.serviceName || 'Booking'),
        status: c.status ? String(c.status) : undefined,
      };
    });
  },

  async applyLeave(
    id: string,
    payload: ApplyLeaveFormInput,
  ): Promise<LeaveMutationResult> {
    const raw = await apiRequest<unknown>(ENDPOINTS.STAFF.LEAVES(id), {
      method: 'POST',
      body: {
        startDate: payload.startDate,
        endDate: payload.endDate,
        isPartialDay: payload.isPartialDay,
        ...(payload.isPartialDay
          ? { startTime: payload.startTime, endTime: payload.endTime }
          : {}),
        leaveType: payload.leaveType,
        reason: payload.reason?.trim() || undefined,
        notes: payload.notes?.trim() || undefined,
      },
    });
    return normalizeLeaveMutationResult(raw);
  },

  async extendLeave(
    id: string,
    leaveId: string,
    payload: { newEndDate: string; reason?: string },
  ): Promise<LeaveMutationResult> {
    const raw = await apiRequest<unknown>(
      ENDPOINTS.STAFF.LEAVE_EXTEND(id, leaveId),
      {
        method: 'PATCH',
        body: payload,
      },
    );
    return normalizeLeaveMutationResult(raw);
  },

  cancelLeave(id: string, leaveId: string): Promise<unknown> {
    return apiRequest(ENDPOINTS.STAFF.LEAVE_CANCEL(id, leaveId), {
      method: 'DELETE',
    });
  },

  async getSalonWorkingHours(): Promise<SalonWorkingHoursPayload> {
    const raw = await apiRequest<Record<string, unknown>>(
      ENDPOINTS.SALONS.WORKING_HOURS,
      { method: 'GET' },
    );
    const hours = unwrapList<Record<string, unknown>>(raw.hours ?? raw, ['hours']);
    return {
      hours: hours.map((h) => ({
        id: h.id ? String(h.id) : undefined,
        dayOfWeek: String(h.dayOfWeek || 'MONDAY').toUpperCase() as DayOfWeek,
        isClosed: Boolean(h.isClosed),
        startTime: String(h.startTime || '09:00'),
        endTime: String(h.endTime || '21:00'),
        activeStylistCount:
          h.activeStaffCount !== undefined
            ? Number(h.activeStaffCount)
            : h.activeStylistCount !== undefined
              ? Number(h.activeStylistCount)
              : undefined,
      })),
    };
  },

  updateSalonWorkingHours(
    hours: Array<{
      dayOfWeek: DayOfWeek;
      isClosed: boolean;
      startTime: string;
      endTime: string;
    }>,
  ): Promise<{
    success?: boolean;
    message?: string;
    affectedBookingsCount?: number;
    rescheduledCount?: number;
  }> {
    return apiRequest(ENDPOINTS.SALONS.WORKING_HOURS, {
      method: 'PUT',
      body: { hours },
    });
  },

  async getSalonBreaks(): Promise<SalonBreakRoutine[]> {
    const raw = await apiRequest<Record<string, unknown>>(
      ENDPOINTS.SALONS.BREAKS,
      { method: 'GET' },
    );
    const routines = unwrapList<Record<string, unknown>>(
      raw.routineBreaks ?? raw.breaks ?? raw,
      ['routineBreaks', 'breaks', 'items'],
    );
    return routines.map((r) => {
      const breakIds = (r.breakIds || {}) as Partial<Record<DayOfWeek, string>>;
      const firstId = r.salonBreakId
        ? String(r.salonBreakId)
        : r.id
          ? String(r.id)
          : Object.values(breakIds)[0];
      return {
        id: firstId,
        title: String(r.title || 'Salon Break'),
        startTime: String(r.startTime || '13:00'),
        endTime: String(r.endTime || '14:00'),
        days: Array.isArray(r.days) ? (r.days as DayOfWeek[]) : [],
        breakIds,
      };
    });
  },

  createSalonBreak(payload: BreakFormInput): Promise<{
    message?: string;
    affectedBookingsCount?: number;
  }> {
    return apiRequest(ENDPOINTS.SALONS.BREAKS, {
      method: 'POST',
      body: {
        title: payload.title.trim(),
        startTime: payload.startTime,
        endTime: payload.endTime,
        days: payload.days,
      },
    });
  },

  updateSalonRoutineBreak(payload: {
    salonBreakId?: string;
    title: string;
    startTime: string;
    endTime: string;
    days: DayOfWeek[];
    originalStartTime?: string;
    originalEndTime?: string;
  }): Promise<{
    message?: string;
    affectedBookingsCount?: number;
  }> {
    return apiRequest(ENDPOINTS.SALONS.BREAKS_ROUTINE, {
      method: 'PUT',
      body: {
        ...(payload.salonBreakId ? { salonBreakId: payload.salonBreakId } : {}),
        title: payload.title.trim(),
        startTime: payload.startTime,
        endTime: payload.endTime,
        days: payload.days,
        ...(payload.originalStartTime
          ? { originalStartTime: payload.originalStartTime }
          : {}),
        ...(payload.originalEndTime
          ? { originalEndTime: payload.originalEndTime }
          : {}),
      },
    });
  },

  deleteSalonRoutineBreak(payload: {
    salonBreakId?: string;
    title?: string;
    startTime: string;
    endTime: string;
    days?: DayOfWeek[];
  }): Promise<unknown> {
    return apiRequest(ENDPOINTS.SALONS.BREAKS_ROUTINE, {
      method: 'DELETE',
      body: {
        ...(payload.salonBreakId ? { salonBreakId: payload.salonBreakId } : {}),
        ...(payload.title ? { title: payload.title } : {}),
        startTime: payload.startTime,
        endTime: payload.endTime,
        ...(payload.days ? { days: payload.days } : {}),
      },
    });
  },

  async getSalonClosures(): Promise<SalonClosureRecord[]> {
    const raw = await apiRequest<unknown>(ENDPOINTS.SALONS.CLOSURES, {
      method: 'GET',
    });
    return unwrapList<Record<string, unknown>>(raw, ['closures', 'items', 'data']).map(
      (c) => ({
        id: String(c.id || ''),
        closureType: String(c.closureType || 'HOLIDAY').toUpperCase() as SalonClosureType,
        startDate: String(c.startDate || '').slice(0, 10),
        endDate: String(c.endDate || c.startDate || '').slice(0, 10),
        isPartialDay: Boolean(c.isPartialDay),
        startTime: c.startTime ? String(c.startTime) : null,
        endTime: c.endTime ? String(c.endTime) : null,
        reason: c.reason ? String(c.reason) : null,
        notes: c.notes ? String(c.notes) : null,
      }),
    );
  },

  async getHolidaySuggestions(year?: number): Promise<PublicHolidaySuggestion[]> {
    const raw = await apiRequest<unknown>(
      ENDPOINTS.SALONS.CLOSURES_HOLIDAYS({ year }),
      { method: 'GET' },
    );
    return unwrapList<Record<string, unknown>>(raw, ['holidays', 'items', 'data']).map(
      (h) => ({
        date: String(h.date || '').slice(0, 10),
        name: String(h.name || h.localName || 'Public Holiday'),
        type: h.type ? String(h.type) : undefined,
      }),
    );
  },

  async createSalonClosure(
    payload: ClosureFormInput,
  ): Promise<ClosureMutationResult> {
    const raw = await apiRequest<Record<string, unknown>>(
      ENDPOINTS.SALONS.CLOSURES,
      {
        method: 'POST',
        body: {
          closureType: payload.closureType,
          startDate: payload.startDate,
          endDate: payload.endDate,
          ...(payload.isPartialDay
            ? {
                isPartialDay: true,
                startTime: payload.startTime,
                endTime: payload.endTime,
              }
            : {}),
          reason: (payload.reason || payload.closureType).trim(),
          notes: payload.notes?.trim() || undefined,
        },
      },
    );
    const c = (raw.closure || raw) as Record<string, unknown>;
    return {
      closure: c?.id
        ? {
            id: String(c.id),
            closureType: String(
              c.closureType || payload.closureType,
            ).toUpperCase() as SalonClosureType,
            startDate: String(c.startDate || payload.startDate).slice(0, 10),
            endDate: String(c.endDate || payload.endDate).slice(0, 10),
            isPartialDay: Boolean(c.isPartialDay),
            startTime: c.startTime ? String(c.startTime) : null,
            endTime: c.endTime ? String(c.endTime) : null,
            reason: c.reason ? String(c.reason) : null,
            notes: c.notes ? String(c.notes) : null,
          }
        : undefined,
      rescheduledCount: Number(raw.rescheduledCount || 0),
      message: raw.message ? String(raw.message) : undefined,
    };
  },

  deleteSalonClosure(id: string): Promise<unknown> {
    return apiRequest(ENDPOINTS.SALONS.CLOSURE_BY_ID(id), {
      method: 'DELETE',
    });
  },

  async getStaffCalendarSchedule(
    month: string,
    staffId: string,
  ): Promise<{
    closures: SalonClosureRecord[];
    leaves: StylistLeaveRecord[];
  }> {
    const raw = await apiRequest<Record<string, unknown>>(
      ENDPOINTS.SALONS.CLOSURES_SCHEDULE({
        month,
        calendarFor: 'STAFF',
        staffId,
      }),
      { method: 'GET' },
    );
    const salonSched = (raw.salonSchedule || {}) as Record<string, unknown>;
    const rawClosures = unwrapList<Record<string, unknown>>(
      salonSched.closures ?? raw.closures,
      ['closures'],
    );
    const rawLeaves = unwrapList<unknown>(
      raw.stylistLeaves ?? raw.leaves ?? raw.absences,
      ['stylistLeaves', 'leaves', 'absences'],
    );

    return {
      closures: rawClosures.map(normalizeClosureRecord),
      leaves: rawLeaves.map(normalizeLeaveRecord),
    };
  },

  async getSalonCalendarSchedule(month: string): Promise<SalonCalendarPayload> {
    const raw = await apiRequest<Record<string, unknown>>(
      ENDPOINTS.SALONS.CLOSURES_SCHEDULE({
        month,
        calendarFor: 'SALON',
      }),
      { method: 'GET' },
    );
    const salonSched = (raw.salonSchedule || {}) as Record<string, unknown>;
    const rawClosures = unwrapList<Record<string, unknown>>(
      salonSched.closures ?? raw.closures,
      ['closures'],
    );
    const rawWeekly = unwrapList<Record<string, unknown>>(
      salonSched.weeklyHours ?? raw.weeklyHours,
      ['weeklyHours'],
    );
    const rawFestivals = unwrapList<Record<string, unknown>>(
      raw.festivals,
      ['festivals'],
    );
    const rawLeaves = unwrapList<Record<string, unknown>>(
      raw.leaves,
      ['leaves'],
    );

    return {
      closures: rawClosures.map(normalizeClosureRecord),
      weeklyHours: rawWeekly.map((h) => ({
        dayOfWeek: String(h.dayOfWeek || 'MONDAY').toUpperCase() as DayOfWeek,
        isClosed: Boolean(h.isClosed),
        startTime: String(h.startTime || '09:00'),
        endTime: String(h.endTime || '19:00'),
      })),
      festivals: rawFestivals.map((f): SalonCalendarFestival => ({
        date: String(f.date || '').slice(0, 10),
        name: String(f.name || 'Festival Holiday'),
        type: f.type ? String(f.type) : undefined,
        isPast: Boolean(f.isPast),
        isClosed: Boolean(f.isClosed),
        isSalonWeeklyOff: Boolean(f.isSalonWeeklyOff),
        canClose: f.canClose !== undefined ? Boolean(f.canClose) : true,
      })),
      leaves: rawLeaves.map((l): SalonCalendarStylistLeave => ({
        id: String(l.id || ''),
        stylistId: String(l.stylistId || ''),
        stylistName: String(l.stylistName || 'Stylist'),
        profileImageUrl: l.profileImageUrl ? String(l.profileImageUrl) : null,
        startDate: String(l.startDate || '').slice(0, 10),
        endDate: String(l.endDate || l.startDate || '').slice(0, 10),
        isPartialDay: Boolean(l.isPartialDay),
        startTime: l.startTime ? String(l.startTime) : null,
        endTime: l.endTime ? String(l.endTime) : null,
        leaveType: String(l.leaveType || 'CASUAL_LEAVE').toUpperCase() as StylistLeaveType,
        status: String(l.status || 'ACTIVE').toUpperCase(),
        reason: l.reason ? String(l.reason) : null,
      })),
    };
  },
};
