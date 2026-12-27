import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import { deskApi } from '@/features/desk/api';
import type { EligibleAddonService, QueueItem } from '@/features/desk/types';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

interface AddonServicesModalProps {
  appointment: QueueItem | null;
  onClose: () => void;
  onAddService: (appointmentId: string, serviceId: string) => Promise<unknown>;
  adding: boolean;
}

export function AddonServicesModal({
  appointment,
  onClose,
  onAddService,
  adding,
}: AddonServicesModalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [addingServiceId, setAddingServiceId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState('');

  useEffect(() => {
    if (!appointment) {
      setSearchQuery('');
      setAddingServiceId(null);
      setErrorBanner('');
    }
  }, [appointment]);

  const { data: payload, isLoading } = useQuery({
    queryKey: ['desk', 'eligible-addons', appointment?.id],
    queryFn: () => deskApi.getEligibleAddons(appointment!.id),
    enabled: Boolean(appointment?.id),
    staleTime: 0,
  });

  const sortedServices = useMemo(() => {
    const raw = payload?.services ?? [];
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? raw.filter(
          (s) =>
            s.name.toLowerCase().includes(q) ||
            String(s.categoryName || '')
              .toLowerCase()
              .includes(q),
        )
      : raw;

    return [...filtered].sort((a, b) => {
      const rank = (s: EligibleAddonService) =>
        s.isEligible ? 0 : s.alreadyAdded ? 1 : 2;
      const diff = rank(a) - rank(b);
      if (diff !== 0) return diff;
      return a.durationMinutes - b.durationMinutes;
    });
  }, [payload?.services, searchQuery]);

  const totalCount = payload?.services?.length ?? 0;
  const eligibleCount =
    payload?.eligibleCount ??
    (payload?.services ?? []).filter((s) => s.isEligible).length;
  const maxFree = payload?.maxContinuousMinutes ?? 0;
  const blocker = payload?.blocker;

  const handleAdd = async (svc: EligibleAddonService) => {
    if (!appointment || !svc.isEligible || adding || addingServiceId) return;
    setErrorBanner('');
    setAddingServiceId(svc.id);
    try {
      await onAddService(appointment.id, svc.id);
      onClose();
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : 'Unable to add this service because the schedule changed.',
      );
    } finally {
      setAddingServiceId(null);
    }
  };

  return (
    <Modal
      open={Boolean(appointment)}
      onClose={onClose}
      title="Add Extra Service to Visit"
      subtitle={
        appointment
          ? `${appointment.customer?.name || 'Customer'} • With ${appointment.stylist?.name || 'Stylist'}`
          : undefined
      }
    >
      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-xs font-semibold text-ink-muted">
          <Loader2 size={16} className="animate-spin text-brand" />
          Checking stylist free window &amp; upcoming bookings...
        </div>
      ) : totalCount === 0 ? (
        <p className="py-6 text-center text-xs text-ink-muted sm:text-sm">
          No active catalog services found to add.
        </p>
      ) : (
        <div className="space-y-3">
          {/* Window Availability & Blocker Summary */}
          <div
            className={`rounded-2xl border p-3 text-xs ${
              maxFree > 0 && eligibleCount > 0
                ? 'border-mintborder bg-tint text-brand-text'
                : 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-200'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-extrabold">
                <Clock size={14} className="shrink-0" />
                <span>
                  {maxFree > 0
                    ? `${maxFree} mins free after ${payload?.currentEndTimeStr || 'current slot'}`
                    : `Back-to-back after ${payload?.currentEndTimeStr || 'current slot'}`}
                </span>
              </div>
              <span className="rounded-full bg-surface px-2 py-0.5 text-[10.5px] font-extrabold text-ink shadow-2xs">
                {eligibleCount} of {totalCount} fit
              </span>
            </div>

            {blocker && blocker.type !== 'NONE' && blocker.timeStr ? (
              <p className="mt-1 text-[11px] font-semibold opacity-90">
                Next limit: <strong>{blocker.title}</strong> at {blocker.timeStr}
              </p>
            ) : (
              <p className="mt-1 text-[11px] font-semibold opacity-90">
                No upcoming appointment overlap blocking this specialist.
              </p>
            )}
          </div>

          {errorBanner ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300"
            >
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              <span>{errorBanner}</span>
            </div>
          ) : null}

          {totalCount >= 6 ? (
            <div className="relative">
              <Search
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search service to add..."
                className="h-9 w-full rounded-xl border border-hairline bg-canvas pl-8 pr-3 text-xs text-ink outline-none focus:border-brand"
              />
            </div>
          ) : null}

          <div className="max-h-[55vh] space-y-2 overflow-y-auto pr-0.5">
            {sortedServices.map((svc) => {
              const isBusy = addingServiceId === svc.id;
              const canAdd = Boolean(svc.isEligible);
              const isIncluded = Boolean(svc.alreadyAdded);

              return (
                <div
                  key={svc.id}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-3 transition ${
                    canAdd
                      ? 'border-mintborder/70 bg-surface shadow-2xs hover:border-brand'
                      : isIncluded
                        ? 'border-hairline bg-canvas/70 opacity-85'
                        : 'border-amber-500/25 bg-amber-500/[0.04] opacity-80'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-extrabold text-ink">
                        {svc.name}
                      </span>
                      {canAdd ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          <Sparkles size={10} /> Fits
                        </span>
                      ) : isIncluded ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-500/15 px-2 py-0.5 text-[10px] font-bold text-ink-secondary">
                          <CheckCircle2 size={10} /> Included
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                          Blocked
                        </span>
                      )}
                    </div>

                    <div className="mt-0.5 text-xs font-medium text-ink-secondary">
                      {svc.durationMinutes} mins • ₹{Number(svc.price).toLocaleString('en-IN')}
                      {svc.categoryName ? (
                        <span className="text-ink-muted"> • {svc.categoryName}</span>
                      ) : null}
                    </div>

                    {svc.reason ? (
                      <div
                        className={`mt-1 text-[11px] font-semibold ${
                          canAdd
                            ? 'text-brand-text'
                            : isIncluded
                              ? 'text-ink-muted'
                              : 'text-rose-600 dark:text-rose-300'
                        }`}
                      >
                        {svc.reason}
                      </div>
                    ) : null}
                  </div>

                  {canAdd ? (
                    <Button
                      size="sm"
                      loading={isBusy}
                      disabled={Boolean(addingServiceId)}
                      onClick={() => void handleAdd(svc)}
                      className="shrink-0"
                    >
                      <Plus size={14} /> Add
                    </Button>
                  ) : isIncluded ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-hairline bg-surface px-2.5 py-1.5 text-[11px] font-bold text-ink-muted">
                      <Check size={12} /> Added
                    </span>
                  ) : (
                    <span className="inline-flex shrink-0 items-center rounded-xl border border-rose-500/25 bg-surface px-2.5 py-1.5 text-[11px] font-bold text-rose-600 dark:text-rose-400">
                      Won&apos;t Fit
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Modal>
  );
}
