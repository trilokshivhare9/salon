import { ENV } from '@/config/env';
import type { RawAnalyticsAppointment } from '@/features/analytics/types';
import type {
  CustomerDetail,
  CustomerHistoryBooking,
  CustomerRecord,
} from '@/features/bookings/types';
import { computeSalonStatsFromHistory } from '@/features/bookings/utils/client-loyalty';

const DAY_MS = 24 * 60 * 60 * 1000;
const NOTES_STORAGE_PREFIX = 'styleslot:salon-client-note:';

function daysAgoIso(days: number, hour = 17, minute = 30): string {
  const dt = new Date(Date.now() - days * DAY_MS);
  dt.setHours(hour, minute, 0, 0);
  return dt.toISOString();
}

function stableHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

interface PresetShowcaseSpec {
  note: string;
  visitOffsetsDays: number[];
  services: Array<{ name: string; price: number }>;
  stylists: string[];
  cancelledOffsetsDays?: number[];
}

const NAMED_PRESETS: Record<string, PresetShowcaseSpec> = {
  'rohan verma': {
    note: 'VIP regular — prefers Vishnu, zero-fade trim with matte clay finish.',
    visitOffsetsDays: [2, 20, 41, 61, 82, 104, 127, 149, 171],
    services: [
      { name: "Men's Haircut", price: 40 },
      { name: "Men's Haircut + Up-Do", price: 95 },
    ],
    stylists: ['Vishnu', 'Aman Verma'],
  },
  'neha tiwari': {
    note: 'Books monthly gloss & blowout via WhatsApp; always confirms 2h prior.',
    visitOffsetsDays: [5, 29, 54, 80, 106, 134, 161, 189],
    services: [
      { name: 'Single Process Color', price: 100 },
      { name: "Women's Haircut", price: 40 },
    ],
    stylists: ['Rohan Sharma', 'Vishnu'],
  },
  'karan mehta': {
    note: 'Prefers evening 6 PM chair with Rohan Sharma for color maintenance.',
    visitOffsetsDays: [9, 31, 55, 79, 103, 129, 156],
    services: [
      { name: 'Single Process Color', price: 100 },
      { name: "Men's Haircut", price: 40 },
    ],
    stylists: ['Rohan Sharma'],
  },
  'meera kapoor': {
    note: 'Sensitive scalp — use ammonia-free developer & cool rinse.',
    visitOffsetsDays: [1, 34, 68, 101, 136],
    services: [
      { name: 'Relaxer', price: 80 },
      { name: 'Full Highlight', price: 140 },
    ],
    stylists: ['Vishnu', 'Rohan Sharma'],
  },
  'vikram joshi': {
    note: 'Uses Quick Book often on Friday evenings; loyal perm & cut regular.',
    visitOffsetsDays: [12, 42, 74, 108, 145],
    services: [
      { name: 'Full Perm', price: 90 },
      { name: "Men's Haircut", price: 40 },
    ],
    stylists: ['Vishnu'],
  },
  'kabir malhotra': {
    note: 'Always arrives 10 mins early for quick weekend grooming.',
    visitOffsetsDays: [3, 27, 56, 88],
    services: [{ name: "Men's Haircut", price: 40 }],
    stylists: ['Aman Verma'],
  },
  'ananya sharma': {
    note: 'Due for touch-up — prefers 6:30 PM weekday slots; call if reminder unread.',
    visitOffsetsDays: [46, 75, 103],
    services: [
      { name: 'Single Process Color', price: 100 },
      { name: 'Up-Do', price: 55 },
    ],
    stylists: ['Rohan Sharma'],
    cancelledOffsetsDays: [18],
  },
  'priya nair': {
    note: 'Call ahead before confirming short-notice slots (2–3 recent cutoffs).',
    visitOffsetsDays: [39, 71],
    services: [
      { name: "Women's Haircut", price: 40 },
      { name: 'Up-Do', price: 55 },
    ],
    stylists: ['Rohan Sharma', 'Aman Verma'],
    cancelledOffsetsDays: [8, 22],
  },
  'arjun verma': {
    note: 'Stuck in peak traffic once; prefers afternoon slots.',
    visitOffsetsDays: [24, 62],
    services: [{ name: "Men's Haircut", price: 40 }],
    stylists: ['Aman Verma'],
    cancelledOffsetsDays: [11],
  },
  'siddharth rao': {
    note: 'Auto-blocked after repeated missed confirmations; verify by phone before unblocking.',
    visitOffsetsDays: [58],
    services: [{ name: 'Full Highlight', price: 140 }],
    stylists: ['Aman Verma'],
    cancelledOffsetsDays: [6, 20, 38],
  },
};

const POOL_TEMPLATES: PresetShowcaseSpec[] = [
  {
    note: 'Regular haircut & styling client via WhatsApp.',
    visitOffsetsDays: [7, 32, 58, 86, 114, 143],
    services: [
      { name: "Men's Haircut", price: 40 },
      { name: 'Up-Do', price: 55 },
    ],
    stylists: ['Vishnu', 'Aman Verma'],
  },
  {
    note: 'Books every 5 weeks for highlight refresh.',
    visitOffsetsDays: [15, 51, 88, 125],
    services: [{ name: 'Full Highlight', price: 140 }],
    stylists: ['Rohan Sharma'],
  },
  {
    note: 'Due soon based on previous 28-day haircut cadence.',
    visitOffsetsDays: [34, 63, 91],
    services: [{ name: "Women's Haircut", price: 40 }],
    stylists: ['Vishnu'],
  },
  {
    note: 'First-time WhatsApp guest — great chair conversion prospect.',
    visitOffsetsDays: [6],
    services: [{ name: 'Single Process Color', price: 100 }],
    stylists: ['Aman Verma'],
  },
  {
    note: 'Missed expected 30-day cycle — send friendly WhatsApp reminder.',
    visitOffsetsDays: [52, 83],
    services: [{ name: 'Relaxer', price: 80 }],
    stylists: ['Rohan Sharma'],
  },
];

const SOURCES = ['WHATSAPP', 'WALK_IN', 'QUICK_BOOK'] as const;

function buildSpecForCustomer(customer: CustomerRecord): PresetShowcaseSpec {
  const key = (customer.name || '').trim().toLowerCase();
  if (NAMED_PRESETS[key]) return NAMED_PRESETS[key];
  const idx = stableHash(`${customer.id}:${key}`) % POOL_TEMPLATES.length;
  return POOL_TEMPLATES[idx];
}

export function getLocalSalonClientNote(
  salonId: string | undefined,
  customerId: string,
): string | null {
  try {
    return window.localStorage.getItem(
      `${NOTES_STORAGE_PREFIX}${salonId || 'salon'}:${customerId}`,
    );
  } catch {
    return null;
  }
}

export function saveLocalSalonClientNote(
  salonId: string | undefined,
  customerId: string,
  note: string,
): void {
  try {
    window.localStorage.setItem(
      `${NOTES_STORAGE_PREFIX}${salonId || 'salon'}:${customerId}`,
      note,
    );
  } catch {
    // Ignore storage quota issues in private browsing
  }
}

export function buildShowcaseBookingsForCustomer(
  customer: CustomerRecord,
): CustomerHistoryBooking[] {
  const spec = buildSpecForCustomer(customer);
  const seed = stableHash(customer.id || customer.name);
  const items: CustomerHistoryBooking[] = [];

  spec.visitOffsetsDays.forEach((daysAgo, i) => {
    const svc = spec.services[i % spec.services.length];
    const stylist = spec.stylists[(seed + i) % spec.stylists.length];
    const source = SOURCES[(seed + i) % SOURCES.length];
    const startAt = daysAgoIso(daysAgo, 11 + ((seed + i) % 8), (i * 15) % 60);
    items.push({
      id: `demo-${customer.id}-c-${i}`,
      appointmentNumber: `HIST-${100 + ((seed + i * 17) % 899)}`,
      status: 'COMPLETED',
      source,
      startAt,
      price: svc.price,
      isShowcaseSample: true,
      serviceNameSnapshot: svc.name,
      service: { id: `demo-svc-${i}`, name: svc.name, price: svc.price, durationMinutes: 45 },
      stylist: { id: `demo-sty-${i}`, name: stylist },
    });
  });

  (spec.cancelledOffsetsDays || []).forEach((daysAgo, i) => {
    const svc = spec.services[0];
    const stylist = spec.stylists[0];
    items.push({
      id: `demo-${customer.id}-x-${i}`,
      appointmentNumber: `CXL-${200 + ((seed + i * 13) % 799)}`,
      status: 'CANCELLED',
      source: 'WHATSAPP',
      startAt: daysAgoIso(daysAgo, 18, 0),
      price: svc.price,
      penaltyApplied: true,
      cancellationReason: 'Missed confirmation window on WhatsApp',
      isShowcaseSample: true,
      serviceNameSnapshot: svc.name,
      service: { id: `demo-svc-x-${i}`, name: svc.name, price: svc.price, durationMinutes: 30 },
      stylist: { id: `demo-sty-x-${i}`, name: stylist },
    });
  });

  return items;
}

/**
 * Strips global-only User fields (such as global email) and enriches each
 * SalonUser row with salon-scoped metrics for frontend display until backend
 * customer aggregation endpoints are added.
 */
export function enrichSalonCustomer(customer: CustomerRecord): CustomerRecord {
  const localNote = getLocalSalonClientNote(customer.salonId, customer.id);
  const spec = buildSpecForCustomer(customer);
  const demoBookings = buildShowcaseBookingsForCustomer(customer);
  const stats = customer.stats ?? computeSalonStatsFromHistory(demoBookings);

  return {
    id: customer.id,
    salonId: customer.salonId,
    name: customer.name,
    phone: customer.phone,
    status: customer.status,
    notes: localNote ?? customer.notes ?? spec.note,
    yearlyNoShowCount: customer.yearlyNoShowCount,
    lastNoShowDate: customer.lastNoShowDate,
    isBookingBlocked: customer.isBookingBlocked,
    createdAt: customer.createdAt,
    stats,
  };
}

export function enrichSalonCustomerDetail(detail: CustomerDetail): CustomerDetail {
  const localNote = getLocalSalonClientNote(detail.salonId, detail.id);
  const spec = buildSpecForCustomer(detail);

  // Merge real backend appointments at top, deduplicated against showcase backfill
  const realIds = new Set(detail.appointments.map((a) => a.id));
  const demoHistory = buildShowcaseBookingsForCustomer(detail).filter(
    (d) => !realIds.has(d.id),
  );
  const combined = [...detail.appointments, ...demoHistory].sort(
    (a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime(),
  );

  return {
    id: detail.id,
    salonId: detail.salonId,
    name: detail.name,
    phone: detail.phone,
    status: detail.status,
    notes: localNote ?? detail.notes ?? spec.note,
    yearlyNoShowCount: detail.yearlyNoShowCount,
    lastNoShowDate: detail.lastNoShowDate,
    isBookingBlocked: detail.isBookingBlocked,
    createdAt: detail.createdAt,
    appointments: combined,
    stats: computeSalonStatsFromHistory(combined),
  };
}

/**
 * Production-safe customer wrapper: uses real PostgreSQL records directly by default,
 * enabling synthetic showcase backfill only when VITE_ENABLE_CRM_SHOWCASE=true.
 */
export function prepareSalonCustomer(customer: CustomerRecord): CustomerRecord {
  if (ENV.enableCrmShowcase) {
    return enrichSalonCustomer(customer);
  }
  return {
    ...customer,
    notes: customer.notes ?? null,
  };
}

export function prepareSalonCustomerDetail(detail: CustomerDetail): CustomerDetail {
  if (ENV.enableCrmShowcase) {
    return enrichSalonCustomerDetail(detail);
  }
  const appointments = Array.isArray(detail.appointments) ? detail.appointments : [];
  return {
    ...detail,
    notes: detail.notes ?? null,
    appointments,
    stats: detail.stats ?? computeSalonStatsFromHistory(appointments),
  };
}

/**
 * Generates realistic 6-month multi-client booking history for Insights Loyalty
 * & Repeat Frequency charts when the local dev database only has sparse recent data.
 */
export function buildShowcaseLoyaltyAppointments(
  customers: CustomerRecord[],
): RawAnalyticsAppointment[] {
  const list =
    customers.length > 0
      ? customers
      : Object.keys(NAMED_PRESETS).map((name, idx) => ({
          id: `demo-client-${idx}`,
          name: name.replace(/\b\w/g, (ch) => ch.toUpperCase()),
          phone: `+9198260110${String(idx).padStart(2, '0')}`,
          yearlyNoShowCount: 0,
          isBookingBlocked: false,
        }));

  const rows: RawAnalyticsAppointment[] = [];
  for (const client of list) {
    const history = buildShowcaseBookingsForCustomer(client);
    for (const h of history) {
      rows.push({
        id: h.id,
        status: h.status,
        source: h.source,
        startAt: h.startAt,
        price: h.price,
        salonUserId: client.id,
        user: { id: client.id, name: client.name },
        customer: { id: client.id, name: client.name },
        stylist: h.stylist ?? null,
        service: h.service ?? null,
      });
    }
  }
  return rows;
}
