import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, Info, Loader2, RefreshCw } from 'lucide-react';
import { useAuth } from '@/features/auth/hooks';
import { useDeskRealtime } from '@/features/desk/hooks/useDeskRealtime';
import type { DeskNextStatus } from '@/features/desk/utils/appointment-actions';
import type {
  BookingDatePreset,
  BookingRecord,
  BookingsViewMode,
} from '@/features/bookings/types';
import { useBookingsData } from '@/features/bookings/hooks/useBookingsData';
import { useBookingsMutations } from '@/features/bookings/hooks/useBookingsMutations';
import {
  filterBookings,
  getNeedsActionBadgeSummary,
} from '@/features/bookings/utils/booking-filters';
import {
  formatActiveRangeTag,
  resolveBookingDateRange,
} from '@/features/bookings/utils/date-presets';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { BookingAgendaCard } from '@/features/bookings/components/BookingAgendaCard';
import { BookingGuideModal } from '@/features/bookings/components/BookingGuideModal';
import { BookingsFilterHeader } from '@/features/bookings/components/BookingsFilterHeader';
import { RescheduleModal } from '@/features/bookings/components/RescheduleModal';
import { StylistScheduleGrid } from '@/features/bookings/components/StylistScheduleGrid';
import { getLocalIsoDate } from '@/lib/utils/date-time';

export function BookingsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  useDeskRealtime(user?.salonId);

  const [datePreset, setDatePreset] = useState<BookingDatePreset>('day');
  const [selectedDate, setSelectedDate] = useState(() => getLocalIsoDate());
  const [customEnd, setCustomEnd] = useState(() => getLocalIsoDate());
  const [searchQuery, setSearchQuery] = useState('');
  const [stylistId, setStylistId] = useState('');
  const [statusBucket, setStatusBucket] = useState('ALL');
  const [viewMode, setViewMode] = useState<BookingsViewMode>('agenda');

  const [rescheduleTarget, setRescheduleTarget] = useState<BookingRecord | null>(null);
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [sortTickMs, setSortTickMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') {
        setSortTickMs(Date.now());
      }
    }, 15_000);
    return () => clearInterval(id);
  }, []);

  const range = useMemo(
    () => resolveBookingDateRange(datePreset, selectedDate, customEnd),
    [datePreset, selectedDate, customEnd],
  );
  const isSingleDayRange = range.startDate === range.endDate;

  const { appointmentsQuery, staffQuery } = useBookingsData({
    startDate: range.startDate,
    endDate: range.endDate,
  });
  const mutations = useBookingsMutations();

  const staff = useMemo(() => staffQuery.data ?? [], [staffQuery.data]);
  const liveBookings = useMemo(
    () => appointmentsQuery.data ?? [],
    [appointmentsQuery.data],
  );

  const needsActionSummary = useMemo(
    () =>
      getNeedsActionBadgeSummary(
        stylistId
          ? liveBookings.filter((b) => b.stylist?.id === stylistId)
          : liveBookings,
        sortTickMs,
      ),
    [liveBookings, stylistId, sortTickMs],
  );

  const filteredBookings = useMemo(
    () =>
      filterBookings(liveBookings, {
        searchQuery,
        statusBucket,
        stylistId,
        nowMs: sortTickMs,
      }),
    [liveBookings, searchQuery, statusBucket, stylistId, sortTickMs],
  );

  if (!user?.salon) return null;
  const salonSlug = user.salon.slug;
  const activeRangeTag = formatActiveRangeTag(datePreset, selectedDate, customEnd);
  const todayIso = getLocalIsoDate();
  const isShowingToday = datePreset === 'day' && selectedDate === todayIso;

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
          <span className="inline-flex shrink-0 whitespace-nowrap rounded-full border border-mintborder bg-tint px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-brand-text">
            {liveBookings.length} • {activeRangeTag}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {!isShowingToday ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setDatePreset('day');
                setSelectedDate(todayIso);
                setCustomEnd(todayIso);
              }}
              className="border-mintborder bg-tint text-brand-text"
            >
              Today
            </Button>
          ) : null}

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setGuideOpen(true)}
            aria-label="Booking stages and alerts guide"
            title="Understand each booking status & timer"
            className="border-sky-500/35 bg-sky-500/10 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
          >
            <Info size={14} />
            <span className="hidden sm:inline">Booking Guide</span>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            loading={appointmentsQuery.isFetching}
            onClick={() => appointmentsQuery.refetch()}
            aria-label="Refresh appointments"
            className="shrink-0"
          >
            <RefreshCw size={14} />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
        </div>
      </div>

      <BookingsFilterHeader
        datePreset={datePreset}
        onDatePresetChange={(preset) => {
          setDatePreset(preset);
          if (preset === 'day') {
            setSelectedDate((prev) => prev || getLocalIsoDate());
          } else if (preset !== 'tomorrow' && preset !== 'custom') {
            setViewMode('agenda');
          }
        }}
        selectedDate={selectedDate}
        customEnd={customEnd}
        onSelectedDateChange={(nextDate) => {
          setSelectedDate(nextDate);
          if (customEnd < nextDate) setCustomEnd(nextDate);
        }}
        onCustomEndChange={setCustomEnd}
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
          description="Try switching date, stylist, or status filter."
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
                ? 'grid grid-cols-1 gap-3 md:hidden'
                : 'grid grid-cols-1 gap-3 lg:grid-cols-2'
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
        submitting={
          mutations.instantRescheduleMutation.isPending ||
          mutations.proposeRescheduleMutation.isPending
        }
        onClose={() => setRescheduleTarget(null)}
        onInstantReschedule={(payload) =>
          mutations.instantRescheduleMutation.mutateAsync(payload)
        }
        onProposeWhatsApp={(payload) =>
          mutations.proposeRescheduleMutation.mutateAsync(payload)
        }
      />
    </div>
  );
}
