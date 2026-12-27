import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarX2, Plus } from 'lucide-react';
import { useAuth } from '@/features/auth/hooks';
import { stylistsApi } from '@/features/stylists/api';
import {
  stylistsQueryKeys,
  useSalonScheduleData,
} from '@/features/stylists/hooks/useStylistsData';
import { useStylistsMutations } from '@/features/stylists/hooks/useStylistsMutations';
import type { SalonClosureRecord } from '@/features/stylists/types';
import { buildSalonClosureCalendarGrid } from '@/features/stylists/utils/salon-closure-helpers';
import { toIsoLocalDate } from '@/features/stylists/utils/schedule-summary';
import { Button } from '@/components/ui/Button';
import { SalonClosureCalendarCard } from '@/features/stylists/components/SalonClosureCalendarCard';
import { SalonClosuresPanel } from '@/features/stylists/components/SalonClosuresPanel';
import {
  ScheduleClosureModal,
  type ClosurePresetDraft,
} from '@/features/stylists/components/ScheduleClosureModal';

export function SalonClosuresPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { salonHoursQuery, closuresQuery, holidaysQuery } =
    useSalonScheduleData();
  const mutations = useStylistsMutations();

  const now = new Date();
  const todayIso = toIsoLocalDate(now);
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());
  const [selectedIso, setSelectedIso] = useState(todayIso);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalPreset, setModalPreset] = useState<ClosurePresetDraft | null>(
    null,
  );
  const [reopenTarget, setReopenTarget] = useState<SalonClosureRecord | null>(
    null,
  );

  const monthStr = `${calYear}-${String(calMonth + 1).padStart(2, '0')}`;
  const calendarQuery = useQuery({
    queryKey: stylistsQueryKeys.salonCalendar(monthStr),
    queryFn: () => stylistsApi.getSalonCalendarSchedule(monthStr),
    staleTime: 60_000,
  });

  const salonHours = useMemo(() => {
    const calHours = calendarQuery.data?.weeklyHours;
    if (calHours && calHours.length > 0) return calHours;
    return salonHoursQuery.data?.hours ?? [];
  }, [calendarQuery.data?.weeklyHours, salonHoursQuery.data?.hours]);

  const mergedClosures = useMemo(() => {
    const map = new Map<string, SalonClosureRecord>();
    for (const c of closuresQuery.data ?? []) map.set(c.id, c);
    for (const c of calendarQuery.data?.closures ?? []) {
      if (!map.has(c.id)) map.set(c.id, c);
    }
    return Array.from(map.values());
  }, [closuresQuery.data, calendarQuery.data?.closures]);

  const festivals = useMemo(() => {
    const calFestivals = calendarQuery.data?.festivals;
    if (calFestivals && calFestivals.length > 0) return calFestivals;
    return (holidaysQuery.data ?? []).map((h) => ({
      ...h,
      isPast: h.date < todayIso,
      isClosed: mergedClosures.some(
        (c) => h.date >= c.startDate && h.date <= c.endDate && !c.isPartialDay,
      ),
      isSalonWeeklyOff: false,
      canClose: h.date >= todayIso,
    }));
  }, [calendarQuery.data?.festivals, holidaysQuery.data, mergedClosures, todayIso]);

  const staffLeaves = useMemo(
    () => calendarQuery.data?.leaves ?? [],
    [calendarQuery.data?.leaves],
  );

  const cells = useMemo(
    () =>
      buildSalonClosureCalendarGrid(calYear, calMonth, {
        salonHours,
        closures: mergedClosures,
        festivals,
        staffLeaves,
        todayIso,
      }),
    [calYear, calMonth, salonHours, mergedClosures, festivals, staffLeaves, todayIso],
  );

  if (!user?.salon) return null;

  const upcomingCount = mergedClosures.filter(
    (c) => String(c.endDate || c.startDate).slice(0, 10) >= todayIso,
  ).length;

  const openModal = (preset?: ClosurePresetDraft) => {
    setModalPreset(preset ?? null);
    setModalOpen(true);
  };

  return (
    <div className="min-w-0 space-y-3 sm:space-y-4">
      {/* Compact Header (Single-Row CTA on Mobile & Desktop) */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-lg font-extrabold tracking-tight text-ink sm:text-2xl">
              Holidays &amp; Closures
            </h1>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10.5px] font-bold text-rose-700 dark:text-rose-200">
              <CalendarX2 size={10} /> {upcomingCount} upcoming
            </span>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-ink-secondary sm:text-sm">
            Block festivals, vacations &amp; emergency closing hours on WhatsApp
          </p>
        </div>

        <Button
          size="sm"
          onClick={() => openModal()}
          className="h-9 shrink-0 whitespace-nowrap"
        >
          <Plus size={14} />
          <span className="sm:hidden">Close</span>
          <span className="hidden sm:inline">Close Salon</span>
        </Button>
      </div>

      {/* Main Responsive Split Grid: Monthly Calendar + Controls Panel */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <SalonClosureCalendarCard
          calYear={calYear}
          calMonth={calMonth}
          selectedIso={selectedIso}
          todayIso={todayIso}
          cells={cells}
          busy={
            mutations.createClosureMutation.isPending ||
            mutations.deleteClosureMutation.isPending
          }
          onPrevMonth={() => {
            if (calMonth === 0) {
              setCalYear((y) => y - 1);
              setCalMonth(11);
            } else {
              setCalMonth((m) => m - 1);
            }
          }}
          onNextMonth={() => {
            if (calMonth === 11) {
              setCalYear((y) => y + 1);
              setCalMonth(0);
            } else {
              setCalMonth((m) => m + 1);
            }
          }}
          onToday={() => {
            setCalYear(now.getFullYear());
            setCalMonth(now.getMonth());
            setSelectedIso(todayIso);
          }}
          onSelectDate={setSelectedIso}
          onOpenCloseModal={(preset) => openModal(preset)}
          onRequestReopen={(c) => setReopenTarget(c)}
        />

        <SalonClosuresPanel
          closures={mergedClosures}
          festivals={festivals}
          salonHours={salonHours}
          todayIso={todayIso}
          busy={
            mutations.createClosureMutation.isPending ||
            mutations.deleteClosureMutation.isPending
          }
          onOpenCloseModal={(preset) => openModal(preset)}
          onReopenClosure={async (id) => {
            const res = await mutations.deleteClosureMutation.mutateAsync(id);
            void queryClient.invalidateQueries({
              queryKey: stylistsQueryKeys.salonCalendar(monthStr),
            });
            return res;
          }}
          reopenTarget={reopenTarget}
          onSetReopenTarget={setReopenTarget}
        />
      </div>

      <ScheduleClosureModal
        open={modalOpen}
        preset={modalPreset}
        closures={mergedClosures}
        salonHours={salonHours}
        submitting={mutations.createClosureMutation.isPending}
        onClose={() => setModalOpen(false)}
        onSubmit={async (payload) => {
          const res = await mutations.createClosureMutation.mutateAsync(payload);
          void queryClient.invalidateQueries({
            queryKey: stylistsQueryKeys.salonCalendar(monthStr),
          });
          return res;
        }}
      />
    </div>
  );
}
