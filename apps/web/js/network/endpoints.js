/**
 * CENTRALIZED API ENDPOINTS REGISTRY
 * 
 * Single source of truth for all backend API routes.
 * Eliminates scattered string literals across the application.
 */

export const ENDPOINTS = {
  // Authentication & Session
  AUTH: {
    LOGIN: '/auth/login',
    REFRESH: '/auth/refresh',
    ME: '/auth/me',
    LOGOUT: '/auth/logout',
    LOGOUT_ALL: '/auth/logout-all',
    REGISTER: '/auth/register',
    FORGOT_PASSWORD_REQUEST: '/auth/forgot-password/request',
    FORGOT_PASSWORD_CONFIRM: '/auth/forgot-password/confirm',
    FORGOT_PASSWORD_LOOKUP: '/auth/forgot-password-lookup',
    FORGOT_PASSWORD: '/auth/forgot-password',
    VERIFY_RESET_OTP: '/auth/verify-reset-otp',
    RESET_PASSWORD_OTP: '/auth/reset-password-otp',
    CHANGE_PASSWORD: '/auth/change-password',
    PROFILE: '/auth/profile',
  },

  // Salon Operations & Working Hours
  SALONS: {
    PROFILE: '/salons/profile',
    PERSONAL_PROFILE: '/salons/personal-profile',
    WORKING_HOURS: '/salons/working-hours',
    WORKING_HOURS_DAY: (day) => `/salons/working-hours/${day}`,
    BREAKS: '/salons/breaks',
    BREAK_BY_ID: (id) => `/salons/breaks/${id}`,
    BREAKS_ROUTINE: '/salons/breaks/routine',
    CLOSURES: '/salons/closures',
    CLOSURE_BY_ID: (id) => `/salons/closures/${id}`,
    CLOSURES_SCHEDULE: (query = '') => `/salons/closures/calendar-schedule${query ? (query.startsWith('?') ? query : `?${query}`) : ''}`,
    CLOSURES_HOLIDAYS: (query = '') => `/salons/closures/holidays${query ? (query.startsWith('?') ? query : `?${query}`) : ''}`,
    BLOCKED_TIMES: '/salons/blocked-times',
    BLOCKED_TIME_BY_ID: (id) => `/salons/blocked-times/${id}`,
    HOLIDAYS: (query = '') => `/salons/holidays${query ? (query.startsWith('?') ? query : `?${query}`) : ''}`,
    QUICK_CODE: (salonId) => `/salons/${salonId}/quick-code`,
    QUICK_CODE_GENERATE: (salonId) => `/salons/${salonId}/quick-code/generate`,
    PLATFORM_ALL: '/salons/platform/all',
    PLATFORM_ANALYTICS: (id, days = 14) => `/salons/platform/${id}/analytics?days=${days}`,
    PLATFORM_CREATE: '/salons/platform/create',
    PLATFORM_SUGGEST_CODE: (name) => `/salons/platform/suggest-code?name=${encodeURIComponent(name || '')}`,
    PLATFORM_CHECK_CODE: (code) => `/salons/platform/check-code?code=${encodeURIComponent(code || '')}`,
    PLATFORM_CENTRAL_WHATSAPP: '/salons/platform/central-whatsapp',
    PLATFORM_DEACTIVATION_PREVIEW: (id) => `/salons/platform/${id}/deactivation-preview`,
    PLATFORM_TOGGLE_STATUS: (id, forceCancel = false) => `/salons/platform/${id}/toggle-status?forceCancel=${forceCancel ? 'true' : 'false'}`,
    PLATFORM_VERIFY_META_PHONE: (phoneId) => `/salons/platform/verify-meta-phone/${phoneId}`,
    PLATFORM_VERIFY_PHONE: '/salons/platform/verify-phone-number',
    PLATFORM_LINK_WHATSAPP: (id) => `/salons/platform/${id}/link-whatsapp`,
    PLATFORM_DELETE: (id) => `/salons/platform/${id}`,
  },

  // Staff Management & Stylist Schedules
  STAFF: {
    LIST: (query = '') => `/staff${query ? (query.startsWith('?') ? query : `?${query}`) : ''}`,
    DETAIL: (id) => `/staff/${id}`,
    CREATE: '/staff',
    UPDATE: (id) => `/staff/${id}`,
    DELETE: (id) => `/staff/${id}`,
    TOGGLE_STATUS: (id) => `/staff/${id}/toggle-status`,
    SERVICES: (staffId) => `/staff/${staffId}/services`,
    WORKING_HOURS: (staffId) => `/staff/${staffId}/working-hours`,
    WORKING_HOURS_DAY: (staffId, day) => `/staff/${staffId}/working-hours/${day}`,
    WORKING_HOURS_RESET: (staffId) => `/staff/${staffId}/working-hours/reset`,
    BREAKS: (staffId) => `/staff/${staffId}/breaks`,
    BREAK_BY_ID: (staffId, breakId) => `/staff/${staffId}/breaks/${breakId}`,
    BREAKS_RESET: (staffId, breakId) => `/staff/${staffId}/breaks/${breakId}/reset`,
    BREAKS_INHERIT: (staffId) => `/staff/${staffId}/breaks/inherit`,
    BREAKS_ROUTINE: (staffId) => `/staff/${staffId}/breaks/routine`,
    BREAKS_ROUTINE_RESET: (staffId) => `/staff/${staffId}/breaks/routine/reset`,
    ABSENCE: (staffId) => `/staff/${staffId}/absence`,
    ABSENCE_BY_ID: (staffId, absenceId) => `/staff/${staffId}/absence/${absenceId}`,
    ABSENCE_PREVIEW: (staffId, query = '') => `/staff/${staffId}/absence/preview${query ? (query.startsWith('?') ? query : `?${query}`) : ''}`,
    ABSENCE_EXTEND: (staffId, absenceId) => `/staff/${staffId}/absence/${absenceId}/extend`,
    ABSENCE_CANCEL: (staffId, absenceId) => `/staff/${staffId}/absence/${absenceId}/cancel`,
    ABSENCE_CALENDAR: (staffId, query = '') => `/staff/${staffId}/absence/calendar${query ? (query.startsWith('?') ? query : `?${query}`) : ''}`,
  },

  // Services Menu & Categories
  SERVICES: {
    LIST: (query = '') => `/services${query ? (query.startsWith('?') ? query : `?${query}`) : ''}`,
    CATEGORIES: '/services/categories',
    CREATE: '/services',
    UPDATE: (id) => `/services/${id}`,
    DELETE: (id) => `/services/${id}`,
    TOGGLE_STATUS: (id) => `/services/${id}/toggle-status`,
    CATEGORY_CREATE: '/services/categories',
    CATEGORY_UPDATE: (id) => `/services/categories/${id}`,
    CATEGORY_DELETE: (id) => `/services/categories/${id}`,
    AI_SCAN: '/services/ai-scan',
    BULK_IMPORT: '/services/bulk-import',
  },

  // Appointments, Dashboard Summary & Live Queue
  APPOINTMENTS: {
    QUEUE: (query = '') => `/appointments/queue${query ? (query.startsWith('?') ? query : `?${query}`) : ''}`,
    SUMMARY: (dateStr = '') => `/dashboard/summary${dateStr ? `?date=${dateStr}` : ''}`,
    LIST: (query = '') => `/appointments${query ? (query.startsWith('?') ? query : `?${query}`) : ''}`,
    DETAIL: (id) => `/appointments/${id}`,
    CREATE: '/appointments',
    STATUS: (id) => `/appointments/${id}/status`,
    ACCEPT_QUICK_BOOKING: (id) => `/appointments/${id}/accept-quick-booking`,
    DECLINE_QUICK_BOOKING: (id) => `/appointments/${id}/decline-quick-booking`,
    CANCEL: (id) => `/appointments/${id}/cancel`,
    RESCHEDULE: (id) => `/appointments/${id}/reschedule`,
    PROPOSE_RESCHEDULE: (id) => `/appointments/${id}/propose-reschedule`,
    ADDONS: (id) => `/appointments/${id}/addons`,
    ELIGIBLE_ADDONS: (id) => `/appointments/${id}/eligible-addons`,
  },

  // Customer Directory
  CUSTOMERS: {
    LIST: (query = '') => `/customers${query ? (query.startsWith('?') ? query : `?${query}`) : ''}`,
    DETAIL: (id) => `/customers/${id}`,
    HISTORY: (id) => `/customers/${id}/history`,
    UNBLOCK: (id) => `/customers/${id}/unblock`,
    STRIKES: (id) => `/customers/${id}/strikes`,
  },

  // Analytics & Business Performance
  REPORTS: {
    DASHBOARD: (dateStr = '') => dateStr ? `/reports/dashboard?date=${dateStr}` : '/reports/dashboard',
    STATS: (range = '30d') => `/reports/stats?range=${range}`,
    HEATMAP: '/reports/heatmap',
    SERVICE_MIX: '/reports/service-mix',
  },

  // WhatsApp Operations & Messaging
  WHATSAPP: {
    CONFIG: '/whatsapp/config',
    QR: '/whatsapp/qr',
    STATUS: (salonId = '') => salonId ? `/whatsapp/status?salonId=${salonId}` : '/whatsapp/status',
    SEND_MESSAGE: '/whatsapp/chat/send-message',
    RESUME_BOT: '/whatsapp/chat/resume-bot',
    CHAT_HISTORY: (params) => `/whatsapp/chat/history?${params}`,
    LOGS: (query = '') => `/whatsapp/logs${query ? (query.startsWith('?') ? query : `?${query}`) : ''}`,
    SIMULATE: '/whatsapp/simulate',
  },

  // Public Booking Wizard (Client-facing)
  BOOKING: {
    DETAILS: (slug) => `/booking/${slug}`,
    AVAILABILITY: (slug, serviceId, date, staffId = null) => {
      let url = `/booking/${slug}/availability?serviceId=${serviceId}&date=${date}`;
      if (staffId) url += `&staffId=${staffId}`;
      return url;
    },
    SLOTS: (slug, dateStr, serviceId, stylistId) =>
      `/booking/${slug}/slots?date=${dateStr}&serviceId=${serviceId}${stylistId ? `&stylistId=${stylistId}` : ''}`,
    CREATE: (slug) => `/booking/${slug}/appointments`,
  },

  // WhatsApp Web-Flow Session Booking (Public session-token endpoints)
  WHATSAPP_WEB_FLOW: {
    SESSION: (token, slug = null) => {
      const base = `/whatsapp/web-flow/session/${encodeURIComponent(token)}`;
      return slug ? `${base}?slug=${encodeURIComponent(slug)}` : base;
    },
    AVAILABILITY: (token, serviceIds, date, stylistId = null, slug = null) => {
      const params = new URLSearchParams({ token, serviceIds: serviceIds.join(','), date });
      if (stylistId) params.set('stylistId', stylistId);
      if (slug) params.set('slug', slug);
      return `/whatsapp/web-flow/availability?${params.toString()}`;
    },
    CONFIRM: '/whatsapp/web-flow/confirm',
  },

  // Super Admin Platform Realm
  PLATFORM: {
    CATEGORIES: (query = '') => `/super-admin/categories${query ? (query.startsWith('?') ? query : `?${query}`) : ''}`,
    CATEGORY_BY_ID: (id) => `/super-admin/categories/${id}`,
    ERRORS: (query = '') => `/super-admin/errors${query ? (query.startsWith('?') ? query : `?${query}`) : ''}`,
    ERROR_BY_ID: (id) => `/super-admin/errors/${id}`,
    ERROR_RESOLVE: (id) => `/super-admin/errors/${id}/resolve`,
    REVIEWS: (query = '') => `/super-admin/reviews${query ? (query.startsWith('?') ? query : `?${query}`) : ''}`,
    TENANTS: '/super-admin/tenants',
    TENANT_BY_ID: (id) => `/super-admin/tenants/${id}`,
    TOGGLE_STATUS: (id) => `/super-admin/tenants/${id}/toggle-status`,
    EXTEND_TRIAL: (id) => `/super-admin/tenants/${id}/extend-trial`,
    METRICS: '/super-admin/tenants/metrics',
    ERROR_LOGS: '/super-admin/error-logs',
    AUDIT_LOGS: '/super-admin/audit-logs',
    BROADCAST_ALERT: '/super-admin/broadcast-alert',
    ANALYTICS: '/super-admin/analytics',
  },

  // Health & Heartbeat
  HEALTH: {
    PING: '/health/ping',
    STATUS: '/health',
  },
};
