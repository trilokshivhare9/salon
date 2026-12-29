import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { bookingsApi } from '@/features/bookings/api';
import { bookingsQueryKeys } from '@/features/bookings/hooks/useBookingsData';
import { resolveBookingDateRange } from '@/features/bookings/utils/date-presets';
import { deskApi } from '@/features/desk/api';
import { getLocalIsoDate } from '@/lib/utils/date-time';

export const deskQueryKeys = {
  all: ['desk'] as const,
  summary: (date: string) => ['desk', 'summary', date] as const,
  queue: (params: { date: string; status: string; stylistId: string }) =>
    ['desk', 'queue', params] as const,
  profile: () => ['desk', 'profile'] as const,
  staff: () => ['desk', 'staff'] as const,
  services: () => ['desk', 'services'] as const,
};

export function useDeskData(params: {
  date: string;
  statusFilter: string;
  stylistIdFilter: string;
}) {
  const todayIso = getLocalIsoDate();
  const upcomingWindow = useMemo(
    () => resolveBookingDateRange('upcoming30d', todayIso, todayIso),
    [todayIso],
  );

  const summaryQuery = useQuery({
    queryKey: deskQueryKeys.summary(params.date),
    queryFn: () => deskApi.getDashboardSummary(params.date),
  });

  const queueQuery = useQuery({
    queryKey: deskQueryKeys.queue({
      date: params.date,
      status: params.statusFilter,
      stylistId: params.stylistIdFilter,
    }),
    queryFn: () =>
      deskApi.getQueue({
        date: params.date,
        status: params.statusFilter,
        stylistId: params.stylistIdFilter || undefined,
        page: 1,
        limit: 50,
      }),
  });

  const upcomingQuery = useQuery({
    queryKey: bookingsQueryKeys.upcomingLookahead(
      upcomingWindow.startDate,
      upcomingWindow.endDate,
    ),
    queryFn: () =>
      bookingsApi.getAppointmentsRange({
        startDate: upcomingWindow.startDate,
        endDate: upcomingWindow.endDate,
      }),
    staleTime: 30_000,
  });

  const profileQuery = useQuery({
    queryKey: deskQueryKeys.profile(),
    queryFn: () => deskApi.getSalonProfile(),
    staleTime: 60_000,
  });

  const staffQuery = useQuery({
    queryKey: deskQueryKeys.staff(),
    queryFn: () => deskApi.getStaffList(),
    staleTime: 60_000,
  });

  const servicesQuery = useQuery({
    queryKey: deskQueryKeys.services(),
    queryFn: () => deskApi.getServicesList(),
    staleTime: 60_000,
  });

  return {
    summaryQuery,
    queueQuery,
    upcomingQuery,
    profileQuery,
    staffQuery,
    servicesQuery,
  };
}
