import { z } from 'zod';
import { emailSchema, phoneSchema } from '@/lib/validation/common';
import type { DayOfWeek, SalonClosureType, StylistLeaveType } from '@/features/stylists/types';

export const DAY_ORDER: DayOfWeek[] = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
];

const HH_MM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const stylistFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Stylist name must be at least 2 characters.')
    .max(60, 'Stylist name cannot exceed 60 characters.'),
  phone: z
    .string()
    .trim()
    .optional()
    .refine(
      (v) => !v || phoneSchema.safeParse(v).success,
      'Enter a valid 10-digit Indian mobile starting with 6–9 (or +country code).',
    ),
  email: z
    .string()
    .trim()
    .optional()
    .refine(
      (v) => !v || emailSchema.safeParse(v).success,
      'Enter a valid email address (e.g. stylist@salon.com).',
    ),
  bio: z
    .string()
    .trim()
    .max(240, 'Bio description should be under 240 characters.')
    .optional(),
  profileImageUrl: z.string().optional().nullable(),
  followsSalonSchedule: z.boolean().default(true),
  serviceIds: z.array(z.string()).optional(),
});

export type StylistFormInput = z.infer<typeof stylistFormSchema>;

function toMins(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export const breakFormSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'Break title is required (e.g. Lunch Break).')
      .max(40, 'Keep break title under 40 characters.'),
    startTime: z.string().regex(HH_MM_REGEX, 'Select a valid start time.'),
    endTime: z.string().regex(HH_MM_REGEX, 'Select a valid end time.'),
    days: z
      .array(z.enum(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']))
      .min(1, 'Select at least one day for this break.'),
  })
  .refine((val) => toMins(val.startTime) < toMins(val.endTime), {
    message: 'Break end time must be after start time.',
    path: ['endTime'],
  })
  .refine(
    (val) => {
      const diff = toMins(val.endTime) - toMins(val.startTime);
      return diff >= 15 && diff % 15 === 0;
    },
    {
      message: 'Break duration must be at least 15 minutes (in 15-min steps).',
      path: ['endTime'],
    },
  );

export type BreakFormInput = z.infer<typeof breakFormSchema>;

export const applyLeaveSchema = z
  .object({
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a valid start date.'),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a valid end date.'),
    isPartialDay: z.boolean().default(false),
    startTime: z.string().optional(),
    endTime: z.string().optional(),
    leaveType: z.enum([
      'SICK_LEAVE',
      'CASUAL_LEAVE',
      'EMERGENCY_LEAVE',
      'UNPAID_LEAVE',
      'OTHER',
    ] as [StylistLeaveType, ...StylistLeaveType[]]),
    reason: z.string().trim().max(120).optional(),
    notes: z.string().trim().max(300).optional(),
  })
  .refine((val) => val.endDate >= val.startDate, {
    message: 'End date cannot be earlier than start date.',
    path: ['endDate'],
  })
  .refine(
    (val) => {
      if (!val.isPartialDay) return true;
      if (!val.startTime || !val.endTime) return false;
      return HH_MM_REGEX.test(val.startTime) && HH_MM_REGEX.test(val.endTime) && toMins(val.startTime) < toMins(val.endTime);
    },
    {
      message: 'For specific hours, start time must be earlier than end time.',
      path: ['endTime'],
    },
  );

export type ApplyLeaveFormInput = z.infer<typeof applyLeaveSchema>;

export const closureFormSchema = z
  .object({
    closureType: z.enum([
      'HOLIDAY',
      'FESTIVAL',
      'EMERGENCY_CLOSURE',
      'OTHER',
    ] as [SalonClosureType, ...SalonClosureType[]]),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a start date.'),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick an end date.'),
    isPartialDay: z.boolean().default(false).optional(),
    startTime: z.string().optional(),
    endTime: z.string().optional(),
    reason: z.string().trim().max(120).optional(),
    notes: z.string().trim().max(300).optional(),
  })
  .refine((val) => val.endDate >= val.startDate, {
    message: 'Closure end date cannot be earlier than start date.',
    path: ['endDate'],
  })
  .refine(
    (val) => {
      if (!val.isPartialDay) return true;
      return val.startDate === val.endDate;
    },
    {
      message: 'Partial-day closure can only be set for a single date.',
      path: ['endDate'],
    },
  )
  .refine(
    (val) => {
      if (!val.isPartialDay) return true;
      if (!val.startTime || !val.endTime) return false;
      return (
        HH_MM_REGEX.test(val.startTime) &&
        HH_MM_REGEX.test(val.endTime) &&
        toMins(val.startTime) < toMins(val.endTime)
      );
    },
    {
      message: 'For specific hours, start time must be earlier than end time.',
      path: ['endTime'],
    },
  );

export type ClosureFormInput = z.infer<typeof closureFormSchema>;

export const stylistDetailInsightsSchema = z.object({
  completedBookings: z.coerce.number().int().min(0).catch(0),
  upcomingBookings: z.coerce.number().int().min(0).catch(0),
  revenue: z.coerce.number().min(0).catch(0),
  topServices: z
    .array(
      z.object({
        name: z.string(),
        bookings: z.coerce.number().int().min(0).catch(0),
        revenue: z.coerce.number().min(0).catch(0),
      }),
    )
    .catch([]),
  nextBookings: z
    .array(
      z.object({
        id: z.string(),
        appointmentNumber: z.string().optional(),
        clientName: z.string().catch('Client'),
        serviceName: z.string().catch('Salon Service'),
        startAt: z.string(),
        status: z.string(),
        price: z.coerce.number().min(0).catch(0),
      }),
    )
    .catch([]),
});
