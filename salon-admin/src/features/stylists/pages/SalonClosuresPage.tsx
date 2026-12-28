import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, CalendarX2, Plus, Sparkles } from 'lucide-react';
import { useAuth } from '@/features/auth/hooks';
import { stylistsApi } from '@/features/stylists/api';
import {
  stylistsQueryKeys,
  useSalonScheduleData,
} from '@/features/stylists/hooks/useStylistsData';
import { useStylistsMutations } from '@/features/stylists/hooks/useStylistsMutations';
import type { SalonClosureRecord } from '@/features/stylists/types';
import { findNextWorkingDateIso } from '@/features/stylists/utils/break-and-leave-helpers';
import { buildSalonClosureCalendarGrid } from '@/features/stylists/utils/salon-closure-helpers';
import { toIsoLocalDate } from '@/features/stylists/utils/schedule-summary';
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

  const defaultOpenDate = useMemo(() => {
    const asStylistHours = salonHours.map((h) => ({
      dayOfWeek: h.dayOfWeek,
      isWorking: !h.isClosed,
      isCustomized: false,
      startTime: h.startTime,
      endTime: h.endTime,
      salonIsClosed: h.isClosed,
    }));
    return findNextWorkingDateIso(todayIso, asStylistHours, mergedClosures);
  }, [todayIso, salonHours, mergedClosures]);

  if (!user?.salon) return null;

  const upcomingCount = mergedClosures.filter(
    (c) => String(c.endDate || c.startDate).slice(0, 10) >= todayIso,
  ).length;
  const monthClosedCount = cells.filter(
    (c) =>
      c.isoDate &&
      (c.status === 'FULL_CLOSURE' || c.status === 'PARTIAL_CLOSURE'),
  ).length;
  const upcomingFestivalsCount = festivals.filter(
    (f) => f.date >= todayIso,
  ).length;
  const monthShort = new Date(calYear, calMonth, 1).toLocaleDateString(
    'en-IN',
    { month: 'short' },
  );

  const openModal = (preset?: ClosurePresetDraft) => {
    setModalPreset(
      preset ?? {
        type: 'HOLIDAY',
        startDate: defaultOpenDate,
        endDate: defaultOpenDate,
        reason: '',
      },
    );
    setModalOpen(true);
  };

  return (
    <div className="min-w-0 space-y-3 sm:space-y-4">
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2.5">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-extrabold tracking-tight text-ink sm:text-2xl">
            Holidays &amp; Closures
          </h1>
          <p className="hidden text-xs font-medium text-ink-secondary sm:mt-0.5 sm:block sm:text-sm">
            Block festivals, vacations &amp; emergency closing hours on WhatsApp
          </p>
        </div>

        <button
          type="button"
          onClick={() => openModal()}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-brand px-3 text-xs font-bold text-white shadow-sm transition hover:opacity-95"
        >
          <Plus size={14} strokeWidth={2.5} />
          <span>Close Salon</span>
        </button>
      </div>

      {/* Unified Flush 3-Column Metrics Strip */}
      <div className="grid grid-cols-3 divide-x divide-hairline overflow-hidden rounded-2xl border border-hairline bg-surface shadow-sm">
        <div className="bg-gradient-to-br from-rose-500/[0.08] to-transparent px-3 py-2.5 sm:px-4 sm:py-3">
          <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
            <span>Planned</span>
            <CalendarX2
              size={11}
              className="shrink-0 text-rose-600 dark:text-rose-400"
            />
          </div>
          <div className="mt-0.5 text-sm font-extrabold tabular-nums text-rose-700 dark:text-rose-300 sm:text-base">
            {upcomingCount}{' '}
            <span className="text-[11px] font-semibold text-ink-muted">
              {upcomingCount === 1 ? 'entry' : 'entries'}
            </span>
          </div>
        </div>

        <div className="bg-gradient-to-br from-amber-500/[0.08] to-transparent px-3 py-2.5 sm:px-4 sm:py-3">
          <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
            <span>{monthShort} Closed</span>
            <CalendarDays
              size={11}
              className="shrink-0 text-amber-600 dark:text-amber-300"
            />
          </div>
          <div className="mt-0.5 text-sm font-extrabold tabular-nums text-amber-700 dark:text-amber-300 sm:text-base">
            {monthClosedCount}{' '}
            <span className="text-[11px] font-semibold text-ink-muted">
              {monthClosedCount === 1 ? 'day' : 'days'}
            </span>
          </div>
        </div>

        <div className="bg-gradient-to-br from-violet-500/[0.08] to-transparent px-3 py-2.5 sm:px-4 sm:py-3">
          <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
            <span>Festivals</span>
            <Sparkles
              size={11}
              className="shrink-0 text-violet-600 dark:text-violet-400"
            />
          </div>
          <div className="mt-0.5 text-sm font-extrabold tabular-nums text-violet-700 dark:text-violet-300 sm:text-base">
            {upcomingFestivalsCount}{' '}
            <span className="text-[11px] font-semibold text-ink-muted">
              ahead
            </span>
          </div>
        </div>
      </div>

      {/* Main Responsive Split Grid: Monthly Calendar + Controls Panel */}
      <div className="grid grid-cols-1 items-start gap-3.5 lg:grid-cols-12">
        <SalonClosureCalendarCard
          calYear={calYear}
          calMonth={calMonth}
          selectedIso={selectedIso}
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
