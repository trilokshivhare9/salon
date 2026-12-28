import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, CalendarOff, Zap } from 'lucide-react';
import { stylistsApi } from '@/features/stylists/api';
import { stylistsQueryKeys } from '@/features/stylists/hooks/useStylistsData';
import type {
  LeaveMutationResult,
  SalonClosureRecord,
  SalonDayWorkingHour,
  StylistDayWorkingHour,
  StylistLeaveRecord,
  StylistProfileRecord,
} from '@/features/stylists/types';
import type { ApplyLeaveFormInput } from '@/features/stylists/schemas';
import {
  buildLeaveCalendarGrid,
  computeLeaveStats,
  findNextWorkingDateIso,
} from '@/features/stylists/utils/break-and-leave-helpers';
import { toIsoLocalDate } from '@/features/stylists/utils/schedule-summary';
import { ApplyLeaveModal } from '@/features/stylists/components/ApplyLeaveModal';
import { ConfirmCancelLeaveModal } from '@/features/stylists/components/ConfirmCancelLeaveModal';
import { ExtendLeaveModal } from '@/features/stylists/components/ExtendLeaveModal';
import { LeaveCalendarCard } from '@/features/stylists/components/LeaveCalendarCard';
import { LeaveOutcomeModal } from '@/features/stylists/components/LeaveOutcomeModal';
import { LeaveRecordsPanel } from '@/features/stylists/components/LeaveRecordsPanel';

interface StylistLeavesTabProps {
  stylist: StylistProfileRecord;
  stylistHours: StylistDayWorkingHour[];
  salonHours: SalonDayWorkingHour[];
  closures: SalonClosureRecord[];
  leaves: StylistLeaveRecord[];
  allStylists?: StylistProfileRecord[];
  serviceNameMap?: Map<string, string>;
  busy?: boolean;
  onOpenSalonHours?: () => void;
  onApplyLeave: (
    staffId: string,
    payload: ApplyLeaveFormInput,
  ) => Promise<LeaveMutationResult>;
  onExtendLeave: (
    staffId: string,
    leaveId: string,
    newEndDate: string,
  ) => Promise<LeaveMutationResult>;
  onCancelLeave: (staffId: string, leaveId: string) => Promise<unknown>;
}

export function StylistLeavesTab({
  stylist,
  stylistHours,
  salonHours,
  closures,
  leaves,
  allStylists = [],
  serviceNameMap,
  busy = false,
  onApplyLeave,
  onExtendLeave,
  onCancelLeave,
}: StylistLeavesTabProps) {
  const now = new Date();
  const todayIso = toIsoLocalDate(now);

  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());
  const [selectedIso, setSelectedIso] = useState<string>(todayIso);

  const [applyOpen, setApplyOpen] = useState(false);
  const [applyInitialDate, setApplyInitialDate] = useState<string>(todayIso);
  const [applyInitialPartial, setApplyInitialPartial] = useState(false);

  const [extendTarget, setExtendTarget] = useState<StylistLeaveRecord | null>(
    null,
  );
  const [cancelTarget, setCancelTarget] = useState<StylistLeaveRecord | null>(
    null,
  );
  const [outcome, setOutcome] = useState<{
    mode: 'apply' | 'extend';
    result: LeaveMutationResult;
  } | null>(null);

  const monthStr = `${calYear}-${String(calMonth + 1).padStart(2, '0')}`;
  const calendarQuery = useQuery({
    queryKey: stylistsQueryKeys.staffCalendar(stylist.id, monthStr),
    queryFn: () => stylistsApi.getStaffCalendarSchedule(monthStr, stylist.id),
    enabled: Boolean(stylist.id) && stylist.status === 'ACTIVE',
    staleTime: 60_000,
  });

  const mergedLeaves = useMemo(() => {
    const map = new Map<string, StylistLeaveRecord>();
    for (const l of leaves) map.set(l.id, l);
    for (const l of calendarQuery.data?.leaves ?? []) {
      if (!map.has(l.id)) map.set(l.id, l);
    }
    return Array.from(map.values());
  }, [leaves, calendarQuery.data?.leaves]);

  const mergedClosures = useMemo(() => {
    const map = new Map<string, SalonClosureRecord>();
    for (const c of closures) map.set(c.id, c);
    for (const c of calendarQuery.data?.closures ?? []) map.set(c.id, c);
    return Array.from(map.values());
  }, [closures, calendarQuery.data?.closures]);

  const calendarCells = useMemo(
    () =>
      buildLeaveCalendarGrid(calYear, calMonth, {
        stylistHours,
        salonHours,
        leaves: mergedLeaves,
        closures: mergedClosures,
        todayIso,
      }),
    [calYear, calMonth, stylistHours, salonHours, mergedLeaves, mergedClosures, todayIso],
  );

  const leaveStats = useMemo(
    () => computeLeaveStats(mergedLeaves, calYear, calMonth, todayIso),
    [mergedLeaves, calYear, calMonth, todayIso],
  );

  const monthShortLabel = new Date(calYear, calMonth, 1).toLocaleDateString(
    'en-IN',
    { month: 'short' },
  );

  const prevMonth = () => {
    if (calMonth === 0) {
      setCalYear((y) => y - 1);
      setCalMonth(11);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (calMonth === 11) {
      setCalYear((y) => y + 1);
      setCalMonth(0);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  const openMarkLeaveModal = (isoDate?: string, partial = false) => {
    const baseIso = isoDate && isoDate >= todayIso ? isoDate : todayIso;
    const resolvedIso = findNextWorkingDateIso(
      baseIso,
      stylistHours,
      mergedClosures,
    );
    setApplyInitialDate(resolvedIso);
    setApplyInitialPartial(partial);
    setApplyOpen(true);
  };

  const handleConfirmApply = async (
    staffId: string,
    payload: ApplyLeaveFormInput,
  ) => {
    const res = await onApplyLeave(staffId, payload);
    if ((res.rescheduledBookings?.length ?? 0) > 0) {
      setOutcome({ mode: 'apply', result: res });
    }
    return res;
  };

  const handleConfirmExtend = async (leaveId: string, newEndDate: string) => {
    const res = await onExtendLeave(stylist.id, leaveId, newEndDate);
    setExtendTarget(null);
    if ((res.rescheduledBookings?.length ?? 0) > 0) {
      setOutcome({ mode: 'extend', result: res });
    }
  };

  const handleConfirmCancel = async (lv: StylistLeaveRecord) => {
    await onCancelLeave(stylist.id, lv.id);
    setCancelTarget(null);
  };

  return (
    <div className="space-y-3">
      {/* Unified Flush Leave Insights Strip (Zero Mobile Truncation) */}
      <div className="grid grid-cols-3 divide-x divide-hairline overflow-hidden rounded-2xl border border-hairline bg-surface shadow-sm">
        <div className="bg-gradient-to-br from-indigo-500/[0.08] to-transparent px-3 py-2.5 sm:px-4 sm:py-3">
          <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
            <span>Upcoming</span>
            <CalendarOff
              size={11}
              className="shrink-0 text-indigo-600 dark:text-indigo-400"
            />
          </div>
          <div className="mt-0.5 text-sm font-extrabold tabular-nums text-indigo-700 dark:text-indigo-300 sm:text-base">
            {leaveStats.upcomingDays}{' '}
            <span className="text-[11px] font-semibold text-ink-muted">
              {leaveStats.upcomingDays === 1 ? 'day' : 'days'}
            </span>
          </div>
        </div>

        <div className="bg-gradient-to-br from-rose-500/[0.08] to-transparent px-3 py-2.5 sm:px-4 sm:py-3">
          <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
            <span>{monthShortLabel} Off</span>
            <CalendarDays
              size={11}
              className="shrink-0 text-rose-600 dark:text-rose-400"
            />
          </div>
          <div className="mt-0.5 text-sm font-extrabold tabular-nums text-rose-700 dark:text-rose-300 sm:text-base">
            {leaveStats.monthDays}{' '}
            <span className="text-[11px] font-semibold text-ink-muted">
              {leaveStats.monthDays === 1 ? 'day' : 'days'}
            </span>
          </div>
        </div>

        <div className="bg-gradient-to-br from-amber-500/[0.08] to-transparent px-3 py-2.5 sm:px-4 sm:py-3">
          <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
            <span>{calYear} Off</span>
            <Zap
              size={11}
              className="shrink-0 text-amber-600 dark:text-amber-300"
            />
          </div>
          <div className="mt-0.5 text-sm font-extrabold tabular-nums text-amber-700 dark:text-amber-300 sm:text-base">
            {leaveStats.yearDays}{' '}
            <span className="text-[11px] font-semibold text-ink-muted">
              {leaveStats.yearDays === 1 ? 'day' : 'days'}
            </span>
          </div>
        </div>
      </div>

      {/* Main Split Grid: Calendar + Records Panel */}
      <div className="grid grid-cols-1 items-start gap-3.5 lg:grid-cols-12">
        <LeaveCalendarCard
          stylist={stylist}
          calYear={calYear}
          calMonth={calMonth}
          selectedIso={selectedIso}
          calendarCells={calendarCells}
          busy={busy}
          onPrevMonth={prevMonth}
          onNextMonth={nextMonth}
          onToday={() => {
            setCalYear(now.getFullYear());
            setCalMonth(now.getMonth());
            setSelectedIso(todayIso);
          }}
          onSelectDate={setSelectedIso}
          onMarkLeaveDate={(iso, partial) => openMarkLeaveModal(iso, partial)}
        />

        <LeaveRecordsPanel
          stylist={stylist}
          leaves={mergedLeaves}
          todayIso={todayIso}
          busy={busy}
          onExtendLeave={(lv) => setExtendTarget(lv)}
          onRequestCancelLeave={(lv) => setCancelTarget(lv)}
        />
      </div>

      <ApplyLeaveModal
        open={applyOpen}
        stylist={stylist}
        stylistHours={stylistHours}
        salonHours={salonHours}
        closures={mergedClosures}
        existingLeaves={mergedLeaves}
        allStylists={allStylists}
        serviceNameMap={serviceNameMap}
        initialDate={applyInitialDate}
        initialPartialDay={applyInitialPartial}
        submitting={busy}
        onClose={() => setApplyOpen(false)}
        onSubmit={handleConfirmApply}
      />

      <ExtendLeaveModal
        leave={extendTarget}
        stylist={stylist}
        stylistHours={stylistHours}
        existingLeaves={mergedLeaves}
        busy={busy}
        onClose={() => setExtendTarget(null)}
        onSubmit={handleConfirmExtend}
      />

      <ConfirmCancelLeaveModal
        leave={cancelTarget}
        stylistName={stylist.name}
        busy={busy}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancel}
      />

      <LeaveOutcomeModal
        open={Boolean(outcome)}
        result={outcome?.result ?? null}
        stylistName={stylist.name}
        mode={outcome?.mode ?? 'apply'}
        onClose={() => setOutcome(null)}
      />
    </div>
  );
}
