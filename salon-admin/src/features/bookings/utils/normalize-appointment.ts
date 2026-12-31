import { normalizeAppointmentStatus } from '@/config/booking-enums';
import type { BookingRecord } from '@/features/bookings/types';

function asRecord(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' ? (val as Record<string, unknown>) : {};
}

function asString(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : val != null ? String(val) : fallback;
}

function asNumber(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Unifies raw Prisma records from `GET /appointments` and queue records
 * from `GET /appointments/queue` into one strongly-typed `BookingRecord`.
 */
export function normalizeAppointmentRecord(raw: unknown): BookingRecord {
  const rec = asRecord(raw);
  const salonUser = asRecord(rec.salonUser);
  const customerSource = asRecord(
    rec.customer && typeof rec.customer === 'object'
      ? rec.customer
      : rec.user && typeof rec.user === 'object'
        ? rec.user
        : salonUser.user,
  );
  const stylistSource = asRecord(rec.stylist);
  const singleServiceSource = asRecord(rec.service);

  const rawServices = Array.isArray(rec.services) ? rec.services : [];
  const mappedServices = rawServices.map((entry, idx) => {
    const item = asRecord(entry);
    const nested = asRecord(item.service);
    return {
      id: asString(item.id, `${asString(rec.id)}-svc-${idx}`),
      serviceId: ((item.serviceId as string | null) ?? asString(nested.id)) || null,
      name:
        asString(item.serviceNameSnapshot) ||
        asString(item.name) ||
        asString(item.nameSnapshot) ||
        asString(nested.name) ||
        'Salon Service',
      category: nested.category ? asString(nested.category) : null,
      durationMinutes: asNumber(
        item.durationMinutes ?? item.durationSnapshot ?? nested.durationMinutes,
        30,
      ),
      price: asNumber(item.price ?? item.priceSnapshot ?? nested.price, 0),
      orderIndex: asNumber(item.orderIndex, idx),
    };
  });

  if (mappedServices.length === 0 && (rec.serviceId || singleServiceSource.name || rec.serviceNameSnapshot)) {
    mappedServices.push({
      id: asString(singleServiceSource.id || rec.serviceId || `${asString(rec.id)}-svc-0`),
      serviceId: ((rec.serviceId as string | null) ?? asString(singleServiceSource.id)) || null,
      name:
        asString(rec.serviceNameSnapshot) ||
        asString(singleServiceSource.name) ||
        'Salon Service',
      category: singleServiceSource.category ? asString(singleServiceSource.category) : null,
      durationMinutes: asNumber(
        rec.totalDurationMinutes ?? singleServiceSource.durationMinutes,
        30,
      ),
      price: asNumber(rec.totalPrice ?? rec.price ?? singleServiceSource.price, 0),
      orderIndex: 0,
    });
  }

  const totalDurationMinutes =
    asNumber(rec.totalDurationMinutes, 0) ||
    mappedServices.reduce((sum, s) => sum + s.durationMinutes, 0) ||
    30;

  const totalPrice =
    asNumber(rec.totalPrice, 0) ||
    asNumber(rec.price, 0) ||
    mappedServices.reduce((sum, s) => sum + s.price, 0);

  return {
    id: asString(rec.id),
    appointmentNumber: asString(rec.appointmentNumber, asString(rec.id).slice(-6).toUpperCase()),
    status: normalizeAppointmentStatus(asString(rec.status, 'BOOKED')),
    source: asString(rec.source, 'WHATSAPP'),
    bookingType: rec.bookingType ? asString(rec.bookingType) : undefined,
    startAt: asString(rec.startAt),
    endAt: asString(rec.endAt),
    proposedStartAt: rec.proposedStartAt ? asString(rec.proposedStartAt) : null,
    proposedEndAt: rec.proposedEndAt ? asString(rec.proposedEndAt) : null,
    expiresAt: rec.expiresAt ? asString(rec.expiresAt) : null,
    nextActionType: rec.nextActionType ? asString(rec.nextActionType) : null,
    nextActionAt: rec.nextActionAt ? asString(rec.nextActionAt) : null,
    clientEtaStatus: rec.clientEtaStatus ? asString(rec.clientEtaStatus) : null,
    reminder2hSentAt: rec.reminder2hSentAt ? asString(rec.reminder2hSentAt) : null,
    reminder10mSentAt: rec.reminder10mSentAt ? asString(rec.reminder10mSentAt) : null,
    lateFollowUpSentAt: rec.lateFollowUpSentAt ? asString(rec.lateFollowUpSentAt) : null,
    cancelledBy: rec.cancelledBy ? asString(rec.cancelledBy) : null,
    cancelledAt: rec.cancelledAt ? asString(rec.cancelledAt) : null,
    penaltyApplied: Boolean(rec.penaltyApplied),
    createdAt: rec.createdAt ? asString(rec.createdAt) : null,
    updatedAt: rec.updatedAt ? asString(rec.updatedAt) : null,
    serviceId:
      (rec.serviceId as string | null) ??
      mappedServices[0]?.serviceId ??
      null,
    customer: {
      id: asString(salonUser.id || customerSource.id),
      name: asString(customerSource.name, 'Customer'),
      phone: asString(customerSource.phone),
      email: customerSource.email ? asString(customerSource.email) : null,
    },
    customerStrikes: asNumber(salonUser.yearlyNoShowCount, 0),
    customerBlocked: Boolean(salonUser.isBookingBlocked),
    customerLastNoShowDate: salonUser.lastNoShowDate
      ? asString(salonUser.lastNoShowDate)
      : null,
    customerNotes: salonUser.notes ? asString(salonUser.notes) : null,
    stylistSpecialization: stylistSource.specialization
      ? asString(stylistSource.specialization)
      : null,
    stylistPhone: stylistSource.phone ? asString(stylistSource.phone) : null,
    stylist: stylistSource.id
      ? {
          id: asString(stylistSource.id),
          name: asString(stylistSource.name, 'Stylist'),
          avatarUrl: stylistSource.profileImageUrl
            ? asString(stylistSource.profileImageUrl)
            : stylistSource.avatarUrl
              ? asString(stylistSource.avatarUrl)
              : null,
        }
      : null,
    services: mappedServices,
    totalDurationMinutes,
    totalPrice,
    cancellationReason: rec.cancellationReason
      ? asString(rec.cancellationReason)
      : null,
    notes: rec.notes ? asString(rec.notes) : null,
    feedback:
      rec.feedback && typeof rec.feedback === 'object'
        ? (rec.feedback as BookingRecord['feedback'])
        : null,
  };
}
