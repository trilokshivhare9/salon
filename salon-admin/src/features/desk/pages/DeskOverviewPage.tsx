import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Loader2,
  Plus,
  QrCode,
  Radio,
  Scissors,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { isTerminalAppointmentStatus } from '@/config/booking-enums';
import { useNotifications } from '@/features/notifications/context/NotificationsContext';
import { useAuth } from '@/features/auth/hooks';
import { useDeskData } from '@/features/desk/hooks/useDeskData';
import { useDeskMutations } from '@/features/desk/hooks/useDeskMutations';
import { useDeskRealtime } from '@/features/desk/hooks/useDeskRealtime';
import type { QueueItem } from '@/features/desk/types';
import {
  filterDeskQueueItems,
  type DeskNextStatus,
} from '@/features/desk/utils/appointment-actions';
import {
  sortBookingsForDesk,
  summarizeUpcomingBookings,
} from '@/features/bookings/utils/booking-filters';
import {
  computeSetupReadiness,
  computeStylistFloor,
} from '@/features/desk/utils/floor-metrics';
import { getLocalIsoDate } from '@/lib/utils/date-time';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { useToast } from '@/components/ui/Toast';
import { UrgentAttentionPanel } from '@/features/bookings/components/UrgentAttentionPanel';
import type { BookingsTimeScope } from '@/features/bookings/components/BookingsFilterHeader';
import { AddonServicesModal } from '@/features/desk/components/AddonServicesModal';
import { CancelBookingModal } from '@/features/desk/components/CancelBookingModal';
import { DeskKpiStrip } from '@/features/desk/components/DeskKpiStrip';
import { FloorPulseBanner } from '@/features/desk/components/FloorPulseBanner';
import { QueueFiltersBar } from '@/features/desk/components/QueueFiltersBar';
import { QueueItemCard } from '@/features/desk/components/QueueItemCard';
import { QuickRequestsPanel } from '@/features/desk/components/QuickRequestsPanel';
import { SetupReadinessBanner } from '@/features/desk/components/SetupReadinessBanner';
import { StoreQrModal } from '@/features/desk/components/StoreQrModal';
import { StylistFloorPanel } from '@/features/desk/components/StylistFloorPanel';
import { WalkInModal } from '@/features/desk/components/WalkInModal';

const DEFAULT_VISIBLE_QUEUE_COUNT = 4;

export function DeskOverviewPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const todayIso = getLocalIsoDate();
  const [scope, setScope] = useState<BookingsTimeScope>('today');
  const [selectedDate, setSelectedDate] = useState(() => getLocalIsoDate());
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [stylistFilter, setStylistFilter] = useState('');
  const [mobilePane, setMobilePane] = useState<'queue' | 'floor'>('queue');
  const [showAllQueue, setShowAllQueue] = useState(false);
  const [showClosedHistory, setShowClosedHistory] = useState(false);
  const userTouchedScopeRef = useRef(false);
  const autoPickedScopeRef = useRef(false);

  const [walkInOpen, setWalkInOpen] = useState(false);
  const [walkInStylistId, setWalkInStylistId] = useState('');
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const [quickDrawerOpen, setQuickDrawerOpen] = useState(false);
  const [addonAppt, setAddonAppt] = useState<QueueItem | null>(null);
  const [cancelAppt, setCancelAppt] = useState<QueueItem | null>(null);
  const [busyApptId, setBusyApptId] = useState<string | null>(null);
  const [sortTickMs, setSortTickMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') {
        setSortTickMs(Date.now());
      }
    }, 15_000);
    return () => clearInterval(id);
  }, []);

  const effectiveFloorDate = scope === 'date' ? selectedDate || todayIso : todayIso;

  const {
    summaryQuery,
    queueQuery,
    upcomingQuery,
    profileQuery,
    staffQuery,
    servicesQuery,
  } = useDeskData({
    date: effectiveFloorDate,
    statusFilter,
    stylistIdFilter: stylistFilter,
  });

  const mutations = useDeskMutations();
  const streamState = useDeskRealtime(user?.salonId);
  const { totalBadgeCount } = useNotifications();

  const profile = profileQuery.data || user?.salon || null;
  const staff = useMemo(() => staffQuery.data ?? [], [staffQuery.data]);
  const services = useMemo(() => servicesQuery.data ?? [], [servicesQuery.data]);
  const queueItems = useMemo(
    () => sortBookingsForDesk(queueQuery.data?.items ?? [], sortTickMs),
    [queueQuery.data?.items, sortTickMs],
  );
  const upcomingPool = useMemo(
    () => upcomingQuery.data ?? [],
    [upcomingQuery.data],
  );
  const upcomingSummary = useMemo(
    () =>
      summarizeUpcomingBookings(
        upcomingPool,
        todayIso,
        stylistFilter,
        sortTickMs,
      ),
    [upcomingPool, todayIso, stylistFilter, sortTickMs],
  );
  const summary = summaryQuery.data;

  // Automatically open Upcoming bookings once on load when Today has zero active visits
  useEffect(() => {
    if (
      userTouchedScopeRef.current ||
      autoPickedScopeRef.current ||
      queueQuery.isLoading ||
      upcomingQuery.isLoading
    ) {
      return;
    }
    const hasTodayActive = queueItems.some(
      (item) => !isTerminalAppointmentStatus(item.status),
    );
    if (
      scope === 'today' &&
      !hasTodayActive &&
      upcomingSummary.todayCount === 0 &&
      upcomingSummary.totalActive > 0
    ) {
      autoPickedScopeRef.current = true;
      setScope('upcoming');
    }
  }, [
    scope,
    queueQuery.isLoading,
    upcomingQuery.isLoading,
    queueItems,
    upcomingSummary.todayCount,
    upcomingSummary.totalActive,
  ]);

  const handleScopeChange = (nextScope: BookingsTimeScope) => {
    userTouchedScopeRef.current = true;
    setScope(nextScope);
    setShowAllQueue(false);
    if (nextScope === 'today') {
      setSelectedDate(todayIso);
    }
  };

  const handleDateChange = (nextDate: string) => {
    userTouchedScopeRef.current = true;
    setSelectedDate(nextDate || todayIso);
    setScope('date');
    setShowAllQueue(false);
  };

  const { activeQueueItems, closedQueueItems } = useMemo(() => {
    if (scope === 'upcoming') {
      const futureOnly = upcomingPool.filter((item) => {
        const dt = new Date(item.startAt);
        const localIso = Number.isNaN(dt.getTime())
          ? String(item.startAt).slice(0, 10)
          : getLocalIsoDate(dt);
        return localIso > todayIso;
      });
      const filteredUpcoming = filterDeskQueueItems(futureOnly, {
        statusFilter,
        stylistId: stylistFilter,
        nowMs: sortTickMs,
        excludePastOnUpcoming: true,
      });
      return {
        activeQueueItems: filteredUpcoming,
        closedQueueItems: [] as QueueItem[],
      };
    }

    if (statusFilter !== 'ALL') {
      return { activeQueueItems: queueItems, closedQueueItems: [] as QueueItem[] };
    }
    const active: QueueItem[] = [];
    const closed: QueueItem[] = [];
    for (const item of queueItems) {
      if (isTerminalAppointmentStatus(item.status)) {
        closed.push(item);
      } else {
        active.push(item);
      }
    }
    return { activeQueueItems: active, closedQueueItems: closed };
  }, [scope, upcomingPool, todayIso, statusFilter, stylistFilter, sortTickMs, queueItems]);

  const pendingQuickRequests = useMemo(() => {
    const fromSummary = summary?.quickRequests ?? [];
    if (fromSummary.length > 0) return fromSummary;
    return queueItems.filter((item) => item.status === 'PENDING_ACCEPTANCE');
  }, [summary?.quickRequests, queueItems]);

  // Keep KPI strip, Urgent alerts, and Stylist Floor accurate across full day
  // even when the user applies a Chair Queue status or stylist filter.
  const unfilteredDayItems = useMemo(() => {
    if (statusFilter === 'ALL' && !stylistFilter) {
      return queueItems;
    }
    const fromSummary = summary?.todayAppointments;
    if (Array.isArray(fromSummary) && summary?.date === effectiveFloorDate) {
      return sortBookingsForDesk(fromSummary, sortTickMs);
    }
    return queueItems;
  }, [
    statusFilter,
    stylistFilter,
    queueItems,
    summary?.todayAppointments,
    summary?.date,
    effectiveFloorDate,
    sortTickMs,
  ]);

  const urgentAlertItems = useMemo(() => {
    const merged = new Map<string, QueueItem>();
    for (const item of unfilteredDayItems) merged.set(item.id, item);
    for (const req of pendingQuickRequests) {
      if (!merged.has(req.id)) merged.set(req.id, req);
    }
    return Array.from(merged.values());
  }, [unfilteredDayItems, pendingQuickRequests]);

  const floor = useMemo(
    () =>
      computeStylistFloor({
        staff,
        appointments: unfilteredDayItems,
        isClosedToday: Boolean(summary?.storeAlert?.isClosedToday),
        selectedDate: effectiveFloorDate,
      }),
    [staff, unfilteredDayItems, summary?.storeAlert?.isClosedToday, effectiveFloorDate],
  );

  const readiness = useMemo(
    () =>
      computeSetupReadiness({
        profile: profileQuery.data || null,
        staff,
        services,
        hasLoadedLists: staffQuery.isFetched && servicesQuery.isFetched,
      }),
    [profileQuery.data, staff, services, staffQuery.isFetched, servicesQuery.isFetched],
  );

  if (!user?.salon) return null;
  const salonSlug = user.salon.slug;
  const salonCode = profile?.salonCode;

  const handleCopyCode = async () => {
    if (!salonCode) return;
    try {
      await navigator.clipboard.writeText(salonCode);
      setCodeCopied(true);
      showToast(`Salon code #${salonCode} copied!`, 'success');
      setTimeout(() => setCodeCopied(false), 1800);
    } catch {
      showToast(`Salon code: ${salonCode}`, 'info');
    }
  };

  const handleAdvanceStatus = async (
    id: string,
    nextStatus: DeskNextStatus,
    reason?: string,
  ) => {
    setBusyApptId(id);
    try {
      await mutations.statusMutation.mutateAsync({ id, nextStatus, reason });
    } finally {
      setBusyApptId(null);
    }
  };

  const openWalkIn = (preselectedStylist = '') => {
    setWalkInStylistId(preselectedStylist);
    setWalkInOpen(true);
  };

  return (
    <div className="min-w-0 w-full space-y-2.5 sm:space-y-4">
      {/* Compact Header: Live Desk + Inline Copyable Code + QR & Walk-In */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
          <h1 className="text-lg font-extrabold tracking-tight text-ink sm:text-2xl">
            Live Desk
          </h1>
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
              streamState === 'connected'
                ? 'border-mintborder bg-tint text-brand-text'
                : 'border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-300'
            }`}
          >
            <Radio size={10} />
            {streamState === 'connected' ? 'Live' : 'Sync'}
          </span>
          {salonCode ? (
            <button
              type="button"
              onClick={handleCopyCode}
              title="Tap to copy Salon Code"
              className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-surface px-1.5 py-0.5 text-[10.5px] font-bold text-ink-secondary hover:border-mintborder hover:text-brand-text"
            >
              <span className="font-mono text-ink">#{salonCode}</span>
              {codeCopied ? <Check size={10} className="text-brand" /> : <Copy size={10} />}
            </button>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setQrModalOpen(true)}
            title="Show Store QR & Booking Link"
          >
            <QrCode size={15} className="text-brand" />
            <span className="hidden sm:inline">Store QR</span>
          </Button>
          <Button size="sm" onClick={() => openWalkIn('')}>
            <Plus size={15} /> Walk-In
          </Button>
        </div>
      </div>

      <SetupReadinessBanner
        salonSlug={salonSlug}
        readiness={readiness}
        closureAlert={summary?.storeAlert}
      />

      <DeskKpiStrip
        summary={summary}
        queueSummary={queueQuery.data?.queueSummary}
        queueItems={unfilteredDayItems}
        pendingCount={pendingQuickRequests.length}
        floor={floor}
        onQuickRequestsClick={() => setQuickDrawerOpen(true)}
        onStatusFilterClick={(status) => {
          setStatusFilter(status);
          setMobilePane('queue');
        }}
        onFloorClick={() => setMobilePane('floor')}
      />

      {urgentAlertItems.length === 0 ? (
        <FloorPulseBanner
          salonSlug={salonSlug}
          activeItems={activeQueueItems}
          urgentCount={pendingQuickRequests.length}
          isClosedToday={Boolean(summary?.storeAlert?.isClosedToday)}
        />
      ) : null}

      <UrgentAttentionPanel
        items={urgentAlertItems}
        salonSlug={salonSlug}
        busyId={busyApptId}
        onAcceptQuick={(id) => mutations.acceptQuickMutation.mutateAsync(id)}
        onDeclineQuick={(id, reason) =>
          mutations.declineQuickMutation.mutateAsync({ id, reason })
        }
        onAdvanceStatus={handleAdvanceStatus}
      />

      <QuickRequestsPanel
        requests={pendingQuickRequests}
        onAccept={(id) => mutations.acceptQuickMutation.mutateAsync(id)}
        onDecline={(id, reason) =>
          mutations.declineQuickMutation.mutateAsync({ id, reason })
        }
        drawerOpen={quickDrawerOpen}
        onDrawerChange={setQuickDrawerOpen}
        hideInlineBanner
      />

      {/* Mobile & Compact Tablet Segmented View Toggle */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-hairline bg-surface p-1 md:hidden">
        <button
          type="button"
          onClick={() => setMobilePane('queue')}
          className={`rounded-xl py-2 text-xs font-bold transition ${
            mobilePane === 'queue'
              ? 'bg-brand text-white shadow-sm'
              : 'text-ink-secondary'
          }`}
        >
          Chair Queue ({activeQueueItems.length})
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('floor')}
          className={`rounded-xl py-2 text-xs font-bold transition ${
            mobilePane === 'floor'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-ink-secondary'
          }`}
        >
          Stylist Floor ({floor.free}/{floor.total})
        </button>
      </div>

      {/* Responsive Split: Queue (7/8 cols) + Live Stylist Floor (5/4 cols) */}
      <div className="grid min-w-0 gap-4 md:grid-cols-12 md:items-start lg:gap-5">
        <div
          className={`min-w-0 space-y-3 md:col-span-7 lg:col-span-8 ${
            mobilePane === 'floor' ? 'hidden md:block' : 'block'
          }`}
        >
          <QueueFiltersBar
            scope={scope}
            onScopeChange={handleScopeChange}
            date={effectiveFloorDate}
            onDateChange={handleDateChange}
            todayCount={upcomingSummary.todayCount}
            upcomingCount={upcomingSummary.totalActive}
            statusFilter={statusFilter}
            onStatusChange={setStatusFilter}
            stylistId={stylistFilter}
            onStylistChange={setStylistFilter}
            staff={staff}
          />

          {(scope === 'upcoming' ? upcomingQuery.isLoading : queueQuery.isLoading) ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-hairline bg-surface py-12 text-xs font-semibold text-ink-muted">
              <Loader2 size={18} className="animate-spin text-brand" />
              Loading live chair queue...
            </div>
          ) : activeQueueItems.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title={
                statusFilter === 'ALL'
                  ? scope === 'upcoming'
                    ? 'No upcoming bookings scheduled'
                    : 'No active chairs right now'
                  : 'No bookings match this filter'
              }
              description={
                statusFilter === 'ALL'
                  ? scope === 'upcoming'
                    ? 'Future client appointments from tomorrow onwards will appear here.'
                    : 'Active walk-ins, arrived clients, and upcoming slots appear here first.'
                  : 'Try another status filter or switch date.'
              }
              action={
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {scope === 'today' && upcomingSummary.totalActive > 0 ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleScopeChange('upcoming')}
                    >
                      Show {upcomingSummary.totalActive} Upcoming
                    </Button>
                  ) : null}
                  <Button size="sm" onClick={() => openWalkIn('')}>
                    <Plus size={14} /> Add Walk-In
                  </Button>
                </div>
              }
            />
          ) : (
            <div className="space-y-2.5">
              <div className="grid gap-2.5 xl:grid-cols-2">
                {(showAllQueue
                  ? activeQueueItems
                  : activeQueueItems.slice(0, DEFAULT_VISIBLE_QUEUE_COUNT)
                ).map((item) => (
                  <QueueItemCard
                    key={item.id}
                    item={item}
                    salonSlug={salonSlug}
                    busy={busyApptId === item.id}
                    onAdvanceStatus={handleAdvanceStatus}
                    onAcceptQuick={(id) => mutations.acceptQuickMutation.mutateAsync(id)}
                    onDeclineQuick={(id, reason) =>
                      mutations.declineQuickMutation.mutateAsync({ id, reason })
                    }
                    onOpenAddons={(appt) => setAddonAppt(appt)}
                    onOpenCancel={(appt) => setCancelAppt(appt)}
                  />
                ))}
              </div>

              {activeQueueItems.length > DEFAULT_VISIBLE_QUEUE_COUNT ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-hairline bg-surface px-3.5 py-2.5 shadow-2xs">
                  <button
                    type="button"
                    onClick={() => setShowAllQueue((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-mintborder bg-tint px-3 py-1.5 text-xs font-extrabold text-brand-text transition hover:bg-brand hover:text-white"
                  >
                    {showAllQueue ? (
                      <>
                        Show top {DEFAULT_VISIBLE_QUEUE_COUNT} only
                        <ChevronUp size={14} />
                      </>
                    ) : (
                      <>
                        Show {activeQueueItems.length - DEFAULT_VISIBLE_QUEUE_COUNT} more{' '}
                        {activeQueueItems.length - DEFAULT_VISIBLE_QUEUE_COUNT === 1
                          ? 'booking'
                          : 'bookings'}
                        <ChevronDown size={14} />
                      </>
                    )}
                  </button>

                  <Link
                    to={`/admin/${salonSlug}/bookings`}
                    className="text-xs font-bold text-ink-secondary transition hover:text-brand-text"
                  >
                    Full Schedule ({activeQueueItems.length}) →
                  </Link>
                </div>
              ) : null}
            </div>
          )}

          {/* Collapsible Past / Cancelled Visits (Kept out of top floor view!) */}
          {closedQueueItems.length > 0 ? (
            <div className="overflow-hidden rounded-2xl border border-hairline bg-surface">
              <button
                type="button"
                onClick={() => setShowClosedHistory((v) => !v)}
                className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-xs font-bold text-ink-secondary transition hover:bg-canvas"
              >
                <span>
                  Completed &amp; Cancelled Earlier ({closedQueueItems.length})
                </span>
                <span className="inline-flex items-center gap-1 text-ink-muted">
                  {showClosedHistory ? 'Hide' : 'Show'}
                  {showClosedHistory ? (
                    <ChevronUp size={14} />
                  ) : (
                    <ChevronDown size={14} />
                  )}
                </span>
              </button>

              {showClosedHistory ? (
                <div className="grid gap-2.5 border-t border-hairline bg-canvas/60 p-3 xl:grid-cols-2">
                  {closedQueueItems.map((item) => (
                    <QueueItemCard
                      key={item.id}
                      item={item}
                      salonSlug={salonSlug}
                      busy={busyApptId === item.id}
                      onAdvanceStatus={handleAdvanceStatus}
                      onOpenAddons={(appt) => setAddonAppt(appt)}
                      onOpenCancel={(appt) => setCancelAppt(appt)}
                    />
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Vibrant Quick Jump Strip (Helps non-tech owners navigate common desk tasks fast) */}
          <div className="grid grid-cols-3 gap-2 pt-0.5">
            <Link
              to={`/admin/${salonSlug}/bookings`}
              className="flex items-center gap-2 rounded-2xl border border-sky-500/30 bg-gradient-to-br from-sky-500/15 via-surface to-surface p-2.5 text-left transition hover:border-sky-500/60"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-600 text-white">
                <CalendarDays size={13} />
              </span>
              <span className="min-w-0 truncate text-[11px] font-extrabold text-ink">
                All Bookings
              </span>
            </Link>

            <Link
              to={`/admin/${salonSlug}/services`}
              className="flex items-center gap-2 rounded-2xl border border-violet-500/30 bg-gradient-to-br from-violet-500/15 via-surface to-surface p-2.5 text-left transition hover:border-violet-500/60"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-600 text-white">
                <Scissors size={13} />
              </span>
              <span className="min-w-0 truncate text-[11px] font-extrabold text-ink">
                {services.length} Services
              </span>
            </Link>

            <Link
              to={`/admin/${salonSlug}/notifications`}
              className="flex items-center gap-2 rounded-2xl border border-rose-500/30 bg-gradient-to-br from-rose-500/15 via-surface to-surface p-2.5 text-left transition hover:border-rose-500/60"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-600 text-white">
                <Bell size={13} />
              </span>
              <span className="min-w-0 truncate text-[11px] font-extrabold text-ink">
                Alerts{totalBadgeCount > 0 ? ` (${totalBadgeCount})` : ''}
              </span>
            </Link>
          </div>
        </div>

        <div
          className={`min-w-0 md:col-span-5 lg:col-span-4 ${
            mobilePane === 'queue' ? 'hidden md:block' : 'block'
          }`}
        >
          <StylistFloorPanel floor={floor} onBookStylist={(id) => openWalkIn(id)} />
        </div>
      </div>

      {/* Modals */}
      <StoreQrModal
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        profile={profile}
      />

      <WalkInModal
        open={walkInOpen}
        onClose={() => setWalkInOpen(false)}
        defaultStylistId={walkInStylistId}
        services={services}
        staff={staff}
        submitting={mutations.walkInMutation.isPending}
        onCreateWalkIn={(payload) => mutations.walkInMutation.mutateAsync(payload)}
      />

      <AddonServicesModal
        appointment={addonAppt}
        onClose={() => setAddonAppt(null)}
        adding={mutations.addAddonMutation.isPending}
        onAddService={(appointmentId, serviceId) =>
          mutations.addAddonMutation.mutateAsync({ appointmentId, serviceId })
        }
      />

      <CancelBookingModal
        appointment={cancelAppt}
        onClose={() => setCancelAppt(null)}
        submitting={mutations.cancelMutation.isPending}
        onConfirmCancel={(payload) => mutations.cancelMutation.mutateAsync(payload)}
      />
    </div>
  );
}
