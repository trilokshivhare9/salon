import { z } from 'zod';

export const SERVICE_GENDERS = ['MALE', 'FEMALE', 'UNISEX', 'KIDS'] as const;

export const serviceFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Service name must be at least 2 characters')
    .max(100, 'Service name cannot exceed 100 characters'),
  description: z
    .string()
    .trim()
    .max(500, 'Description cannot exceed 500 characters')
    .optional(),
  price: z.coerce
    .number()
    .min(1, 'Price must be at least ₹1 (free ₹0 services are not allowed)')
    .max(500000, 'Price cannot exceed ₹5,00,000'),
  durationMinutes: z.coerce
    .number()
    .int()
    .min(30, 'Duration must be at least 30 minutes')
    .max(480, 'Duration cannot exceed 480 minutes (8 hours)')
    .refine((val) => val % 15 === 0, {
      message: 'Duration must be a multiple of 15 minutes (e.g. 30, 45, 60)',
    }),
  category: z
    .string()
    .trim()
    .min(1, 'Select or enter a category')
    .max(50, 'Category name cannot exceed 50 characters'),
  categoryId: z.string().uuid().optional().or(z.literal('')),
  categoryIcon: z.string().trim().max(16).optional(),
  targetGender: z.enum(SERVICE_GENDERS).default('UNISEX'),
  stylistIds: z.array(z.string().min(1)).optional(),
});

export const serviceCategoryFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Category name is required')
    .max(50, 'Category name cannot exceed 50 characters'),
  icon: z.string().trim().min(1).max(16).default('✂️'),
  sortOrder: z.coerce.number().int().min(0).max(999).optional(),
});

export const bulkImportItemSchema = z.object({
  tempId: z.string().optional(),
  selected: z.boolean().optional(),
  name: z.string().trim().min(2, 'Service name must be at least 2 characters'),
  category: z.string().trim().min(1, 'Category is required'),
  price: z.coerce
    .number()
    .min(1, 'Each selected service needs a valid price (min ₹1)')
    .max(500000, 'Price cannot exceed ₹5,00,000'),
  durationMinutes: z.coerce
    .number()
    .int()
    .min(30, 'Minimum duration is 30 minutes')
    .max(480, 'Maximum duration is 480 minutes')
    .refine((val) => val % 15 === 0, {
      message: 'Duration must be a multiple of 15 minutes',
    }),
  targetGender: z.enum(SERVICE_GENDERS).default('UNISEX'),
  description: z.string().trim().max(500).optional(),
});

export const bulkImportPayloadSchema = z.object({
  services: z
    .array(bulkImportItemSchema)
    .min(1, 'Select at least one valid service to import'),
});

export const serviceStatsSummarySchema = z.object({
  countsByServiceId: z
    .record(
      z.string(),
      z.object({
        bookings: z.coerce.number().int().min(0).catch(0),
        completedRevenue: z.coerce.number().min(0).catch(0),
      }),
    )
    .catch({}),
  topServiceIds: z.array(z.string()).catch([]),
});

export const serviceDetailInsightsSchema = z.object({
  totalBookings: z.coerce.number().int().min(0).catch(0),
  completedBookings: z.coerce.number().int().min(0).catch(0),
  activeBookings: z.coerce.number().int().min(0).catch(0),
  cancelledBookings: z.coerce.number().int().min(0).catch(0),
  totalRevenue: z.coerce.number().min(0).catch(0),
  completionRatePct: z.coerce.number().min(0).max(100).catch(100),
  assignedStylistsCount: z.coerce.number().int().min(0).catch(0),
  totalActiveStylists: z.coerce.number().int().min(0).catch(0),
  floorCoveragePct: z.coerce.number().min(0).max(100).catch(0),
  trendSeries: z
    .array(
      z.object({
        key: z.string(),
        label: z.string(),
        fullLabel: z.string(),
        bookings: z.coerce.number().int().min(0).catch(0),
        completedBookings: z.coerce.number().int().min(0).catch(0),
        activeBookings: z.coerce.number().int().min(0).catch(0),
        revenue: z.coerce.number().min(0).catch(0),
      }),
    )
    .catch([]),
  stylistPerformance: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        bookings: z.coerce.number().int().min(0).catch(0),
        revenue: z.coerce.number().min(0).catch(0),
        sharePct: z.coerce.number().min(0).max(100).catch(0),
        isAssigned: z.boolean().catch(false),
      }),
    )
    .catch([]),
  channelSplit: z
    .array(
      z.object({
        channel: z.enum(['WhatsApp', 'Walk-In', 'Quick Book']),
        bookings: z.coerce.number().int().min(0).catch(0),
        sharePct: z.coerce.number().min(0).max(100).catch(0),
      }),
    )
    .catch([]),
  recentBookings: z
    .array(
      z.object({
        id: z.string(),
        appointmentNumber: z.string().optional(),
        clientName: z.string().catch('Guest'),
        stylistName: z.string().catch('Assigned Stylist'),
        startAt: z.string(),
        status: z.string(),
        source: z.string().catch('WHATSAPP'),
        linePrice: z.coerce.number().min(0).catch(0),
        visitTotalPrice: z.coerce.number().min(0).catch(0),
        lineCount: z.coerce.number().int().min(1).catch(1),
      }),
    )
    .catch([]),
});

export type ServiceFormInput = z.infer<typeof serviceFormSchema>;
export type ServiceCategoryFormInput = z.infer<typeof serviceCategoryFormSchema>;
export type BulkImportItemInput = z.infer<typeof bulkImportItemSchema>;
