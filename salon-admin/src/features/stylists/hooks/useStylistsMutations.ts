import { useMutation, useQueryClient } from '@tanstack/react-query';
import { stylistsApi } from '@/features/stylists/api';
import type {
  ApplyLeaveFormInput,
  BreakFormInput,
  ClosureFormInput,
  StylistFormInput,
} from '@/features/stylists/schemas';
import type { DayOfWeek } from '@/features/stylists/types';
import { stylistsQueryKeys } from '@/features/stylists/hooks/useStylistsData';
import { deskQueryKeys } from '@/features/desk/hooks/useDeskData';
import { servicesQueryKeys } from '@/features/services/hooks/useServicesData';
import { useToast } from '@/components/ui/Toast';

export function useStylistsMutations() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: stylistsQueryKeys.all });
    void queryClient.invalidateQueries({ queryKey: deskQueryKeys.staff() });
    void queryClient.invalidateQueries({ queryKey: deskQueryKeys.all });
    void queryClient.invalidateQueries({ queryKey: servicesQueryKeys.all });
    void queryClient.invalidateQueries({ queryKey: ['bookings'] });
    void queryClient.invalidateQueries({ queryKey: ['analytics'] });
  };

  const createStylistMutation = useMutation({
    mutationFn: (payload: StylistFormInput) => stylistsApi.createStylist(payload),
    onSuccess: (st) => {
      invalidateAll();
      showToast(`Added "${st.name}" to your salon stylists.`, 'success');
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to add stylist.',
        'error',
      );
    },
  });

  const updateStylistMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: Partial<StylistFormInput>;
    }) => stylistsApi.updateStylist(id, payload),
    onSuccess: (st) => {
      invalidateAll();
      showToast(`Updated profile for "${st.name}".`, 'success');
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to update stylist.',
        'error',
      );
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (id: string) => stylistsApi.toggleStylistStatus(id),
    onSuccess: (res) => {
      invalidateAll();
      const paused = String(res?.status || '').toUpperCase() === 'INACTIVE';
      showToast(
        paused
          ? 'Stylist set to Inactive and hidden from WhatsApp bookings.'
          : 'Stylist is now Active and open for bookings!',
        'info',
      );
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Cannot change stylist status right now.',
        'error',
      );
    },
  });

  const deleteStylistMutation = useMutation({
    mutationFn: (id: string) => stylistsApi.deleteStylist(id),
    onSuccess: () => {
      invalidateAll();
      showToast('Stylist removed from salon.', 'success');
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Cannot remove this stylist.',
        'error',
      );
    },
  });

  const assignServicesMutation = useMutation({
    mutationFn: ({ id, serviceIds }: { id: string; serviceIds: string[] }) =>
      stylistsApi.assignServices(id, serviceIds),
    onSuccess: () => {
      invalidateAll();
      showToast('Qualified services saved for this stylist.', 'success');
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to save service skills.',
        'error',
      );
    },
  });

  const updateWorkingHoursMutation = useMutation({
    mutationFn: ({
      id,
      followsSalonSchedule,
      hours,
    }: {
      id: string;
      followsSalonSchedule?: boolean;
      hours: Array<{
        dayOfWeek: DayOfWeek;
        isWorking: boolean;
        startTime: string;
        endTime: string;
        isCustomized?: boolean;
      }>;
    }) => stylistsApi.updateWorkingHours(id, { followsSalonSchedule, hours }),
    onSuccess: () => {
      invalidateAll();
      showToast('Stylist weekly timings saved.', 'success');
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to save stylist timings.',
        'error',
      );
    },
  });

  const resetWorkingHoursMutation = useMutation({
    mutationFn: (id: string) => stylistsApi.resetWorkingHours(id),
    onSuccess: () => {
      invalidateAll();
      showToast('Reset stylist timings to follow main salon hours.', 'success');
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to reset stylist timings.',
        'error',
      );
    },
  });

  const createBreakMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: BreakFormInput }) =>
      stylistsApi.createStaffBreak(id, payload),
    onSuccess: () => {
      invalidateAll();
      showToast('Stylist break added cleanly.', 'success');
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to add break.',
        'error',
      );
    },
  });

  const updateBreakMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: {
        title: string;
        startTime: string;
        endTime: string;
        days: DayOfWeek[];
        originalStartTime?: string;
        originalEndTime?: string;
        salonBreakId?: string | null;
      };
    }) => stylistsApi.updateStaffRoutineBreak(id, payload),
    onSuccess: () => {
      invalidateAll();
      showToast('Break timing updated.', 'success');
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to update break.',
        'error',
      );
    },
  });

  const inheritBreakMutation = useMutation({
    mutationFn: ({ id, salonBreakId }: { id: string; salonBreakId: string }) =>
      stylistsApi.inheritSalonBreak(id, salonBreakId),
    onSuccess: () => {
      invalidateAll();
      showToast('Added salon break to this stylist.', 'success');
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to copy salon break.',
        'error',
      );
    },
  });

  const resetBreakMutation = useMutation({
    mutationFn: ({ id, breakId }: { id: string; breakId: string }) =>
      stylistsApi.resetStaffBreak(id, breakId),
    onSuccess: () => {
      invalidateAll();
      showToast('Reset break to salon timing.', 'info');
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to reset break.',
        'error',
      );
    },
  });

  const deleteBreakMutation = useMutation({
    mutationFn: ({ id, breakId }: { id: string; breakId: string }) =>
      stylistsApi.deleteStaffBreak(id, breakId),
    onSuccess: () => {
      invalidateAll();
      showToast('Break removed.', 'info');
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to remove break.',
        'error',
      );
    },
  });

  const applyLeaveMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: ApplyLeaveFormInput }) =>
      stylistsApi.applyLeave(id, payload),
    onSuccess: () => {
      invalidateAll();
      showToast('Leave recorded and booking calendar updated.', 'success');
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to record leave.',
        'error',
      );
    },
  });

  const extendLeaveMutation = useMutation({
    mutationFn: ({
      id,
      leaveId,
      newEndDate,
    }: {
      id: string;
      leaveId: string;
      newEndDate: string;
    }) => stylistsApi.extendLeave(id, leaveId, { newEndDate }),
    onSuccess: () => {
      invalidateAll();
      showToast('Leave extended and affected dates blocked.', 'success');
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to extend leave.',
        'error',
      );
    },
  });

  const cancelLeaveMutation = useMutation({
    mutationFn: ({ id, leaveId }: { id: string; leaveId: string }) =>
      stylistsApi.cancelLeave(id, leaveId),
    onSuccess: () => {
      invalidateAll();
      showToast('Leave cancelled and stylist availability restored.', 'info');
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to cancel leave.',
        'error',
      );
    },
  });

  const updateSalonHoursMutation = useMutation({
    mutationFn: (
      hours: Array<{
        dayOfWeek: DayOfWeek;
        isClosed: boolean;
        startTime: string;
        endTime: string;
      }>,
    ) => stylistsApi.updateSalonWorkingHours(hours),
    onSuccess: (res) => {
      invalidateAll();
      const affected = Number(res?.affectedBookingsCount || 0);
      showToast(
        affected > 0 && res?.message
          ? res.message
          : 'Salon opening hours saved.',
        affected > 0 ? 'info' : 'success',
      );
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to update salon hours.',
        'error',
      );
    },
  });

  const createSalonBreakMutation = useMutation({
    mutationFn: (payload: BreakFormInput) =>
      stylistsApi.createSalonBreak(payload),
    onSuccess: (res) => {
      invalidateAll();
      const affected = Number(res?.affectedBookingsCount || 0);
      showToast(
        affected > 0 && res?.message ? res.message : 'Store-wide break added.',
        affected > 0 ? 'info' : 'success',
      );
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to add salon break.',
        'error',
      );
    },
  });

  const updateSalonBreakMutation = useMutation({
    mutationFn: (payload: {
      salonBreakId?: string;
      title: string;
      startTime: string;
      endTime: string;
      days: DayOfWeek[];
      originalStartTime?: string;
      originalEndTime?: string;
    }) => stylistsApi.updateSalonRoutineBreak(payload),
    onSuccess: (res) => {
      invalidateAll();
      const affected = Number(res?.affectedBookingsCount || 0);
      showToast(
        affected > 0 && res?.message ? res.message : 'Salon break updated.',
        affected > 0 ? 'info' : 'success',
      );
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to update salon break.',
        'error',
      );
    },
  });

  const deleteSalonBreakMutation = useMutation({
    mutationFn: (payload: {
      salonBreakId?: string;
      title?: string;
      startTime: string;
      endTime: string;
      days?: DayOfWeek[];
    }) => stylistsApi.deleteSalonRoutineBreak(payload),
    onSuccess: () => {
      invalidateAll();
      showToast('Salon break removed.', 'info');
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to remove salon break.',
        'error',
      );
    },
  });

  const createClosureMutation = useMutation({
    mutationFn: (payload: ClosureFormInput) =>
      stylistsApi.createSalonClosure(payload),
    onSuccess: (res) => {
      invalidateAll();
      showToast(
        res?.message || 'Holiday closure saved and booking slots blocked.',
        'success',
      );
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to save holiday closure.',
        'error',
      );
    },
  });

  const deleteClosureMutation = useMutation({
    mutationFn: (id: string) => stylistsApi.deleteSalonClosure(id),
    onSuccess: () => {
      invalidateAll();
      showToast('Holiday closure removed.', 'info');
    },
    onError: (err: unknown) => {
      showToast(
        err instanceof Error ? err.message : 'Unable to remove holiday closure.',
        'error',
      );
    },
  });

  return {
    createStylistMutation,
    updateStylistMutation,
    toggleStatusMutation,
    deleteStylistMutation,
    assignServicesMutation,
    updateWorkingHoursMutation,
    resetWorkingHoursMutation,
    createBreakMutation,
    updateBreakMutation,
    inheritBreakMutation,
    resetBreakMutation,
    deleteBreakMutation,
    applyLeaveMutation,
    extendLeaveMutation,
    cancelLeaveMutation,
    updateSalonHoursMutation,
    createSalonBreakMutation,
    updateSalonBreakMutation,
    deleteSalonBreakMutation,
    createClosureMutation,
    deleteClosureMutation,
  };
}
