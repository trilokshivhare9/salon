import { useState } from 'react';
import { ChevronDown, LayoutGrid, List, Search, SlidersHorizontal } from 'lucide-react';
import type { StaffMember } from '@/features/desk/types';
import type { BookingDatePreset, BookingsViewMode } from '@/features/bookings/types';
import { getLocalIsoDate } from '@/lib/utils/date-time';
import { BOOKING_DATE_PRESETS } from '@/features/bookings/utils/date-presets';
import {
  BOOKING_STATUS_FILTERS,
  type NeedsActionBadgeSummary,
} from '@/features/bookings/utils/booking-filters';

interface BookingsFilterHeaderProps {
  datePreset: BookingDatePreset;
  onDatePresetChange: (preset: BookingDatePreset) => void;
  selectedDate: string;
  customEnd: string;
  onSelectedDateChange: (date: string) => void;
  onCustomEndChange: (date: string) => void;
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
}

export function BookingsFilterHeader({
  datePreset,
  onDatePresetChange,
  selectedDate,
  customEnd,
  onSelectedDateChange,
  onCustomEndChange,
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
}: BookingsFilterHeaderProps) {
  const [mobileExtraOpen, setMobileExtraOpen] = useState(false);

  const extraFilterCount =
    (datePreset !== 'day' ? 1 : 0) + (stylistId ? 1 : 0);

  return (
    <div className="space-y-2 rounded-2xl border border-hairline bg-surface p-2.5 shadow-sm sm:p-3.5">
      {/* Row 1: Mobile = Search + Date + Filter Toggle | Desktop = Search + Date + Preset + Stylist + View */}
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

        {/* Direct Date Picker right in front (defaults to Today) */}
        <input
          type="date"
          aria-label="Select appointment date"
          value={selectedDate}
          onChange={(e) => {
            onSelectedDateChange(e.target.value);
            if (datePreset !== 'custom') {
              onDatePresetChange('day');
            }
          }}
          className="h-9 w-[124px] shrink-0 rounded-xl border border-mintborder bg-tint/50 px-2 text-[11.5px] font-bold text-ink outline-none focus:border-brand md:h-10 md:w-[144px] md:px-2.5 md:text-xs"
        />

        {/* Mobile Filter Pop-Open Button (hides Preset & Stylist dropdowns until tapped) */}
        <button
          type="button"
          onClick={() => setMobileExtraOpen((v) => !v)}
          aria-expanded={mobileExtraOpen}
          aria-label="Toggle range and stylist filters"
          className={`inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border px-2.5 text-xs font-bold transition md:hidden ${
            mobileExtraOpen || extraFilterCount > 0
              ? 'border-mintborder bg-tint text-brand-text'
              : 'border-hairline bg-canvas text-ink-secondary'
          }`}
        >
          <SlidersHorizontal size={13} />
          {extraFilterCount > 0 ? (
            <span className="rounded-full bg-brand px-1.5 text-[10px] text-white">
              {extraFilterCount}
            </span>
          ) : null}
        </button>

        {/* Desktop Inline Range + Stylist + View Switcher */}
        <div className="hidden md:flex md:shrink-0 md:items-center md:gap-2">
          <div className="relative">
            <select
              aria-label="Select date range preset"
              value={datePreset}
              onChange={(e) => onDatePresetChange(e.target.value as BookingDatePreset)}
              className="h-10 w-[140px] appearance-none rounded-xl border border-hairline bg-canvas pl-3 pr-7 text-xs font-semibold text-ink outline-none focus:border-brand"
            >
              {BOOKING_DATE_PRESETS.map((preset) => (
                <option key={preset.value} value={preset.value}>
                  {preset.value === 'day' && selectedDate === getLocalIsoDate()
                    ? 'Today'
                    : preset.label}
                </option>
              ))}
            </select>
            <ChevronDown
              size={14}
              className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted"
            />
          </div>

          <div className="relative">
            <select
              aria-label="Filter by stylist"
              value={stylistId}
              onChange={(e) => onStylistChange(e.target.value)}
              className="h-10 w-[150px] appearance-none rounded-xl border border-hairline bg-canvas pl-3 pr-7 text-xs font-semibold text-ink outline-none focus:border-brand"
            >
              <option value="">All Stylists</option>
              {staff.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name}
                </option>
              ))}
            </select>
            <ChevronDown
              size={14}
              className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted"
            />
          </div>

          <div className="inline-flex rounded-xl border border-hairline bg-canvas p-0.5 text-xs font-bold">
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
                  : 'Pick a single day to view stylist grid'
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
      </div>

      {/* Collapsible Mobile Secondary Tray (Range Preset + Stylist) */}
      {mobileExtraOpen ? (
        <div className="grid grid-cols-2 gap-2 border-t border-hairline/70 pt-2 md:hidden">
          <div className="relative min-w-0">
            <select
              aria-label="Mobile date range preset"
              value={datePreset}
              onChange={(e) => onDatePresetChange(e.target.value as BookingDatePreset)}
              className="h-9 w-full appearance-none rounded-xl border border-hairline bg-canvas pl-3 pr-7 text-xs font-semibold text-ink outline-none focus:border-brand"
            >
              {BOOKING_DATE_PRESETS.map((preset) => (
                <option key={preset.value} value={preset.value}>
                  {preset.value === 'day' && selectedDate === getLocalIsoDate()
                    ? 'Today'
                    : preset.label}
                </option>
              ))}
            </select>
            <ChevronDown
              size={14}
              className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted"
            />
          </div>

          <div className="relative min-w-0">
            <select
              aria-label="Mobile filter by stylist"
              value={stylistId}
              onChange={(e) => onStylistChange(e.target.value)}
              className="h-9 w-full appearance-none rounded-xl border border-hairline bg-canvas pl-3 pr-7 text-xs font-semibold text-ink outline-none focus:border-brand"
            >
              <option value="">All Stylists</option>
              {staff.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name}
                </option>
              ))}
            </select>
            <ChevronDown
              size={14}
              className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted"
            />
          </div>
        </div>
      ) : null}

      {/* Optional End Date when Custom Range selected */}
      {datePreset === 'custom' ? (
        <div className="flex items-center gap-2 rounded-xl border border-hairline bg-canvas px-3 py-1.5 text-xs sm:max-w-xs">
          <span className="shrink-0 font-bold text-ink-muted">End Date:</span>
          <input
            type="date"
            aria-label="Custom end date"
            value={customEnd}
            min={selectedDate}
            onChange={(e) => onCustomEndChange(e.target.value)}
            className="h-8 flex-1 rounded-lg border border-hairline bg-surface px-2 text-xs font-bold text-ink outline-none focus:border-brand"
          />
        </div>
      ) : null}

      {/* Slim Single-Line Status Pills */}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto py-0.5">
        {BOOKING_STATUS_FILTERS.map((tab) => {
          const active = statusBucket === tab.key;
          const isNeedsAction = tab.key === 'PENDING_ACTION';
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
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
