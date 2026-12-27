import { ENDPOINTS } from '@/config/endpoints';
import { apiRequest } from '@/lib/http/http-client';
import type {
  AiExtractedService,
  ServiceCategoryRecord,
  ServiceDetailInsights,
  ServiceMenuBookingStats,
  ServiceRecord,
} from '@/features/services/types';
import {
  bulkImportPayloadSchema,
  serviceCategoryFormSchema,
  serviceDetailInsightsSchema,
  serviceFormSchema,
  serviceStatsSummarySchema,
  type BulkImportItemInput,
  type ServiceCategoryFormInput,
  type ServiceFormInput,
} from '@/features/services/schemas';
import { normalizeTargetGender } from '@/features/services/utils/category-icons';
import {
  buildDefaultServiceDescription,
  normalizeServiceCategory,
  normalizeServiceRecord,
} from '@/features/services/utils/service-filters';

function parseOrThrow<T>(
  schema: {
    safeParse: (v: unknown) => {
      success: boolean;
      data?: T;
      error?: { issues: Array<{ message: string }> };
    };
  },
  input: unknown,
  fallbackMsg: string,
): T {
  const res = schema.safeParse(input);
  if (!res.success || res.data === undefined) {
    throw new Error(res.error?.issues[0]?.message || fallbackMsg);
  }
  return res.data;
}

export const servicesApi = {
  async getServices(): Promise<ServiceRecord[]> {
    const raw = await apiRequest<unknown>(ENDPOINTS.SERVICES.LIST, {
      method: 'GET',
    });
    const list = Array.isArray(raw) ? raw : [];
    return list.map(normalizeServiceRecord);
  },

  async getServiceById(id: string): Promise<ServiceRecord> {
    if (!id.trim()) throw new Error('Service ID is required.');
    const raw = await apiRequest<unknown>(ENDPOINTS.SERVICES.DETAIL(id), {
      method: 'GET',
    });
    return normalizeServiceRecord(raw);
  },

  async getStatsSummary(): Promise<ServiceMenuBookingStats> {
    const raw = await apiRequest<unknown>(ENDPOINTS.SERVICES.SUMMARY, {
      method: 'GET',
    });
    const parsed = parseOrThrow(
      serviceStatsSummarySchema,
      raw,
      'Unexpected service booking summary format.',
    );
    return {
      countsByServiceId: parsed.countsByServiceId,
      topServiceIds: new Set(parsed.topServiceIds),
    };
  },

  async getServiceInsights(
    id: string,
    months = 6,
  ): Promise<ServiceDetailInsights> {
    if (!id.trim()) throw new Error('Service ID is required.');
    const raw = await apiRequest<unknown>(ENDPOINTS.SERVICES.INSIGHTS(id, months), {
      method: 'GET',
    });
    return parseOrThrow(
      serviceDetailInsightsSchema,
      raw,
      'Unexpected service insights format.',
    );
  },

  async createService(payload: ServiceFormInput): Promise<ServiceRecord> {
    const validated = parseOrThrow(
      serviceFormSchema,
      payload,
      'Invalid service details.',
    );
    const body = {
      name: validated.name,
      description: validated.description?.trim() || undefined,
      price: validated.price,
      durationMinutes: validated.durationMinutes,
      category: validated.category,
      categoryId: validated.categoryId || undefined,
      categoryIcon: validated.categoryIcon || undefined,
      targetGender: validated.targetGender,
      stylistIds: validated.stylistIds,
    };
    const raw = await apiRequest<unknown>(ENDPOINTS.SERVICES.CREATE, {
      method: 'POST',
      body,
    });
    return normalizeServiceRecord(raw);
  },

  async updateService(
    id: string,
    payload: Partial<ServiceFormInput>,
  ): Promise<ServiceRecord> {
    if (!id.trim()) throw new Error('Service ID is required.');
    const raw = await apiRequest<unknown>(ENDPOINTS.SERVICES.UPDATE(id), {
      method: 'PUT',
      body: {
        ...payload,
        ...(payload.description !== undefined
          ? { description: payload.description.trim() }
          : {}),
        categoryId: payload.categoryId || undefined,
        categoryIcon: payload.categoryIcon || undefined,
      },
    });
    return normalizeServiceRecord(raw);
  },

  async toggleServiceStatus(id: string): Promise<ServiceRecord> {
    const raw = await apiRequest<unknown>(ENDPOINTS.SERVICES.TOGGLE_STATUS(id), {
      method: 'PATCH',
      body: {},
    });
    return normalizeServiceRecord(raw);
  },

  deleteService(id: string) {
    return apiRequest<unknown>(ENDPOINTS.SERVICES.DELETE(id), {
      method: 'DELETE',
    });
  },

  async getCategories(): Promise<ServiceCategoryRecord[]> {
    const raw = await apiRequest<unknown>(ENDPOINTS.SERVICES.CATEGORIES, {
      method: 'GET',
    });
    const list = Array.isArray(raw) ? raw : [];
    return list.map(normalizeServiceCategory);
  },

  async createCategory(
    payload: ServiceCategoryFormInput,
  ): Promise<ServiceCategoryRecord> {
    const validated = parseOrThrow(
      serviceCategoryFormSchema,
      payload,
      'Invalid category details.',
    );
    const raw = await apiRequest<unknown>(ENDPOINTS.SERVICES.CATEGORY_CREATE, {
      method: 'POST',
      body: validated,
    });
    return normalizeServiceCategory(raw);
  },

  async updateCategory(
    id: string,
    payload: Partial<ServiceCategoryFormInput>,
  ): Promise<ServiceCategoryRecord> {
    const raw = await apiRequest<unknown>(ENDPOINTS.SERVICES.CATEGORY_UPDATE(id), {
      method: 'PATCH',
      body: payload,
    });
    return normalizeServiceCategory(raw);
  },

  deleteCategory(id: string) {
    return apiRequest<unknown>(ENDPOINTS.SERVICES.CATEGORY_DELETE(id), {
      method: 'DELETE',
    });
  },

  async suggestDescription(
    payload: {
      name: string;
      category?: string;
      targetGender?: 'UNISEX' | 'MALE' | 'FEMALE' | 'KIDS';
      durationMinutes?: number;
    },
    signal?: AbortSignal,
  ): Promise<{ description: string; source: 'ai' | 'template' }> {
    const cleanName = payload.name.trim();
    const fallbackGender = normalizeTargetGender(payload.targetGender);
    const localFallback = buildDefaultServiceDescription(
      cleanName,
      payload.category || 'General',
      fallbackGender,
    );

    if (cleanName.length < 2) {
      return { description: localFallback, source: 'template' };
    }

    try {
      const raw = await apiRequest<{
        description?: string;
        source?: 'ai' | 'template';
      }>(ENDPOINTS.SERVICES.SUGGEST_DESCRIPTION, {
        method: 'POST',
        timeoutMs: 6_000,
        signal,
        body: {
          name: cleanName,
          category: payload.category?.trim() || undefined,
          targetGender: fallbackGender,
          durationMinutes: payload.durationMinutes,
        },
      });
      const text = typeof raw?.description === 'string' ? raw.description.trim() : '';
      if (text.length >= 10) {
        return {
          description: text,
          source: raw?.source === 'ai' ? 'ai' : 'template',
        };
      }
      return { description: localFallback, source: 'template' };
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') throw err;
      return { description: localFallback, source: 'template' };
    }
  },

  async scanMenuWithAi(
    imageBase64: string,
    mimeType = 'image/jpeg',
  ): Promise<AiExtractedService[]> {
    const raw = await apiRequest<{
      success?: boolean;
      count?: number;
      services?: Array<Record<string, unknown>>;
    }>(ENDPOINTS.SERVICES.AI_SCAN, {
      method: 'POST',
      timeoutMs: 60_000,
      body: { imageBase64, mimeType },
    });

    const list = Array.isArray(raw?.services) ? raw.services : [];
    return list.map((item, idx) => {
      const name = String(item.name || '').trim();
      const category = String(item.category || 'General').trim() || 'General';
      const targetGender = normalizeTargetGender(
        item.targetGender as string | undefined,
      );
      const dur = Number(item.durationMinutes ?? 30);
      const roundedDuration = Math.max(30, Math.round(dur / 15) * 15);
      const price = Math.max(0, Math.round(Number(item.price ?? 0) || 0));
      const desc =
        typeof item.description === 'string' && item.description.trim()
          ? item.description.trim()
          : buildDefaultServiceDescription(name, category, targetGender);

      return {
        tempId: `ai-${Date.now()}-${idx}`,
        selected: true,
        name,
        category,
        price,
        durationMinutes: roundedDuration,
        targetGender,
        description: desc,
      };
    });
  },

  async bulkImportServices(items: BulkImportItemInput[]) {
    const validated = parseOrThrow(
      bulkImportPayloadSchema,
      { services: items },
      'Review highlighted service rows before importing.',
    );

    return apiRequest<{
      importedCount?: number;
      failedCount?: number;
      salonStatus?: string;
    }>(ENDPOINTS.SERVICES.BULK_IMPORT, {
      method: 'POST',
      body: { services: validated.services },
    });
  },
};
