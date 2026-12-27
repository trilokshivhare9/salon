import { useMutation, useQueryClient } from '@tanstack/react-query';
import { servicesApi } from '@/features/services/api';
import type {
  BulkImportItemInput,
  ServiceCategoryFormInput,
  ServiceFormInput,
} from '@/features/services/schemas';
import { servicesQueryKeys } from '@/features/services/hooks/useServicesData';
import { deskQueryKeys } from '@/features/desk/hooks/useDeskData';
import { useToast } from '@/components/ui/Toast';

export function useServicesMutations() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const invalidateCatalog = () => {
    void queryClient.invalidateQueries({ queryKey: servicesQueryKeys.all });
    void queryClient.invalidateQueries({ queryKey: deskQueryKeys.services() });
    void queryClient.invalidateQueries({ queryKey: deskQueryKeys.profile() });
    void queryClient.invalidateQueries({ queryKey: deskQueryKeys.all });
  };

  const createServiceMutation = useMutation({
    mutationFn: (payload: ServiceFormInput) => servicesApi.createService(payload),
    onSuccess: (svc) => {
      invalidateCatalog();
      showToast(`"${svc.name}" added to your salon menu.`, 'success');
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to add service.',
        'error',
      );
    },
  });

  const updateServiceMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: Partial<ServiceFormInput>;
    }) => servicesApi.updateService(id, payload),
    onSuccess: (svc) => {
      invalidateCatalog();
      showToast(`"${svc.name}" updated.`, 'success');
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to update service.',
        'error',
      );
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (id: string) => servicesApi.toggleServiceStatus(id),
    onSuccess: (svc) => {
      invalidateCatalog();
      showToast(
        `"${svc.name}" is now ${svc.status === 'ACTIVE' ? 'Active on WhatsApp' : 'Inactive'}.`,
        'info',
      );
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to toggle service status.',
        'error',
      );
    },
  });

  const deleteServiceMutation = useMutation({
    mutationFn: (id: string) => servicesApi.deleteService(id),
    onSuccess: () => {
      invalidateCatalog();
      showToast('Service deleted from catalog.', 'success');
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Cannot delete this service right now.',
        'error',
      );
    },
  });

  const createCategoryMutation = useMutation({
    mutationFn: (payload: ServiceCategoryFormInput) =>
      servicesApi.createCategory(payload),
    onSuccess: (cat) => {
      invalidateCatalog();
      showToast(`Category "${cat.name}" created.`, 'success');
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to create category.',
        'error',
      );
    },
  });

  const updateCategoryMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: Partial<ServiceCategoryFormInput>;
    }) => servicesApi.updateCategory(id, payload),
    onSuccess: (cat) => {
      invalidateCatalog();
      showToast(`Category "${cat.name}" updated.`, 'success');
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to update category.',
        'error',
      );
    },
  });

  const deleteCategoryMutation = useMutation({
    mutationFn: (id: string) => servicesApi.deleteCategory(id),
    onSuccess: () => {
      invalidateCatalog();
      showToast('Category deleted.', 'info');
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to delete category.',
        'error',
      );
    },
  });

  const scanAiMutation = useMutation({
    mutationFn: ({
      imageBase64,
      mimeType,
    }: {
      imageBase64: string;
      mimeType?: string;
    }) => servicesApi.scanMenuWithAi(imageBase64, mimeType),
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Failed to scan rate card image.',
        'error',
      );
    },
  });

  const bulkImportMutation = useMutation({
    mutationFn: (items: BulkImportItemInput[]) =>
      servicesApi.bulkImportServices(items),
    onSuccess: (res) => {
      invalidateCatalog();
      const count = res.importedCount ?? 0;
      showToast(
        `Imported ${count} service${count === 1 ? '' : 's'} into your menu!`,
        'success',
      );
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Bulk import failed.',
        'error',
      );
    },
  });

  const seedDefaultCategoriesMutation = useMutation({
    mutationFn: async (items: ServiceCategoryFormInput[]) => {
      const results = await Promise.allSettled(
        items.map((item) => servicesApi.createCategory(item)),
      );
      const created = results.filter((r) => r.status === 'fulfilled').length;
      return created;
    },
    onSuccess: (created) => {
      invalidateCatalog();
      if (created > 0) {
        showToast(
          `Added ${created} default salon categor${created === 1 ? 'y' : 'ies'}.`,
          'success',
        );
      }
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to add default categories.',
        'error',
      );
    },
  });

  return {
    createServiceMutation,
    updateServiceMutation,
    toggleStatusMutation,
    deleteServiceMutation,
    createCategoryMutation,
    updateCategoryMutation,
    deleteCategoryMutation,
    seedDefaultCategoriesMutation,
    scanAiMutation,
    bulkImportMutation,
  };
}
