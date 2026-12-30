import { useMutation, useQueryClient } from '@tanstack/react-query';
import { deskApi } from '@/features/desk/api';
import { deskQueryKeys } from '@/features/desk/hooks/useDeskData';
import type { DeskNextStatus } from '@/features/desk/utils/appointment-actions';
import { useToast } from '@/components/ui/Toast';

export function useDeskMutations() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const invalidateDesk = () => {
    queryClient.invalidateQueries({ queryKey: deskQueryKeys.all });
    queryClient.invalidateQueries({ queryKey: ['bookings'] });
    queryClient.invalidateQueries({ queryKey: ['customers'] });
    queryClient.invalidateQueries({ queryKey: ['services', 'stats'] });
    queryClient.invalidateQueries({ queryKey: ['services', 'insights'] });
    queryClient.invalidateQueries({ queryKey: ['stylists'] });
    queryClient.invalidateQueries({ queryKey: ['analytics'] });
  };

  const statusMutation = useMutation({
    mutationFn: ({
      id,
      nextStatus,
      reason,
    }: {
      id: string;
      nextStatus: DeskNextStatus;
      reason?: string;
    }) => deskApi.updateAppointmentStatus(id, nextStatus, reason),
    onSuccess: (_data, vars) => {
      invalidateDesk();
      const labels: Record<DeskNextStatus, string> = {
        CONFIRMED: 'Cutoff skipped — booking confirmed.',
        ON_THE_WAY: 'Cutoff skipped — client marked On The Way.',
        CHECKED_IN: 'Customer checked in.',
        SEATED_IN_CHAIR: 'Customer seated in chair.',
        COMPLETED: 'Visit completed and added to revenue.',
      };
      showToast(labels[vars.nextStatus], 'success');
    },
    onError: (err: unknown) => {
      showToast(err instanceof Error ? err.message : 'Unable to update status.', 'error');
    },
  });

  const acceptQuickMutation = useMutation({
    mutationFn: (id: string) => deskApi.acceptQuickBooking(id),
    onSuccess: () => {
      invalidateDesk();
      showToast('Quick booking accepted!', 'success');
    },
    onError: (err: unknown) => {
      showToast(err instanceof Error ? err.message : 'Unable to accept request.', 'error');
    },
  });

  const declineQuickMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      deskApi.declineQuickBooking(id, reason),
    onSuccess: () => {
      invalidateDesk();
      showToast('Quick booking declined.', 'info');
    },
    onError: (err: unknown) => {
      showToast(err instanceof Error ? err.message : 'Unable to decline request.', 'error');
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (params: {
      id: string;
      fault: 'CLIENT' | 'SALON';
      reasonCategory: string;
      reason?: string;
      noPenalty: boolean;
    }) =>
      deskApi.cancelAppointment(params.id, {
        fault: params.fault,
        reasonCategory: params.reasonCategory,
        reason: params.reason,
        noPenalty: params.noPenalty,
      }),
    onSuccess: (res) => {
      invalidateDesk();
      showToast(
        res.penaltyApplied
          ? 'Booking cancelled (customer strike recorded).'
          : 'Booking cancelled and slot released.',
        'info',
      );
    },
    onError: (err: unknown) => {
      showToast(err instanceof Error ? err.message : 'Unable to cancel booking.', 'error');
    },
  });

  const addAddonMutation = useMutation({
    mutationFn: ({ appointmentId, serviceId }: { appointmentId: string; serviceId: string }) =>
      deskApi.addAddonService(appointmentId, serviceId),
    onSuccess: (_data, vars) => {
      invalidateDesk();
      queryClient.invalidateQueries({
        queryKey: ['desk', 'eligible-addons', vars.appointmentId],
      });
      showToast('Add-on service added to visit.', 'success');
    },
    onError: (err: unknown) => {
      showToast(err instanceof Error ? err.message : 'Could not add extra service.', 'error');
    },
  });

  const walkInMutation = useMutation({
    mutationFn: deskApi.createWalkIn,
    onSuccess: (created) => {
      invalidateDesk();
      const status = String(created?.status || '').toUpperCase();
      if (status === 'CHECKED_IN') {
        showToast('Walk-in arrived — ready to seat in chair!', 'success');
      } else if (status === 'CONFIRMED') {
        showToast('Slot confirmed — 15m arrival reminder active!', 'success');
      } else {
        showToast('Slot booked — 2h & 15m reminders scheduled!', 'success');
      }
    },
    onError: (err: unknown) => {
      showToast(err instanceof Error ? err.message : 'Could not create walk-in.', 'error');
    },
  });

  return {
    statusMutation,
    acceptQuickMutation,
    declineQuickMutation,
    cancelMutation,
    addAddonMutation,
    walkInMutation,
  };
}
