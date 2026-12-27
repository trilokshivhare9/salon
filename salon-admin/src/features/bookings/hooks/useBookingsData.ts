import { useQuery } from '@tanstack/react-query';
import { bookingsApi } from '@/features/bookings/api';
import { deskApi } from '@/features/desk/api';
import { deskQueryKeys } from '@/features/desk/hooks/useDeskData';

export const bookingsQueryKeys = {
  all: ['bookings'] as const,
  range: (params: { startDate: string; endDate: string; stylistId?: string }) =>
    ['bookings', 'range', params] as const,
  detail: (id: string) => ['bookings', 'detail', id] as const,
  availability: (params: {
    salonSlug: string;
    serviceId: string;
    date: string;
    stylistId?: string;
    minLeadTimeMinutes?: number;
  }) => ['bookings', 'availability', params] as const,
};

export function useBookingsData(params: {
  startDate: string;
  endDate: string;
  stylistId?: string;
}) {
  const appointmentsQuery = useQuery({
    queryKey: bookingsQueryKeys.range(params),
    queryFn: () => bookingsApi.getAppointmentsRange(params),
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
  date: string;
  stylistId?: string;
  minLeadTimeMinutes?: number;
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
