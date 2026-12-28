import { z } from 'zod';

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD date');

export const appointmentsRangeQuerySchema = z.object({
  startDate: isoDateSchema,
  endDate: isoDateSchema,
  stylistId: z.string().trim().min(1).optional(),
  status: z.string().trim().min(1).optional(),
});

export const availabilityQuerySchema = z.object({
  salonSlug: z.string().trim().min(1, 'Salon slug is required'),
  serviceId: z.string().trim().min(1, 'Service ID is required'),
  serviceIds: z.array(z.string().trim().min(1)).optional(),
  date: isoDateSchema,
  stylistId: z.string().trim().min(1).optional(),
  minLeadTimeMinutes: z.number().int().min(0).max(1440).optional(),
  excludeAppointmentId: z.string().trim().min(1).optional(),
  stepMinutes: z.number().int().min(15).max(60).optional(),
});

export const instantRescheduleSchema = z.object({
  newDate: isoDateSchema,
  newStartTime: z.string().regex(/^\d{2}:\d{2}$/, 'Select an available HH:mm time slot'),
  stylistId: z.string().trim().min(1).optional(),
});

export const proposeRescheduleSchema = z.object({
  newStartAt: z.string().min(1, 'Missing proposed start time'),
  newEndAt: z.string().min(1, 'Missing proposed end time'),
  proposedStylistId: z.string().trim().min(1).optional(),
});

export const reassignStylistSchema = z.object({
  stylistId: z.string().trim().min(1, 'Select a specialist'),
  reason: z.string().trim().max(240).optional(),
});

export const customerStrikesSchema = z.object({
  yearlyNoShowCount: z.number().int().min(0).max(3),
  isBookingBlocked: z.boolean(),
});

export const customerNotesSchema = z.object({
  notes: z.string().max(500, 'Salon note must be 500 characters or fewer.'),
});

export const clientSalonStatsSchema = z.object({
  completedVisits: z.coerce.number().int().min(0).catch(0),
  upcomingVisits: z.coerce.number().int().min(0).catch(0),
  cancelledCount: z.coerce.number().int().min(0).catch(0),
  totalSpend: z.coerce.number().min(0).catch(0),
  avgTicket: z.coerce.number().min(0).catch(0),
  lastVisitAt: z.string().nullable().catch(null),
  avgVisitGapDays: z.coerce.number().min(0).nullable().catch(null),
  topService: z.string().nullable().catch(null),
  topStylist: z.string().nullable().catch(null),
});

export const customerRecordSchema = z.object({
  id: z.string().min(1),
  userId: z.string().optional(),
  salonId: z.string().optional(),
  name: z.string().catch('Unnamed Client'),
  phone: z.string().catch(''),
  email: z.string().nullable().optional(),
  status: z.string().optional(),
  notes: z.string().nullable().optional(),
  yearlyNoShowCount: z.coerce.number().int().min(0).catch(0),
  lastNoShowDate: z.string().nullable().optional(),
  isBookingBlocked: z.boolean().catch(false),
  createdAt: z.string().optional(),
  stats: clientSalonStatsSchema.optional(),
});

export const customerListPayloadSchema = z.object({
  data: z.array(customerRecordSchema),
  meta: z.object({
    total: z.coerce.number().int().min(0).catch(0),
    page: z.coerce.number().int().min(1).catch(1),
    limit: z.coerce.number().int().min(1).catch(20),
    totalPages: z.coerce.number().int().min(1).catch(1),
    summary: z
      .object({
        allCount: z.coerce.number().int().min(0).catch(0),
        vipCount: z.coerce.number().int().min(0).optional(),
        repeatCount: z.coerce.number().int().min(0).catch(0),
        attentionCount: z.coerce.number().int().min(0).catch(0),
        blockedCount: z.coerce.number().int().min(0).catch(0),
      })
      .optional(),
  }),
});

export const customerHistoryBookingSchema = z.object({
  id: z.string(),
  appointmentNumber: z.string().optional(),
  status: z.string(),
  source: z.string().optional(),
  startAt: z.string(),
  endAt: z.string().optional(),
  price: z.coerce.number().catch(0),
  cancellationReason: z.string().nullable().optional(),
  penaltyApplied: z.boolean().optional(),
  notes: z.string().nullable().optional(),
  service: z
    .object({
      id: z.string(),
      name: z.string(),
      durationMinutes: z.coerce.number().optional(),
      price: z.coerce.number().optional(),
    })
    .nullable()
    .optional(),
  serviceNameSnapshot: z.string().nullable().optional(),
  stylist: z
    .object({
      id: z.string(),
      name: z.string(),
    })
    .nullable()
    .optional(),
  services: z
    .array(
      z.object({
        id: z.string().optional(),
        serviceId: z.string().nullable().optional(),
        serviceNameSnapshot: z.string().nullable().optional(),
        durationMinutes: z.coerce.number().optional(),
        price: z.coerce.number().optional(),
        service: z
          .object({
            id: z.string().optional(),
            name: z.string(),
          })
          .nullable()
          .optional(),
      }),
    )
    .optional(),
});

export const customerDetailSchema = customerRecordSchema.extend({
  appointments: z.array(customerHistoryBookingSchema).default([]),
  topServices: z
    .array(
      z.object({
        name: z.string(),
        count: z.coerce.number().int().min(0).catch(0),
        spend: z.coerce.number().min(0).catch(0),
      }),
    )
    .optional(),
  appointmentsMeta: z
    .object({
      total: z.coerce.number().int().min(0).catch(0),
      page: z.coerce.number().int().min(1).catch(1),
      limit: z.coerce.number().int().min(1).catch(25),
      totalPages: z.coerce.number().int().min(1).catch(1),
    })
    .optional(),
});

export type InstantRescheduleInput = z.infer<typeof instantRescheduleSchema>;
export type ProposeRescheduleInput = z.infer<typeof proposeRescheduleSchema>;
export type CustomerStrikesInput = z.infer<typeof customerStrikesSchema>;
export type CustomerNotesInput = z.infer<typeof customerNotesSchema>;
