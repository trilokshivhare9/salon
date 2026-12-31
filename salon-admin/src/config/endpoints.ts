export const ENDPOINTS = {
  AUTH: {
    LOGIN: '/auth/login',
    REFRESH: '/auth/refresh',
    LOGOUT: '/auth/logout',
    LOGOUT_ALL: '/auth/logout-all',
    ME: '/auth/me',
    FORGOT_PASSWORD_LOOKUP: '/auth/forgot-password-lookup',
    FORGOT_PASSWORD: '/auth/forgot-password',
    VERIFY_RESET_OTP: '/auth/verify-reset-otp',
    RESET_PASSWORD_OTP: '/auth/reset-password-otp',
    CHANGE_PASSWORD: '/auth/change-password',
  },
  REPORTS: {
    DASHBOARD: (date?: string) =>
      `/reports/dashboard${date ? `?date=${encodeURIComponent(date)}` : ''}`,
  },
  ANALYTICS: {
    OVERVIEW: (range?: string) =>
      `/analytics/overview${range ? `?range=${encodeURIComponent(range)}` : ''}`,
  },
  REVIEWS: {
    LIST: (params?: {
      sentiment?: string;
      status?: string;
      stylistId?: string;
      page?: number;
      limit?: number;
    }) => {
      const qs = new URLSearchParams();
      if (params?.sentiment) qs.set('sentiment', params.sentiment);
      if (params?.status) qs.set('status', params.status);
      if (params?.stylistId) qs.set('stylistId', params.stylistId);
      if (params?.page) qs.set('page', String(params.page));
      if (params?.limit) qs.set('limit', String(params.limit));
      const str = qs.toString();
      return `/reviews${str ? `?${str}` : ''}`;
    },
    RESOLVE: (id: string) => `/reviews/${encodeURIComponent(id)}/resolve`,
  },
  SALONS: {
    PROFILE: '/salons/profile',
    PERSONAL_PROFILE: '/salons/personal-profile',
    WORKING_HOURS: '/salons/working-hours',
    BREAKS: '/salons/breaks',
    BREAK_BY_ID: (id: string) => `/salons/breaks/${encodeURIComponent(id)}`,
    BREAKS_ROUTINE: '/salons/breaks/routine',
    CLOSURES: '/salons/closures',
    CLOSURE_BY_ID: (id: string) => `/salons/closures/${encodeURIComponent(id)}`,
    CLOSURES_SCHEDULE: (params: {
      month: string;
      calendarFor?: 'SALON' | 'STAFF';
      staffId?: string;
    }) => {
      const qs = new URLSearchParams({ month: params.month });
      if (params.calendarFor) qs.set('calendarFor', params.calendarFor);
      if (params.staffId) qs.set('staffId', params.staffId);
      return `/salons/closures/calendar-schedule?${qs.toString()}`;
    },
    CLOSURES_HOLIDAYS: (params?: { year?: number; month?: number }) => {
      const qs = new URLSearchParams();
      if (params?.year) qs.set('year', String(params.year));
      if (params?.month) qs.set('month', String(params.month));
      const str = qs.toString();
      return `/salons/closures/holidays${str ? `?${str}` : ''}`;
    },
  },
  STAFF: {
    LIST: '/staff',
    DETAIL: (id: string) => `/staff/${encodeURIComponent(id)}`,
    INSIGHTS: (id: string) => `/staff/${encodeURIComponent(id)}/insights`,
    CREATE: '/staff',
    UPDATE: (id: string) => `/staff/${encodeURIComponent(id)}`,
    DELETE: (id: string) => `/staff/${encodeURIComponent(id)}`,
    TOGGLE_STATUS: (id: string) => `/staff/${encodeURIComponent(id)}/toggle-status`,
    SERVICES: (id: string) => `/staff/${encodeURIComponent(id)}/services`,
    WORKING_HOURS: (id: string) => `/staff/${encodeURIComponent(id)}/working-hours`,
    WORKING_HOURS_DAY: (id: string, day: string) =>
      `/staff/${encodeURIComponent(id)}/working-hours/${encodeURIComponent(day)}`,
    WORKING_HOURS_RESET: (id: string) =>
      `/staff/${encodeURIComponent(id)}/working-hours/reset`,
    BREAKS: (id: string) => `/staff/${encodeURIComponent(id)}/breaks`,
    BREAK_BY_ID: (id: string, breakId: string) =>
      `/staff/${encodeURIComponent(id)}/breaks/${encodeURIComponent(breakId)}`,
    BREAK_RESET: (id: string, breakId: string) =>
      `/staff/${encodeURIComponent(id)}/breaks/${encodeURIComponent(breakId)}/reset`,
    BREAK_INHERIT: (id: string) =>
      `/staff/${encodeURIComponent(id)}/breaks/inherit`,
    BREAKS_ROUTINE: (id: string) =>
      `/staff/${encodeURIComponent(id)}/breaks/routine`,
    BREAKS_ROUTINE_RESET: (id: string) =>
      `/staff/${encodeURIComponent(id)}/breaks/routine/reset`,
    LEAVES: (id: string) => `/staff/${encodeURIComponent(id)}/leaves`,
    LEAVES_PREVIEW: (
      id: string,
      params: {
        startDate: string;
        endDate: string;
        startTime?: string;
        endTime?: string;
      },
    ) => {
      const qs = new URLSearchParams({
        startDate: params.startDate,
        endDate: params.endDate,
      });
      if (params.startTime) qs.set('startTime', params.startTime);
      if (params.endTime) qs.set('endTime', params.endTime);
      return `/staff/${encodeURIComponent(id)}/leaves/preview?${qs.toString()}`;
    },
    LEAVE_EXTEND: (id: string, leaveId: string) =>
      `/staff/${encodeURIComponent(id)}/leaves/${encodeURIComponent(leaveId)}/extend`,
    LEAVE_CANCEL: (id: string, leaveId: string) =>
      `/staff/${encodeURIComponent(id)}/leaves/${encodeURIComponent(leaveId)}`,
  },
  SERVICES: {
    LIST: '/services',
    SUMMARY: '/services/stats/summary',
    DETAIL: (id: string) => `/services/${encodeURIComponent(id)}`,
    INSIGHTS: (id: string, months = 6) =>
      `/services/${encodeURIComponent(id)}/insights?months=${months}`,
    CREATE: '/services',
    UPDATE: (id: string) => `/services/${encodeURIComponent(id)}`,
    TOGGLE_STATUS: (id: string) =>
      `/services/${encodeURIComponent(id)}/toggle-status`,
    DELETE: (id: string) => `/services/${encodeURIComponent(id)}`,
    CATEGORIES: '/services/categories',
    CATEGORY_CREATE: '/services/categories',
    CATEGORY_UPDATE: (id: string) =>
      `/services/categories/${encodeURIComponent(id)}`,
    CATEGORY_DELETE: (id: string) =>
      `/services/categories/${encodeURIComponent(id)}`,
    AI_SCAN: '/services/ai-scan',
    SUGGEST_DESCRIPTION: '/services/suggest-description',
    BULK_IMPORT: '/services/bulk-import',
  },
  APPOINTMENTS: {
    LIST: (params?: {
      startDate?: string;
      endDate?: string;
      stylistId?: string;
      status?: string;
    }) => {
      const qs = new URLSearchParams();
      if (params?.startDate) qs.set('startDate', params.startDate);
      if (params?.endDate) qs.set('endDate', params.endDate);
      if (params?.stylistId) qs.set('stylistId', params.stylistId);
      if (params?.status && params.status !== 'ALL') qs.set('status', params.status);
      const str = qs.toString();
      return `/appointments${str ? `?${str}` : ''}`;
    },
    STREAM_TICKET: '/appointments/stream-ticket',
    STREAM: (
      salonId: string,
      clientId?: string,
      lastEventId?: string | number,
      ticket?: string,
    ) => {
      const qs = new URLSearchParams();
      if (clientId) qs.set('clientId', clientId);
      if (lastEventId !== undefined && lastEventId !== null && lastEventId !== '') {
        qs.set('lastEventId', String(lastEventId));
      }
      if (ticket) qs.set('ticket', ticket);
      const str = qs.toString();
      return `/appointments/stream/${encodeURIComponent(salonId)}${str ? `?${str}` : ''}`;
    },
    QUEUE: (params: {
      date?: string;
      status?: string;
      stylistId?: string;
      page?: number;
      limit?: number;
    }) => {
      const qs = new URLSearchParams();
      if (params.date) qs.set('date', params.date);
      if (params.status && params.status !== 'ALL') qs.set('status', params.status);
      if (params.stylistId) qs.set('stylistId', params.stylistId);
      if (params.page) qs.set('page', String(params.page));
      if (params.limit) qs.set('limit', String(params.limit));
      const str = qs.toString();
      return `/appointments/queue${str ? `?${str}` : ''}`;
    },
    CREATE: '/appointments',
    WALK_IN_AVAILABILITY: (params: {
      serviceIds: string[];
      stylistId?: string;
      date?: string;
    }) => {
      const qs = new URLSearchParams();
      if (params.serviceIds.length > 0) {
        qs.set('serviceIds', params.serviceIds.join(','));
      }
      if (params.stylistId) {
        qs.set('stylistId', params.stylistId);
      }
      if (params.date) {
        qs.set('date', params.date);
      }
      return `/appointments/walk-in/availability?${qs.toString()}`;
    },
    DETAIL: (id: string) => `/appointments/${encodeURIComponent(id)}`,
    STATUS: (id: string) => `/appointments/${encodeURIComponent(id)}/status`,
    RESCHEDULE: (id: string) => `/appointments/${encodeURIComponent(id)}/reschedule`,
    PROPOSE_RESCHEDULE: (id: string) =>
      `/appointments/${encodeURIComponent(id)}/propose-reschedule`,
    REASSIGN_STYLIST: (id: string) =>
      `/appointments/${encodeURIComponent(id)}/stylist`,
    ACCEPT_QUICK_BOOKING: (id: string) =>
      `/appointments/${encodeURIComponent(id)}/accept-quick-booking`,
    DECLINE_QUICK_BOOKING: (id: string) =>
      `/appointments/${encodeURIComponent(id)}/decline-quick-booking`,
    CANCEL: (id: string) => `/appointments/${encodeURIComponent(id)}/cancel`,
    ELIGIBLE_ADDONS: (id: string) =>
      `/appointments/${encodeURIComponent(id)}/eligible-addons`,
    ADDONS: (id: string) => `/appointments/${encodeURIComponent(id)}/addons`,
  },
  BOOKING: {
    AVAILABILITY: (params: {
      slug: string;
      serviceId: string;
      serviceIds?: string[];
      date: string;
      staffId?: string;
      minLeadTimeMinutes?: number;
      excludeAppointmentId?: string;
      stepMinutes?: number;
    }) => {
      const qs = new URLSearchParams({
        serviceId: params.serviceId,
        date: params.date,
      });
      if (params.serviceIds && params.serviceIds.length > 0) {
        qs.set('serviceIds', params.serviceIds.join(','));
      }
      if (params.staffId) qs.set('staffId', params.staffId);
      if (params.minLeadTimeMinutes !== undefined) {
        qs.set('minLeadTimeMinutes', String(params.minLeadTimeMinutes));
      }
      if (params.excludeAppointmentId) {
        qs.set('excludeAppointmentId', params.excludeAppointmentId);
      }
      if (params.stepMinutes !== undefined) {
        qs.set('stepMinutes', String(params.stepMinutes));
      }
      return `/booking/${encodeURIComponent(params.slug)}/availability?${qs.toString()}`;
    },
  },
  CUSTOMERS: {
    LIST: (params: {
      search?: string;
      segment?: string;
      sort?: string;
      page?: number;
      limit?: number;
    }) => {
      const qs = new URLSearchParams();
      if (params.search) qs.set('search', params.search);
      if (params.segment && params.segment !== 'ALL') {
        qs.set('segment', params.segment);
      }
      if (params.sort) qs.set('sort', params.sort);
      if (params.page) qs.set('page', String(params.page));
      if (params.limit) qs.set('limit', String(params.limit));
      const str = qs.toString();
      return `/customers${str ? `?${str}` : ''}`;
    },
    DETAIL: (
      id: string,
      params?: { appointmentsPage?: number; appointmentsLimit?: number },
    ) => {
      const qs = new URLSearchParams();
      if (params?.appointmentsPage) {
        qs.set('appointmentsPage', String(params.appointmentsPage));
      }
      if (params?.appointmentsLimit) {
        qs.set('appointmentsLimit', String(params.appointmentsLimit));
      }
      const str = qs.toString();
      return `/customers/${encodeURIComponent(id)}${str ? `?${str}` : ''}`;
    },
    NOTES: (id: string) => `/customers/${encodeURIComponent(id)}/notes`,
    UNBLOCK: (id: string) => `/customers/${encodeURIComponent(id)}/unblock`,
    STRIKES: (id: string) => `/customers/${encodeURIComponent(id)}/strikes`,
  },
  NOTIFICATIONS: {
    INBOX: (limit?: number) => `/notifications${limit ? `?limit=${limit}` : ''}`,
    MARK_READ: '/notifications/read',
    CLEAR: '/notifications/clear',
    DISMISS_WA_FAILURES: '/notifications/whatsapp-failures/dismiss',
  },
  WHATSAPP: {
    LOGS: (params: { salonId?: string; phone?: string; limit?: number }) => {
      const qs = new URLSearchParams();
      if (params.salonId) qs.set('salonId', params.salonId);
      if (params.phone) qs.set('phone', params.phone);
      if (params.limit) qs.set('limit', String(params.limit));
      const str = qs.toString();
      return `/whatsapp/logs${str ? `?${str}` : ''}`;
    },
    STATUS: (salonId?: string) =>
      `/whatsapp/status${salonId ? `?salonId=${encodeURIComponent(salonId)}` : ''}`,
  },
} as const;
