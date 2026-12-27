const isLocalHost =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const DEFAULT_API_BASE_URL = isLocalHost
  ? 'http://localhost:3000/api/v1'
  : 'https://api.styleslot.in/api/v1';

const DEFAULT_LANDING_URL = isLocalHost
  ? 'http://localhost:8081'
  : 'https://styleslot.in';

const DEFAULT_PUBLIC_BOOKING_URL = isLocalHost
  ? 'http://localhost:8085'
  : 'https://book.styleslot.in';

export const ENV = {
  apiBaseUrl:
    (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') ||
    DEFAULT_API_BASE_URL,
  landingUrl:
    (import.meta.env.VITE_LANDING_URL as string | undefined)?.replace(/\/+$/, '') ||
    DEFAULT_LANDING_URL,
  publicBookingUrl:
    (import.meta.env.VITE_PUBLIC_BOOKING_URL as string | undefined)?.replace(/\/+$/, '') ||
    DEFAULT_PUBLIC_BOOKING_URL,
  enableCrmShowcase: import.meta.env.VITE_ENABLE_CRM_SHOWCASE === 'true',
} as const;
