import { z } from 'zod';
import { phoneSchema } from '@/lib/validation/common';

export const walkInSchema = z.object({
  customerPhone: phoneSchema,
  customerName: z.string().trim().max(80, 'Name too long').optional(),
  serviceIds: z.array(z.string().min(1)).min(1, 'Select at least 1 service.'),
  stylistId: z.string().optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid date is required.')
    .optional(),
  startTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Select an available time slot.'),
  notes: z.string().trim().max(240).optional(),
});

export type WalkInFormValues = z.infer<typeof walkInSchema>;

export const cancelBookingSchema = z.object({
  fault: z.enum(['CLIENT', 'SALON']),
  reasonCategory: z.enum([
    'CLIENT_UNRESPONSIVE',
    'CLIENT_MISTAKE',
    'SALON_EMERGENCY',
    'OTHER',
  ]),
  reason: z.string().trim().max(200).optional(),
  noPenalty: z.boolean().default(true),
});

export type CancelBookingFormValues = z.infer<typeof cancelBookingSchema>;
