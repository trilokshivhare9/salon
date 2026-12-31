import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { settingsApi } from '@/features/settings/api';
import { deskQueryKeys } from '@/features/desk/hooks/useDeskData';
import { useAuth } from '@/features/auth/hooks';
import { sessionStore } from '@/lib/auth/session-storage';
import type {
  ChangePasswordPayload,
  UpdatePersonalProfilePayload,
  UpdateSalonProfilePayload,
} from '@/features/settings/types';

export const STORE_SETTINGS_QUERY_KEY = ['store-settings'] as const;

export function useStoreSettings() {
  const queryClient = useQueryClient();
  const { refreshProfile } = useAuth();

  const query = useQuery({
    queryKey: STORE_SETTINGS_QUERY_KEY,
    queryFn: () => settingsApi.fetchStoreSettings(),
    staleTime: 30_000,
  });

  const invalidateRelated = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: STORE_SETTINGS_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: deskQueryKeys.all }),
      queryClient.invalidateQueries({ queryKey: ['stylists'] }),
    ]);
    await refreshProfile().catch(() => undefined);
  };

  const saveProfileMutation = useMutation({
    mutationFn: async (input: {
      personal: UpdatePersonalProfilePayload;
      salonExtras?: UpdateSalonProfilePayload;
    }) => {
      const personalResult = await settingsApi.updatePersonalProfile(input.personal);
      if (input.salonExtras && Object.keys(input.salonExtras).length > 0) {
        await settingsApi.updateSalonProfile(input.salonExtras);
      }
      return personalResult;
    },
    onSuccess: async (updated) => {
      const existing = sessionStore.getUser();
      if (existing && updated?.owner && updated?.salon) {
        sessionStore.setUser({
          ...existing,
          name: updated.owner.name || existing.name,
          email: updated.owner.email || existing.email,
          salon: existing.salon
            ? {
                ...existing.salon,
                name: updated.salon.name || existing.salon.name,
                city: updated.salon.city ?? existing.salon.city,
                googleReviewUrl: updated.salon.googleReviewUrl ?? null,
              }
            : null,
        });
      }
      await invalidateRelated();
    },
  });

  const saveBookingRulesMutation = useMutation({
    mutationFn: (payload: UpdateSalonProfilePayload) =>
      settingsApi.updateSalonProfile(payload),
    onSuccess: async () => {
      await invalidateRelated();
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: (payload: ChangePasswordPayload) =>
      settingsApi.changePassword(payload),
  });

  return {
    data: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    saveProfileMutation,
    saveBookingRulesMutation,
    changePasswordMutation,
  };
}
