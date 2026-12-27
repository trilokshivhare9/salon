import { useMutation, useQueryClient } from '@tanstack/react-query';
import { bookingsApi } from '@/features/bookings/api';
import { bookingsQueryKeys } from '@/features/bookings/hooks/useBookingsData';
import { deskQueryKeys } from '@/features/desk/hooks/useDeskData';
import { useDeskMutations } from '@/features/desk/hooks/useDeskMutations';
import { useToast } from '@/components/ui/Toast';

export function useBookingsMutations() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const deskMutations = useDeskMutations();

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: bookingsQueryKeys.all });
    queryClient.invalidateQueries({ queryKey: deskQueryKeys.all });
    queryClient.invalidateQueries({ queryKey: ['customers'] });
    queryClient.invalidateQueries({ queryKey: ['services', 'stats'] });
    queryClient.invalidateQueries({ queryKey: ['services', 'insights'] });
    queryClient.invalidateQueries({ queryKey: ['stylists'] });
    queryClient.invalidateQueries({ queryKey: ['analytics'] });
  };

  const instantRescheduleMutation = useMutation({
    mutationFn: ({
      id,
      newDate,
      newStartTime,
      stylistId,
    }: {
      id: string;
      newDate: string;
      newStartTime: string;
      stylistId?: string;
    }) => bookingsApi.rescheduleInstant(id, { newDate, newStartTime, stylistId }),
    onSuccess: () => {
      invalidateAll();
      showToast('Appointment rescheduled immediately!', 'success');
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to reschedule appointment.',
        'error',
      );
    },
  });

  const proposeRescheduleMutation = useMutation({
    mutationFn: ({
      id,
      newStartAt,
      newEndAt,
      proposedStylistId,
    }: {
      id: string;
      newStartAt: string;
      newEndAt: string;
      proposedStylistId?: string;
    }) =>
      bookingsApi.proposeWhatsAppReschedule(id, {
        newStartAt,
        newEndAt,
        proposedStylistId,
      }),
    onSuccess: () => {
      invalidateAll();
      showToast(
        'Reschedule proposal sent on WhatsApp! Slot held for 1 hr.',
        'success',
      );
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to send WhatsApp proposal.',
        'error',
      );
    },
  });

  const reassignStylistMutation = useMutation({
    mutationFn: ({
      id,
      stylistId,
      reason,
    }: {
      id: string;
      stylistId: string;
      reason?: string;
    }) => bookingsApi.reassignStylist(id, { stylistId, reason }),
    onSuccess: () => {
      invalidateAll();
      showToast('Specialist updated for this booking.', 'success');
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to change specialist.',
        'error',
      );
    },
  });

  return {
    ...deskMutations,
    instantRescheduleMutation,
    proposeRescheduleMutation,
    reassignStylistMutation,
  };
}
