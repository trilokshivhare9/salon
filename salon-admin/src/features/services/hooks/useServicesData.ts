import { useQuery } from '@tanstack/react-query';
import { servicesApi } from '@/features/services/api';
import { deskApi } from '@/features/desk/api';
import { deskQueryKeys } from '@/features/desk/hooks/useDeskData';

export const servicesQueryKeys = {
  all: ['services'] as const,
  list: () => ['services', 'list'] as const,
  statsSummary: () => ['services', 'stats', 'summary'] as const,
  detail: (id: string) => ['services', 'detail', id] as const,
  insights: (id: string, months = 6) =>
    ['services', 'insights', id, months] as const,
  categories: () => ['services', 'categories'] as const,
};

export function useServicesCatalog() {
  const servicesQuery = useQuery({
    queryKey: servicesQueryKeys.list(),
    queryFn: () => servicesApi.getServices(),
  });

  const categoriesQuery = useQuery({
    queryKey: servicesQueryKeys.categories(),
    queryFn: () => servicesApi.getCategories(),
  });

  const staffQuery = useQuery({
    queryKey: deskQueryKeys.staff(),
    queryFn: () => deskApi.getStaffList(),
    staleTime: 60_000,
  });

  return { servicesQuery, categoriesQuery, staffQuery };
}

export function useServicesBookingSummary() {
  return useQuery({
    queryKey: servicesQueryKeys.statsSummary(),
    queryFn: () => servicesApi.getStatsSummary(),
    staleTime: 30_000,
  });
}

export function useServiceDetail(serviceId: string | undefined) {
  return useQuery({
    queryKey: servicesQueryKeys.detail(serviceId || 'none'),
    queryFn: () => servicesApi.getServiceById(serviceId!),
    enabled: Boolean(serviceId),
  });
}

export function useServiceInsights(
  serviceId: string | undefined,
  months = 6,
) {
  return useQuery({
    queryKey: servicesQueryKeys.insights(serviceId || 'none', months),
    queryFn: () => servicesApi.getServiceInsights(serviceId!, months),
    enabled: Boolean(serviceId),
    staleTime: 30_000,
  });
}
