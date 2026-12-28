import {
  CalendarDays,
  ChevronDown,
  LayoutGrid,
  List,
  Search,
} from 'lucide-react';
import type { StaffMember } from '@/features/desk/types';
import type { BookingsViewMode } from '@/features/bookings/types';
import {
  BOOKING_STATUS_FILTERS,
  type NeedsActionBadgeSummary,
} from '@/features/bookings/utils/booking-filters';

export type BookingsTimeScope = 'today' | 'upcoming' | 'date';

interface BookingsFilterHeaderProps {
  scope: BookingsTimeScope;
  onScopeChange: (nextScope: BookingsTimeScope) => void;
  selectedDate: string;
  onSelectedDateChange: (date: string) => void;
  todayCount: number;
  upcomingCount: number;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  stylistId: string;
  onStylistChange: (id: string) => void;
  statusBucket: string;
  onStatusBucketChange: (key: string) => void;
  viewMode: BookingsViewMode;
  onViewModeChange: (mode: BookingsViewMode) => void;
  isSingleDayRange: boolean;
  staff: StaffMember[];
  needsActionSummary?: NeedsActionBadgeSummary;
  bookedCountInView?: number;
}

/**
 * Clean 2-section Bookings filter header:
 * 1) Time scope tabs (Today / Upcoming / Pick Date) + Search + Stylist
 * 2) Clear status pills (All / Needs Action / Booked / In Chair / Completed / Cancelled)
 */
export function BookingsFilterHeader({
  scope,
  onScopeChange,
  selectedDate,
  onSelectedDateChange,
  todayCount,
  upcomingCount,
  searchQuery,
  onSearchChange,
  stylistId,
  onStylistChange,
  statusBucket,
  onStatusBucketChange,
  viewMode,
  onViewModeChange,
  isSingleDayRange,
  staff,
  needsActionSummary,
  bookedCountInView = 0,
}: BookingsFilterHeaderProps) {
  const pickedDateLabel = selectedDate
    ? new Date(`${selectedDate}T00:00:00`).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
      })
    : 'Pick Date';

  return (
    <div className="space-y-2 rounded-2xl border border-hairline bg-surface p-2.5 shadow-sm sm:p-3.5">
      {/* Row 1: Simple 3-Way Scope Switch (Today · Upcoming · Pick Date) */}
      <div
        role="tablist"
        aria-label="Appointment time scope"
        className="grid h-9 grid-cols-3 items-center gap-1 rounded-xl border border-hairline bg-canvas p-0.5 sm:h-10"
      >
        <button
          type="button"
          role="tab"
          aria-selected={scope === 'today'}
          onClick={() => onScopeChange('today')}
          className={`flex h-full items-center justify-center gap-1.5 rounded-[10px] border px-2 text-xs font-bold transition ${
            scope === 'today'
              ? 'border-emerald-500/45 bg-emerald-500/14 text-emerald-800 shadow-xs dark:border-emerald-400/40 dark:bg-emerald-500/18 dark:text-emerald-200'
              : 'border-transparent text-ink-muted hover:text-ink'
          }`}
        >
          <span>Today</span>
          <span
            className={`rounded-full px-1.5 py-0 text-[10px] font-extrabold tabular-nums leading-4 ${
              scope === 'today'
                ? 'bg-emerald-600 text-white'
                : todayCount > 0
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-surface/80 text-ink-muted'
            }`}
          >
            {todayCount}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={scope === 'upcoming'}
          onClick={() => onScopeChange('upcoming')}
          className={`flex h-full items-center justify-center gap-1.5 rounded-[10px] border px-2 text-xs font-bold transition ${
            scope === 'upcoming'
              ? 'border-amber-400/60 bg-amber-500/16 text-amber-900 shadow-xs dark:border-amber-400/45 dark:bg-amber-500/18 dark:text-amber-200'
              : 'border-transparent text-ink-muted hover:text-ink'
          }`}
        >
          <span>Upcoming</span>
          <span
            className={`rounded-full px-1.5 py-0 text-[10px] font-extrabold tabular-nums leading-4 ${
              scope === 'upcoming'
                ? 'bg-amber-500 text-white'
                : upcomingCount > 0
                  ? 'bg-amber-500/18 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200'
                  : 'bg-surface/80 text-ink-muted'
            }`}
          >
            {upcomingCount}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={scope === 'date'}
          onClick={() => onScopeChange('date')}
          className={`flex h-full items-center justify-center gap-1 rounded-[10px] border px-2 text-xs font-bold transition ${
            scope === 'date'
              ? 'border-hairline bg-surface text-ink shadow-xs'
              : 'border-transparent text-ink-muted hover:text-ink'
          }`}
        >
          <CalendarDays size={13} className="shrink-0 text-brand" />
          <span className="truncate">
            {scope === 'date' ? pickedDateLabel : 'Pick Date'}
          </span>
        </button>
      </div>

      {/* Row 2: Search + Optional Date Picker (Only in Pick Date Mode) + Stylist + View Toggle */}
      <div className="flex flex-wrap items-center gap-1.5 md:flex-nowrap md:gap-2">
        <div className="relative min-w-0 flex-1">
          <Search
            size={14}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted"
          />
          <input
            type="search"
            aria-label="Search appointments"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search client, phone..."
            className="h-9 w-full rounded-xl border border-hairline bg-canvas pl-8 pr-2 text-xs font-medium text-ink outline-none focus:border-brand md:h-10"
          />
        </div>

        {scope === 'date' ? (
          <input
            type="date"
            aria-label="Select appointment date"
            value={selectedDate}
            onChange={(e) => onSelectedDateChange(e.target.value)}
            className="h-9 w-[124px] shrink-0 rounded-xl border border-mintborder bg-tint/50 px-2 text-[11.5px] font-bold tabular-nums text-ink outline-none focus:border-brand md:h-10 md:w-[144px] md:px-2.5 md:text-xs"
          />
        ) : null}

        <div className="relative shrink-0">
          <select
            aria-label="Filter by stylist"
            value={stylistId}
            onChange={(e) => onStylistChange(e.target.value)}
            className="h-9 w-[116px] appearance-none rounded-xl border border-hairline bg-canvas pl-2.5 pr-6 text-[11.5px] font-semibold text-ink outline-none focus:border-brand md:h-10 md:w-[150px] md:pl-3 md:pr-7 md:text-xs"
          >
            <option value="">All Stylists</option>
            {staff.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name}
              </option>
            ))}
          </select>
          <ChevronDown
            size={13}
            className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted md:right-2.5"
          />
        </div>

        <div className="hidden rounded-xl border border-hairline bg-canvas p-0.5 text-xs font-bold md:inline-flex">
          <button
            type="button"
            onClick={() => onViewModeChange('agenda')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 transition ${
              viewMode === 'agenda'
                ? 'bg-brand text-white shadow-sm'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            <List size={13} /> List
          </button>
          <button
            type="button"
            disabled={!isSingleDayRange}
            title={
              isSingleDayRange
                ? 'Compare stylist columns side-by-side'
                : 'Switch to Today or Pick Date to view stylist grid'
            }
            onClick={() => onViewModeChange('grid')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 transition disabled:cursor-not-allowed disabled:opacity-45 ${
              viewMode === 'grid' && isSingleDayRange
                ? 'bg-brand text-white shadow-sm'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            <LayoutGrid size={13} /> Grid
          </button>
        </div>
      </div>

      {/* Row 3: Clear Status Pills */}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto py-0.5">
        {BOOKING_STATUS_FILTERS.map((tab) => {
          const active = statusBucket === tab.key;
          const isNeedsAction = tab.key === 'PENDING_ACTION';
          const isBookedTab = tab.key === 'UPCOMING';
          const pendingTotal = isNeedsAction ? needsActionSummary?.total ?? 0 : 0;
          const urgentCount = isNeedsAction ? needsActionSummary?.urgentCount ?? 0 : 0;
          const hasPending = isNeedsAction && pendingTotal > 0;
          const hasUrgent = isNeedsAction && urgentCount > 0;

          let pillClass =
            'border-hairline bg-canvas text-ink-muted hover:text-ink';
          if (hasUrgent) {
            pillClass = active
              ? 'border-red-500 bg-red-500/15 text-red-700 ring-1 ring-red-500/30 shadow-sm dark:text-red-300'
              : 'border-red-500/45 bg-red-500/[0.08] text-red-700 hover:bg-red-500/15 dark:text-red-300';
          } else if (hasPending) {
            pillClass = active
              ? 'border-amber-500 bg-amber-500/15 text-amber-800 ring-1 ring-amber-500/30 shadow-sm dark:text-amber-300'
              : 'border-amber-500/45 bg-amber-500/[0.08] text-amber-800 hover:bg-amber-500/15 dark:text-amber-300';
          } else if (active) {
            pillClass = 'border-mintborder bg-tint text-brand-text shadow-sm';
          }

          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => onStatusBucketChange(tab.key)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition sm:rounded-xl sm:px-3 sm:py-1.5 sm:text-xs ${pillClass}`}
            >
              {hasPending ? (
                <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                  <span
                    className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                      hasUrgent ? 'bg-red-500' : 'bg-amber-500'
                    }`}
                  />
                  <span
                    className={`relative inline-flex h-2 w-2 rounded-full ${
                      hasUrgent ? 'bg-red-600' : 'bg-amber-500'
                    }`}
                  />
                </span>
              ) : null}

              <span>{tab.label}</span>

              {hasPending ? (
                <span
                  className={`inline-flex min-w-[16px] items-center justify-center rounded-full px-1 py-0 text-[10px] font-extrabold tabular-nums leading-4 ${
                    hasUrgent
                      ? 'bg-red-600 text-white'
                      : 'bg-amber-500 text-white'
                  }`}
                >
                  {pendingTotal}
                </span>
              ) : isBookedTab && bookedCountInView > 0 ? (
                <span
                  className={`inline-flex min-w-[16px] items-center justify-center rounded-full px-1.5 py-0 text-[10px] font-extrabold tabular-nums leading-4 ${
                    active
                      ? 'bg-brand text-white'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {bookedCountInView}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
