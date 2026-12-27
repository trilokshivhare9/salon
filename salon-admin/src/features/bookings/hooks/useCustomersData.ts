import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { customersApi } from '@/features/bookings/api';
import { useToast } from '@/components/ui/Toast';

export const customersQueryKeys = {
  all: ['customers'] as const,
  list: (params: {
    search: string;
    segment?: string;
    sort?: string;
    page: number;
    limit: number;
  }) => ['customers', 'list', params] as const,
  detail: (id: string) => ['customers', 'detail', id] as const,
};

export function useCustomersList(params: {
  search: string;
  segment?: string;
  sort?: string;
  page: number;
  limit?: number;
  enabled?: boolean;
}) {
  const limit = params.limit ?? 50;
  return useQuery({
    queryKey: customersQueryKeys.list({
      search: params.search,
      segment: params.segment || 'ALL',
      sort: params.sort || 'HIGHLIGHTED',
      page: params.page,
      limit,
    }),
    queryFn: () =>
      customersApi.getCustomers({
        search: params.search || undefined,
        segment: params.segment && params.segment !== 'ALL' ? params.segment : undefined,
        sort: params.sort || undefined,
        page: params.page,
        limit,
      }),
    enabled: params.enabled ?? true,
  });
}

export function useCustomerDetail(customerId: string | null) {
  return useQuery({
    queryKey: customersQueryKeys.detail(customerId || 'none'),
    queryFn: () => customersApi.getCustomerById(customerId!),
    enabled: Boolean(customerId),
  });
}

export function useCustomerMutations() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const invalidateCustomersAndBookings = () => {
    queryClient.invalidateQueries({ queryKey: customersQueryKeys.all });
    queryClient.invalidateQueries({ queryKey: ['bookings'] });
    queryClient.invalidateQueries({ queryKey: ['desk'] });
  };

  const unblockMutation = useMutation({
    mutationFn: (id: string) => customersApi.unblockCustomer(id),
    onSuccess: () => {
      invalidateCustomersAndBookings();
      showToast('Client unblocked & strikes cleared.', 'success');
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to unblock client.',
        'error',
      );
    },
  });

  const strikesMutation = useMutation({
    mutationFn: ({
      id,
      yearlyNoShowCount,
      isBookingBlocked,
    }: {
      id: string;
      yearlyNoShowCount: number;
      isBookingBlocked: boolean;
    }) =>
      customersApi.updateCustomerStrikes(id, {
        yearlyNoShowCount,
        isBookingBlocked,
      }),
    onSuccess: () => {
      invalidateCustomersAndBookings();
      showToast('Client strike profile updated.', 'success');
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to update client strikes.',
        'error',
      );
    },
  });

  const notesMutation = useMutation({
    mutationFn: ({ id, notes }: { id: string; notes: string }) =>
      customersApi.updateCustomerNotes(id, notes),
    onSuccess: () => {
      invalidateCustomersAndBookings();
      showToast('Salon reception note saved.', 'success');
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to save reception note.',
        'error',
      );
    },
  });

  return {
    unblockMutation,
    strikesMutation,
    notesMutation,
  };
}
