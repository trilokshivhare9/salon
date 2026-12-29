import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, Info, Loader2, RefreshCw } from 'lucide-react';
import { useAuth } from '@/features/auth/hooks';
import { useDeskRealtime } from '@/features/desk/hooks/useDeskRealtime';
import type { DeskNextStatus } from '@/features/desk/utils/appointment-actions';
import type { BookingRecord, BookingsViewMode } from '@/features/bookings/types';
import { useBookingsData } from '@/features/bookings/hooks/useBookingsData';
import { useBookingsMutations } from '@/features/bookings/hooks/useBookingsMutations';
import { isTerminalAppointmentStatus } from '@/config/booking-enums';
import {
  filterBookings,
  getNeedsActionBadgeSummary,
  matchesBookingStatusBucket,
  summarizeUpcomingBookings,
} from '@/features/bookings/utils/booking-filters';
import { resolveBookingDateRange } from '@/features/bookings/utils/date-presets';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { BookingAgendaCard } from '@/features/bookings/components/BookingAgendaCard';
import { BookingGuideModal } from '@/features/bookings/components/BookingGuideModal';
import {
  BookingsFilterHeader,
  type BookingsTimeScope,
} from '@/features/bookings/components/BookingsFilterHeader';
import { RescheduleModal } from '@/features/bookings/components/RescheduleModal';
import { StylistScheduleGrid } from '@/features/bookings/components/StylistScheduleGrid';
import { getLocalIsoDate } from '@/lib/utils/date-time';

export function BookingsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  useDeskRealtime(user?.salonId);

  const [scope, setScope] = useState<BookingsTimeScope>('today');
  const [selectedDate, setSelectedDate] = useState(() => getLocalIsoDate());
  const [searchQuery, setSearchQuery] = useState('');
  const [stylistId, setStylistId] = useState('');
  const [statusBucket, setStatusBucket] = useState('ALL');
  const [viewMode, setViewMode] = useState<BookingsViewMode>('agenda');

  const [rescheduleTarget, setRescheduleTarget] = useState<BookingRecord | null>(null);
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [sortTickMs, setSortTickMs] = useState(() => Date.now());
  const userTouchedScopeRef = useRef(false);
  const autoPickedScopeRef = useRef(false);

  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') {
        setSortTickMs(Date.now());
      }
    }, 15_000);
    return () => clearInterval(id);
  }, []);

  const todayIso = getLocalIsoDate();

  const range = useMemo(() => {
    if (scope === 'today') {
      return { startDate: todayIso, endDate: todayIso };
    }
    if (scope === 'upcoming') {
      return resolveBookingDateRange('upcoming30d', todayIso, todayIso);
    }
    const picked = selectedDate || todayIso;
    return { startDate: picked, endDate: picked };
  }, [scope, selectedDate, todayIso]);

  const isSingleDayRange = range.startDate === range.endDate;

  const { appointmentsQuery, upcomingQuery, staffQuery } = useBookingsData({
    startDate: range.startDate,
    endDate: range.endDate,
  });
  const mutations = useBookingsMutations();

  const staff = useMemo(() => staffQuery.data ?? [], [staffQuery.data]);
  const liveBookings = useMemo(
    () => appointmentsQuery.data ?? [],
    [appointmentsQuery.data],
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
        stylistId,
        sortTickMs,
      ),
    [upcomingPool, todayIso, stylistId, sortTickMs],
  );

  // If Today has 0 bookings on initial load and Upcoming has future bookings, open Upcoming automatically once
  useEffect(() => {
    if (
      userTouchedScopeRef.current ||
      autoPickedScopeRef.current ||
      appointmentsQuery.isLoading ||
      upcomingQuery.isLoading
    ) {
      return;
    }
    if (
      scope === 'today' &&
      upcomingSummary.todayCount === 0 &&
      upcomingSummary.totalActive > 0
    ) {
      autoPickedScopeRef.current = true;
      setScope('upcoming');
      setViewMode('agenda');
    }
  }, [
    scope,
    appointmentsQuery.isLoading,
    upcomingQuery.isLoading,
    upcomingSummary.todayCount,
    upcomingSummary.totalActive,
  ]);

  // Upcoming shows strictly future appointments (after Today) so Today visits never repeat here
  const scopePoolBookings = useMemo(() => {
    if (scope !== 'upcoming') return liveBookings;
    return liveBookings.filter((b) => {
      const dt = new Date(b.startAt);
      const localIso = Number.isNaN(dt.getTime())
        ? String(b.startAt).slice(0, 10)
        : getLocalIsoDate(dt);
      return localIso > todayIso;
    });
  }, [scope, liveBookings, todayIso]);

  // Inside the Upcoming scope's "All" tab, keep focus on active upcoming visits (exclude cancelled/completed clutter)
  const scopedBookings = useMemo(() => {
    if (scope === 'upcoming' && statusBucket === 'ALL') {
      return scopePoolBookings.filter((b) => !isTerminalAppointmentStatus(b.status));
    }
    return scopePoolBookings;
  }, [scope, statusBucket, scopePoolBookings]);

  const filteredBookings = useMemo(
    () =>
      filterBookings(scopedBookings, {
        searchQuery,
        statusBucket,
        stylistId,
        nowMs: sortTickMs,
      }),
    [scopedBookings, searchQuery, statusBucket, stylistId, sortTickMs],
  );

  const needsActionSummary = useMemo(
    () =>
      getNeedsActionBadgeSummary(
        stylistId
          ? scopePoolBookings.filter((b) => b.stylist?.id === stylistId)
          : scopePoolBookings,
        sortTickMs,
      ),
    [scopePoolBookings, stylistId, sortTickMs],
  );

  const bookedCountInView = useMemo(
    () =>
      scopePoolBookings.filter(
        (b) =>
          (!stylistId || b.stylist?.id === stylistId) &&
          matchesBookingStatusBucket(b.status, 'UPCOMING'),
      ).length,
    [scopePoolBookings, stylistId],
  );

  if (!user?.salon) return null;
  const salonSlug = user.salon.slug;

  const activeScopeTag =
    scope === 'today'
      ? 'Today'
      : scope === 'upcoming'
        ? 'Upcoming'
        : selectedDate === todayIso
          ? 'Today'
          : new Date(`${selectedDate}T00:00:00`).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
            });

  const handleScopeChange = (nextScope: BookingsTimeScope) => {
    userTouchedScopeRef.current = true;
    setScope(nextScope);
    if (nextScope === 'upcoming') {
      setViewMode('agenda');
      if (statusBucket === 'COMPLETED' || statusBucket === 'CANCELLED') {
        setStatusBucket('ALL');
      }
    } else if (nextScope === 'date' && !selectedDate) {
      setSelectedDate(todayIso);
    }
  };

  const handleOpenDetail = (booking: BookingRecord) => {
    navigate(`/admin/${salonSlug}/bookings/${booking.id}`, {
      state: { booking },
    });
  };

  const handleAdvanceStatus = async (
    id: string,
    nextStatus: DeskNextStatus,
    reason?: string,
  ) => {
    setBusyBookingId(id);
    try {
      await mutations.statusMutation.mutateAsync({ id, nextStatus, reason });
    } finally {
      setBusyBookingId(null);
    }
  };

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="truncate text-lg font-extrabold tracking-tight text-ink sm:text-2xl">
            Appointments
          </h1>
          <span
            className={`inline-flex shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-extrabold tabular-nums ${
              scope === 'upcoming'
                ? 'border-amber-400/60 bg-amber-500/14 text-amber-900 dark:border-amber-400/40 dark:bg-amber-500/18 dark:text-amber-200'
                : 'border-emerald-500/45 bg-emerald-500/12 text-emerald-800 dark:border-emerald-400/40 dark:bg-emerald-500/18 dark:text-emerald-200'
            }`}
          >
            {filteredBookings.length} • {activeScopeTag}
          </span>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => setGuideOpen(true)}
          aria-label="Booking stages and alerts guide"
          title="Understand each booking status & timer"
          className="shrink-0 border-sky-500/35 bg-sky-500/10 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
        >
          <Info size={14} />
          <span className="hidden sm:inline">Booking Guide</span>
        </Button>
      </div>

      <BookingsFilterHeader
        scope={scope}
        onScopeChange={handleScopeChange}
        selectedDate={selectedDate}
        onSelectedDateChange={(nextDate) => {
          userTouchedScopeRef.current = true;
          setSelectedDate(nextDate || todayIso);
          setScope('date');
        }}
        todayCount={upcomingSummary.todayCount}
        upcomingCount={upcomingSummary.totalActive}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        stylistId={stylistId}
        onStylistChange={setStylistId}
        statusBucket={statusBucket}
        onStatusBucketChange={setStatusBucket}
        viewMode={isSingleDayRange ? viewMode : 'agenda'}
        onViewModeChange={setViewMode}
        isSingleDayRange={isSingleDayRange}
        staff={staff}
        needsActionSummary={needsActionSummary}
        bookedCountInView={bookedCountInView}
      />

      {appointmentsQuery.isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-hairline bg-surface py-12 text-xs font-semibold text-ink-muted">
          <Loader2 size={18} className="animate-spin text-brand" />
          Loading live appointments...
        </div>
      ) : appointmentsQuery.isError ? (
        <EmptyState
          icon={CalendarDays}
          title="Unable to load appointments"
          description={
            appointmentsQuery.error instanceof Error
              ? appointmentsQuery.error.message
              : 'Please try refreshing.'
          }
          action={
            <Button
              size="sm"
              variant="secondary"
              onClick={() => appointmentsQuery.refetch()}
            >
              <RefreshCw size={14} /> Retry
            </Button>
          }
        />
      ) : filteredBookings.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No appointments match this view"
          description={
            scope === 'today' && upcomingSummary.totalActive > 0
              ? `Nothing booked today — switch to Upcoming to view ${upcomingSummary.totalActive} scheduled appointment${upcomingSummary.totalActive === 1 ? '' : 's'}.`
              : 'Try switching time scope, stylist, or status filter.'
          }
          action={
            scope === 'today' && upcomingSummary.totalActive > 0 ? (
              <Button
                size="sm"
                onClick={() => handleScopeChange('upcoming')}
              >
                <CalendarDays size={14} /> View {upcomingSummary.totalActive}{' '}
                Upcoming
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          {isSingleDayRange && viewMode === 'grid' ? (
            <div className="hidden md:block">
              <StylistScheduleGrid
                dateLabel={range.startDate}
                staff={staff}
                bookings={filteredBookings}
                onSelectBooking={handleOpenDetail}
              />
            </div>
          ) : null}

          <div
            className={
              isSingleDayRange && viewMode === 'grid'
                ? 'grid grid-cols-1 gap-2.5 md:hidden'
                : 'grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3'
            }
          >
            {filteredBookings.map((booking) => (
              <BookingAgendaCard
                key={booking.id}
                booking={booking}
                busy={busyBookingId === booking.id}
                onOpenDetail={handleOpenDetail}
                onOpenReschedule={(b) => setRescheduleTarget(b)}
                onAdvanceStatus={handleAdvanceStatus}
                onAcceptQuick={(id) =>
                  void mutations.acceptQuickMutation.mutateAsync(id)
                }
                onDeclineQuick={(id) =>
                  void mutations.declineQuickMutation.mutateAsync({ id })
                }
              />
            ))}
          </div>
        </>
      )}

      <BookingGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
      />

      <RescheduleModal
        booking={rescheduleTarget}
        salonSlug={salonSlug}
        staff={staff}
        submitting={mutations.proposeRescheduleMutation.isPending}
        onClose={() => setRescheduleTarget(null)}
        onReschedule={(payload) =>
          mutations.proposeRescheduleMutation.mutateAsync(payload)
        }
      />
    </div>
  );
}
