import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarOff,
  Info,
  Loader2,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/features/auth/hooks';
import { useDeskRealtime } from '@/features/desk/hooks/useDeskRealtime';
import type {
  LeaveMutationResult,
  StylistFilterStatus,
  StylistProfileRecord,
} from '@/features/stylists/types';
import {
  useStylistsRoster,
} from '@/features/stylists/hooks/useStylistsData';
import { useStylistsMutations } from '@/features/stylists/hooks/useStylistsMutations';
import {
  formatShortDateLabel,
} from '@/features/stylists/utils/break-and-leave-helpers';
import {
  computeStylistsKpis,
  filterStylists,
  getTodayDayOfWeek,
  toIsoLocalDate,
} from '@/features/stylists/utils/schedule-summary';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { ApplyLeaveModal } from '@/features/stylists/components/ApplyLeaveModal';
import { LeaveOutcomeModal } from '@/features/stylists/components/LeaveOutcomeModal';
import { StylistFormModal } from '@/features/stylists/components/StylistFormModal';
import { StylistRosterCard } from '@/features/stylists/components/StylistRosterCard';
import { StylistsGuideModal } from '@/features/stylists/components/StylistsGuideModal';
import { StylistsKpiStrip } from '@/features/stylists/components/StylistsKpiStrip';

const BASE_STATUS_TABS: Array<{
  value: StylistFilterStatus;
  label: string;
}> = [
  { value: 'ALL', label: 'All' },
  { value: 'WORKING_TODAY', label: 'On Duty' },
  { value: 'ON_LEAVE', label: 'On Leave' },
  { value: 'PAUSED', label: 'Inactive' },
];

export function StylistsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  useDeskRealtime(user?.salonId);

  const { stylistsQuery, salonHoursQuery, servicesQuery } = useStylistsRoster();
  const mutations = useStylistsMutations();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StylistFilterStatus>('ALL');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [leaveTarget, setLeaveTarget] = useState<StylistProfileRecord | null>(null);
  const [leaveOutcome, setLeaveOutcome] = useState<{
    stylistName: string;
    result: LeaveMutationResult;
  } | null>(null);
  const [confirmPauseLastTarget, setConfirmPauseLastTarget] =
    useState<StylistProfileRecord | null>(null);
  const [conflictAlert, setConflictAlert] = useState<{
    stylistName: string;
    message: string;
  } | null>(null);

  const stylists = useMemo(
    () => stylistsQuery.data ?? [],
    [stylistsQuery.data],
  );
  const salonHours = useMemo(
    () => salonHoursQuery.data?.hours ?? [],
    [salonHoursQuery.data],
  );
  const services = useMemo(
    () => servicesQuery.data ?? [],
    [servicesQuery.data],
  );

  const serviceNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of services) map.set(s.id, s.name);
    return map;
  }, [services]);

  const kpis = useMemo(
    () => computeStylistsKpis(stylists, salonHours),
    [stylists, salonHours],
  );

  const isSalonClosedToday = useMemo(() => {
    const todayDay = getTodayDayOfWeek();
    return Boolean(salonHours.find((h) => h.dayOfWeek === todayDay)?.isClosed);
  }, [salonHours]);

  const statusTabs = useMemo(
    () =>
      kpis.noServices > 0 || statusFilter === 'NO_SERVICES'
        ? [
            ...BASE_STATUS_TABS,
            { value: 'NO_SERVICES' as StylistFilterStatus, label: 'No Skills' },
          ]
        : BASE_STATUS_TABS,
    [kpis.noServices, statusFilter],
  );

  const filteredStylists = useMemo(
    () =>
      filterStylists(
        stylists,
        searchQuery,
        statusFilter,
        salonHours,
        serviceNameMap,
      ),
    [stylists, searchQuery, statusFilter, salonHours, serviceNameMap],
  );

  const topBusyStylistIds = useMemo(() => {
    let maxBookings = 0;
    for (const st of stylists) {
      if (st.status === 'ACTIVE' && (st.bookingsCount ?? 0) > maxBookings) {
        maxBookings = st.bookingsCount ?? 0;
      }
    }
    const set = new Set<string>();
    if (maxBookings <= 0) return set;
    for (const st of stylists) {
      if (st.status === 'ACTIVE' && (st.bookingsCount ?? 0) === maxBookings) {
        set.add(st.id);
      }
    }
    return set;
  }, [stylists]);

  const upcomingTeamLeaves = useMemo(() => {
    const todayIso = toIsoLocalDate();
    const limitDt = new Date();
    limitDt.setDate(limitDt.getDate() + 7);
    const weekIso = toIsoLocalDate(limitDt);

    const out: Array<{
      leaveId: string;
      stylistId: string;
      stylistName: string;
      startDate: string;
      endDate: string;
      isToday: boolean;
    }> = [];

    for (const st of stylists) {
      if (st.status !== 'ACTIVE') continue;
      for (const lv of st.absences || []) {
        if (String(lv.status || '').toUpperCase() === 'CANCELLED') continue;
        const s = String(lv.startDate || '').slice(0, 10);
        const e = String(lv.endDate || s).slice(0, 10);
        if (e < todayIso || s > weekIso) continue;
        out.push({
          leaveId: lv.id,
          stylistId: st.id,
          stylistName: st.name,
          startDate: s,
          endDate: e,
          isToday: s <= todayIso && e >= todayIso,
        });
      }
    }

    return out.sort((a, b) => a.startDate.localeCompare(b.startDate));
  }, [stylists]);

  if (!user?.salon) return null;
  const salonSlug = user.salon.slug;

  const executeToggleStatus = async (st: StylistProfileRecord) => {
    try {
      await mutations.toggleStatusMutation.mutateAsync(st.id);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to pause stylist.';
      setConflictAlert({ stylistName: st.name, message: msg });
    }
  };

  const handleToggleStatus = (st: StylistProfileRecord) => {
    const isDeactivatingLastActive =
      st.status === 'ACTIVE' && kpis.active <= 1;
    if (isDeactivatingLastActive) {
      setConfirmPauseLastTarget(st);
      return;
    }
    void executeToggleStatus(st);
  };

  return (
    <div className="min-w-0 space-y-2 sm:space-y-4">
      {/* Header Toolbar */}
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h1 className="truncate text-[16.5px] font-extrabold tracking-tight text-ink sm:text-2xl">
              Stylists &amp; Team
            </h1>
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              aria-label="Stylists and timings guide"
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-sky-500/35 bg-sky-500/12 text-sky-600 transition hover:bg-sky-500/20 dark:text-sky-300 sm:hidden"
            >
              <Info size={11} />
            </button>
          </div>
          <p className="mt-0.5 hidden truncate text-sm text-ink-secondary sm:block">
            Individual stylist shifts, skills, breaks &amp; leave schedules
          </p>
        </div>

        {/* Mobile Header Actions */}
        <div className="flex shrink-0 items-center gap-1.5 sm:hidden">
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="inline-flex h-[34px] items-center justify-center gap-1 whitespace-nowrap rounded-xl bg-brand px-3 text-[11.5px] font-bold text-white shadow-sm transition hover:bg-brand-hover"
          >
            <Plus size={13} />
            <span>Add</span>
          </button>
        </div>

        {/* Desktop Header Actions */}
        <div className="hidden shrink-0 items-center gap-2 sm:flex">
          <Button
            size="sm"
            onClick={() => setAddModalOpen(true)}
            className="whitespace-nowrap"
          >
            <Plus size={15} />
            <span>Add Stylist</span>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setGuideOpen(true)}
            aria-label="Stylists and timings guide"
            className="border-sky-500/35 bg-sky-500/10 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
          >
            <Info size={14} />
            <span className="hidden md:inline">Guide</span>
          </Button>
        </div>
      </div>

      {/* Summary Strip */}
      <StylistsKpiStrip
        kpis={kpis}
        isSalonClosedToday={isSalonClosedToday}
        statusFilter={statusFilter}
        onFilterChange={setStatusFilter}
      />

      {stylistsQuery.isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-hairline bg-surface py-14 text-xs font-semibold text-ink-muted">
          <Loader2 size={18} className="animate-spin text-brand" />
          Loading stylists &amp; live schedules...
        </div>
      ) : stylistsQuery.isError ? (
        <EmptyState
          icon={Users}
          title="Unable to load stylists"
          description={
            stylistsQuery.error instanceof Error
              ? stylistsQuery.error.message
              : 'Please try refreshing.'
          }
          action={
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void stylistsQuery.refetch()}
            >
              Retry
            </Button>
          }
        />
      ) : stylists.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-hairline bg-surface px-5 py-12 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-mintborder bg-tint text-brand">
            <Users size={22} />
          </div>
          <h2 className="mt-3 text-base font-extrabold text-ink">
            No Stylists Added Yet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-ink-secondary">
            Add at least one active stylist and assign their services so customers can pick slots on WhatsApp.
          </p>
          <div className="mt-5">
            <Button onClick={() => setAddModalOpen(true)}>
              <Plus size={15} /> Add First Stylist
            </Button>
          </div>
        </div>
      ) : (
        <>
          {/* Search + Single-Line Status Tab Bar */}
          <div className="rounded-2xl border border-hairline bg-surface p-2 shadow-sm sm:p-3">
            <div className="flex flex-col gap-1.5 lg:flex-row lg:items-center lg:gap-2.5">
              <div className="relative min-w-0 flex-1">
                <Search
                  size={13}
                  className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted lg:left-3"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search stylist or skill..."
                  className="h-[34px] w-full rounded-xl border border-hairline bg-canvas pl-7 pr-7 text-[11.5px] font-medium text-ink outline-none focus:border-brand lg:h-10 lg:pl-8 lg:text-xs"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink lg:right-2.5"
                  >
                    <X size={12} />
                  </button>
                ) : null}
              </div>

              <div
                role="tablist"
                aria-label="Filter stylists by status"
                className={`grid h-[34px] w-full items-center gap-0.5 rounded-xl border border-hairline bg-canvas p-0.5 lg:h-10 lg:w-auto lg:shrink-0 lg:gap-1 lg:p-1 ${
                  statusTabs.length === 5 ? 'grid-cols-5' : 'grid-cols-4'
                }`}
              >
                {statusTabs.map((tab) => {
                  const active = statusFilter === tab.value;
                  return (
                    <button
                      key={tab.value}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setStatusFilter(tab.value)}
                      className={`flex h-full items-center justify-center whitespace-nowrap rounded-[10px] px-1.5 text-[11px] font-bold transition lg:rounded-lg lg:px-3 lg:text-[11.5px] ${
                        active
                          ? 'bg-brand text-white shadow-sm'
                          : 'text-ink-secondary hover:bg-surface/70 hover:text-ink'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Compact Upcoming Team Leaves Radar (next 7 days, only shown if any) */}
          {upcomingTeamLeaves.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-500/35 bg-gradient-to-r from-rose-500/14 via-rose-500/5 to-surface px-3.5 py-2.5 shadow-2xs">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-rose-800 dark:text-rose-200">
                  <CalendarOff size={12} /> Team Off (7d):
                </span>
                {upcomingTeamLeaves.slice(0, 4).map((item) => (
                  <button
                    key={item.leaveId}
                    type="button"
                    onClick={() =>
                      navigate(`/admin/${salonSlug}/stylists/${item.stylistId}`)
                    }
                    className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-extrabold transition ${
                      item.isToday
                        ? 'border-rose-600 bg-rose-600 text-white shadow-2xs'
                        : 'border-rose-500/30 bg-surface text-ink hover:border-rose-500'
                    }`}
                  >
                    {item.stylistName.split(' ')[0]} ·{' '}
                    {item.isToday
                      ? 'Today'
                      : formatShortDateLabel(item.startDate).replace(
                          ` ${new Date().getFullYear()}`,
                          '',
                        )}
                  </button>
                ))}
                {upcomingTeamLeaves.length > 4 ? (
                  <span className="text-[10.5px] font-bold text-ink-muted">
                    +{upcomingTeamLeaves.length - 4} more
                  </span>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() =>
                  navigate(`/admin/${salonSlug}/salon-closures`)
                }
                className="text-[10.5px] font-bold text-brand-text hover:underline"
              >
                Holidays &amp; Closures →
              </button>
            </div>
          ) : null}

          {filteredStylists.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No stylists match this filter"
              description="Try clearing your search or switching back to All."
              action={
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('ALL');
                  }}
                >
                  Reset Filters
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 md:gap-3 xl:grid-cols-3">
              {filteredStylists.map((st, idx) => (
                <StylistRosterCard
                  key={st.id}
                  stylist={st}
                  index={idx}
                  salonHours={salonHours}
                  totalSalonServicesCount={services.length}
                  isMostBusy={topBusyStylistIds.has(st.id)}
                  busy={mutations.toggleStatusMutation.isPending}
                  onOpenProfile={(s) =>
                    navigate(`/admin/${salonSlug}/stylists/${s.id}`)
                  }
                  onApplyLeave={(s) => setLeaveTarget(s)}
                  onToggleStatus={handleToggleStatus}
                />
              ))}
            </div>
          )}
        </>
      )}

      {/* Modals */}
      <StylistFormModal
        open={addModalOpen}
        editingStylist={null}
        services={services}
        submitting={mutations.createStylistMutation.isPending}
        onClose={() => setAddModalOpen(false)}
        onSubmit={(payload) =>
          mutations.createStylistMutation.mutateAsync(payload)
        }
      />

      <ApplyLeaveModal
        open={Boolean(leaveTarget)}
        stylist={leaveTarget}
        salonHours={salonHours}
        allStylists={stylists}
        serviceNameMap={serviceNameMap}
        submitting={mutations.applyLeaveMutation.isPending}
        onClose={() => setLeaveTarget(null)}
        onSubmit={async (staffId, payload) => {
          const targetName = leaveTarget?.name || 'Stylist';
          const res = await mutations.applyLeaveMutation.mutateAsync({
            id: staffId,
            payload,
          });
          if ((res.rescheduledBookings?.length ?? 0) > 0) {
            setLeaveOutcome({ stylistName: targetName, result: res });
          }
          return res;
        }}
      />

      <LeaveOutcomeModal
        open={Boolean(leaveOutcome)}
        result={leaveOutcome?.result ?? null}
        stylistName={leaveOutcome?.stylistName || 'Stylist'}
        mode="apply"
        onClose={() => setLeaveOutcome(null)}
      />

      <StylistsGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />

      {/* Last Active Stylist Warning Modal */}
      <Modal
        open={Boolean(confirmPauseLastTarget)}
        onClose={() => setConfirmPauseLastTarget(null)}
        title="Set Your Only Active Stylist Inactive?"
        subtitle="Confirm before pausing new WhatsApp bookings"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/12 p-3 text-xs font-medium text-amber-900 dark:text-amber-200">
            <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600" />
            <span>
              <strong>{confirmPauseLastTarget?.name}</strong> is currently your only active stylist. Setting them Inactive will pause new WhatsApp bookings until another stylist is active.
            </span>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setConfirmPauseLastTarget(null)}
            >
              Keep Active
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={mutations.toggleStatusMutation.isPending}
              onClick={async () => {
                if (!confirmPauseLastTarget) return;
                const target = confirmPauseLastTarget;
                setConfirmPauseLastTarget(null);
                await executeToggleStatus(target);
              }}
            >
              Yes, Set Inactive
            </Button>
          </div>
        </div>
      </Modal>

      {/* Active Booking Conflict Alert Modal */}
      <Modal
        open={Boolean(conflictAlert)}
        onClose={() => setConflictAlert(null)}
        title={`${conflictAlert?.stylistName || 'Stylist'} Has Upcoming Bookings`}
        subtitle="Reassign or cancel active bookings before setting Inactive"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs font-medium text-rose-800 dark:text-rose-200">
            {conflictAlert?.message}
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setConflictAlert(null)}
            >
              Close
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setConflictAlert(null);
                navigate(`/admin/${salonSlug}/bookings`);
              }}
            >
              View Appointments →
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
