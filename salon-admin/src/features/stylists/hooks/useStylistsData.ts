import { useQuery } from '@tanstack/react-query';
import { stylistsApi } from '@/features/stylists/api';
import { servicesApi } from '@/features/services/api';
import { servicesQueryKeys } from '@/features/services/hooks/useServicesData';
import { toIsoLocalDate } from '@/features/stylists/utils/schedule-summary';

export const stylistsQueryKeys = {
  all: ['stylists'] as const,
  list: (date?: string) => ['stylists', 'list', date || 'today'] as const,
  detail: (id: string) => ['stylists', 'detail', id] as const,
  insights: (id: string) => ['stylists', 'insights', id] as const,
  workingHours: (id: string) => ['stylists', 'working-hours', id] as const,
  breaks: (id: string) => ['stylists', 'breaks', id] as const,
  leaves: (id: string) => ['stylists', 'leaves', id] as const,
  salonHours: () => ['stylists', 'salon-hours'] as const,
  salonBreaks: () => ['stylists', 'salon-breaks'] as const,
  salonClosures: () => ['stylists', 'salon-closures'] as const,
  salonCalendar: (month: string) => ['stylists', 'salon-calendar', month] as const,
  staffCalendar: (id: string, month: string) =>
    ['stylists', 'calendar', id, month] as const,
  holidays: (year?: number) => ['stylists', 'holidays', year || 'current'] as const,
};

export function useStylistsRoster(date = toIsoLocalDate()) {
  const stylistsQuery = useQuery({
    queryKey: stylistsQueryKeys.list(date),
    queryFn: () => stylistsApi.getStylists(date),
  });

  const salonHoursQuery = useQuery({
    queryKey: stylistsQueryKeys.salonHours(),
    queryFn: () => stylistsApi.getSalonWorkingHours(),
    staleTime: 60_000,
  });

  const servicesQuery = useQuery({
    queryKey: servicesQueryKeys.list(),
    queryFn: () => servicesApi.getServices(),
    staleTime: 60_000,
  });

  return { stylistsQuery, salonHoursQuery, servicesQuery };
}

export function useStylistHubData(staffId: string | undefined) {
  const detailQuery = useQuery({
    queryKey: stylistsQueryKeys.detail(staffId || 'none'),
    queryFn: () => stylistsApi.getStylistById(staffId!),
    enabled: Boolean(staffId),
  });

  const insightsQuery = useQuery({
    queryKey: stylistsQueryKeys.insights(staffId || 'none'),
    queryFn: () => stylistsApi.getStylistInsights(staffId!),
    enabled: Boolean(staffId),
    staleTime: 30_000,
  });

  const workingHoursQuery = useQuery({
    queryKey: stylistsQueryKeys.workingHours(staffId || 'none'),
    queryFn: () => stylistsApi.getWorkingHours(staffId!),
    enabled: Boolean(staffId),
  });

  const breaksQuery = useQuery({
    queryKey: stylistsQueryKeys.breaks(staffId || 'none'),
    queryFn: () => stylistsApi.getStaffBreaks(staffId!),
    enabled: Boolean(staffId),
  });

  const leavesQuery = useQuery({
    queryKey: stylistsQueryKeys.leaves(staffId || 'none'),
    queryFn: () => stylistsApi.getLeaves(staffId!),
    enabled: Boolean(staffId),
  });

  const salonHoursQuery = useQuery({
    queryKey: stylistsQueryKeys.salonHours(),
    queryFn: () => stylistsApi.getSalonWorkingHours(),
    staleTime: 60_000,
  });

  const servicesQuery = useQuery({
    queryKey: servicesQueryKeys.list(),
    queryFn: () => servicesApi.getServices(),
    staleTime: 60_000,
  });

  const categoriesQuery = useQuery({
    queryKey: servicesQueryKeys.categories(),
    queryFn: () => servicesApi.getCategories(),
    staleTime: 60_000,
  });

  const closuresQuery = useQuery({
    queryKey: stylistsQueryKeys.salonClosures(),
    queryFn: () => stylistsApi.getSalonClosures(),
    staleTime: 60_000,
  });

  const rosterQuery = useQuery({
    queryKey: stylistsQueryKeys.list(),
    queryFn: () => stylistsApi.getStylists(),
    staleTime: 60_000,
  });

  return {
    detailQuery,
    insightsQuery,
    workingHoursQuery,
    breaksQuery,
    leavesQuery,
    salonHoursQuery,
    closuresQuery,
    servicesQuery,
    categoriesQuery,
    rosterQuery,
  };
}

export function useSalonScheduleData() {
  const salonHoursQuery = useQuery({
    queryKey: stylistsQueryKeys.salonHours(),
    queryFn: () => stylistsApi.getSalonWorkingHours(),
  });

  const salonBreaksQuery = useQuery({
    queryKey: stylistsQueryKeys.salonBreaks(),
    queryFn: () => stylistsApi.getSalonBreaks(),
  });

  const closuresQuery = useQuery({
    queryKey: stylistsQueryKeys.salonClosures(),
    queryFn: () => stylistsApi.getSalonClosures(),
  });

  const currentYear = new Date().getFullYear();
  const holidaysQuery = useQuery({
    queryKey: stylistsQueryKeys.holidays(currentYear),
    queryFn: () => stylistsApi.getHolidaySuggestions(currentYear),
    staleTime: 3_600_000,
  });

  return { salonHoursQuery, salonBreaksQuery, closuresQuery, holidaysQuery };
}
