import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { bookingsApi } from '@/features/bookings/api';
import { deskApi } from '@/features/desk/api';
import { deskQueryKeys } from '@/features/desk/hooks/useDeskData';
import { resolveBookingDateRange } from '@/features/bookings/utils/date-presets';
import { getLocalIsoDate } from '@/lib/utils/date-time';

export const bookingsQueryKeys = {
  all: ['bookings'] as const,
  range: (params: { startDate: string; endDate: string; stylistId?: string }) =>
    ['bookings', 'range', params] as const,
  upcomingLookahead: (startDate: string, endDate: string) =>
    ['bookings', 'upcoming-lookahead', { startDate, endDate }] as const,
  detail: (id: string) => ['bookings', 'detail', id] as const,
  availability: (params: {
    salonSlug: string;
    serviceId: string;
    serviceIds?: string[];
    date: string;
    stylistId?: string;
    minLeadTimeMinutes?: number;
    excludeAppointmentId?: string;
    stepMinutes?: number;
  }) => ['bookings', 'availability', params] as const,
};

export function useBookingsData(params: {
  startDate: string;
  endDate: string;
  stylistId?: string;
}) {
  const todayIso = getLocalIsoDate();
  const upcomingWindow = useMemo(
    () => resolveBookingDateRange('upcoming30d', todayIso, todayIso),
    [todayIso],
  );

  const appointmentsQuery = useQuery({
    queryKey: bookingsQueryKeys.range(params),
    queryFn: () => bookingsApi.getAppointmentsRange(params),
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
    appointmentsQuery,
    upcomingQuery,
    staffQuery,
    servicesQuery,
  };
}

export function useBookingDetail(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: bookingsQueryKeys.detail(id || 'none'),
    queryFn: () => bookingsApi.getAppointmentDetail(id!),
    enabled: Boolean(id && enabled),
  });
}

export function useAvailabilitySlots(params: {
  enabled: boolean;
  salonSlug: string;
  serviceId: string;
  serviceIds?: string[];
  date: string;
  stylistId?: string;
  minLeadTimeMinutes?: number;
  excludeAppointmentId?: string;
  stepMinutes?: number;
}) {
  return useQuery({
    queryKey: bookingsQueryKeys.availability(params),
    queryFn: () => bookingsApi.getAvailableSlots(params),
    enabled:
      params.enabled &&
      Boolean(params.salonSlug && params.serviceId && params.date),
    staleTime: 10_000,
  });
}
