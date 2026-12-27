import { CalendarDays, ChevronDown, RotateCcw } from 'lucide-react';
import type { StaffMember } from '@/features/desk/types';
import { getLocalIsoDate } from '@/lib/utils/date-time';

export const QUEUE_STATUS_FILTERS = [
  {
    key: 'ALL',
    label: 'Active',
    activeClass: 'border-brand bg-brand text-white',
    pillClass: 'border-brand/40 bg-tint text-brand-text',
  },
  {
    key: 'IN_CHAIR',
    label: 'In Chair',
    activeClass: 'border-violet-600 bg-violet-600 text-white',
    pillClass:
      'border-violet-500/40 bg-violet-500/12 text-violet-700 dark:text-violet-300',
  },
  {
    key: 'CHECKED_IN',
    label: 'Arrived',
    activeClass: 'border-sky-600 bg-sky-600 text-white',
    pillClass:
      'border-sky-500/40 bg-sky-500/12 text-sky-700 dark:text-sky-300',
  },
  {
    key: 'CONFIRMED',
    label: 'Upcoming',
    activeClass: 'border-emerald-600 bg-emerald-600 text-white',
    pillClass:
      'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  },
  {
    key: 'COMPLETED',
    label: 'Done',
    activeClass: 'border-slate-700 bg-slate-700 text-white dark:bg-slate-600',
    pillClass: 'border-slate-500/40 bg-slate-500/12 text-ink',
  },
  {
    key: 'CANCELLED',
    label: 'Cancelled',
    activeClass: 'border-rose-600 bg-rose-600 text-white',
    pillClass:
      'border-rose-500/40 bg-rose-500/12 text-rose-700 dark:text-rose-300',
  },
] as const;

interface QueueFiltersBarProps {
  date: string;
  onDateChange: (nextDate: string) => void;
  statusFilter: string;
  onStatusChange: (nextStatus: string) => void;
  stylistId: string;
  onStylistChange: (nextId: string) => void;
  staff: StaffMember[];
}

function formatCompactDateLabel(isoDate: string, todayIso: string): string {
  if (!isoDate || isoDate === todayIso) return 'Today';
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function QueueFiltersBar({
  date,
  onDateChange,
  statusFilter,
  onStatusChange,
  stylistId,
  onStylistChange,
  staff,
}: QueueFiltersBarProps) {
  const todayIso = getLocalIsoDate();
  const isToday = date === todayIso;
  const activeMeta =
    QUEUE_STATUS_FILTERS.find((f) => f.key === statusFilter) ??
    QUEUE_STATUS_FILTERS[0];
  const compactDateLabel = formatCompactDateLabel(date, todayIso);

  return (
    <>
      {/* Mobile Single-Row Compact Filter Bar (~44px total height) */}
      <div className="flex min-w-0 items-center gap-1.5 rounded-2xl border border-hairline bg-surface p-1.5 shadow-2xs sm:hidden">
        {/* Status Dropdown Pill */}
        <div className="relative shrink-0">
          <select
            aria-label="Filter queue by status"
            value={statusFilter}
            onChange={(e) => onStatusChange(e.target.value)}
            className={`h-8 appearance-none rounded-xl border pl-2.5 pr-6 text-[11px] font-extrabold outline-none transition ${activeMeta.pillClass}`}
          >
            {QUEUE_STATUS_FILTERS.map((tab) => (
              <option key={tab.key} value={tab.key}>
                {tab.label}
              </option>
            ))}
          </select>
          <ChevronDown
            size={12}
            className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 opacity-75"
          />
        </div>

        {/* Stylist Dropdown Pill */}
        <div className="relative min-w-0 flex-1">
          <select
            aria-label="Filter by stylist"
            value={stylistId}
            onChange={(e) => onStylistChange(e.target.value)}
            className="h-8 w-full min-w-0 appearance-none truncate rounded-xl border border-hairline bg-canvas pl-2.5 pr-6 text-[11px] font-semibold text-ink outline-none focus:border-brand"
          >
            <option value="">All Staff</option>
            {staff.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name}
              </option>
            ))}
          </select>
          <ChevronDown
            size={12}
            className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted"
          />
        </div>

        {/* Compact Date Tap Pill (Native Picker) */}
        <div className="flex shrink-0 items-center gap-1">
          <div
            className={`relative inline-flex h-8 items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold transition ${
              isToday
                ? 'border-hairline bg-canvas text-ink'
                : 'border-mintborder bg-tint text-brand-text'
            }`}
          >
            <CalendarDays size={12} className="shrink-0 text-brand" />
            <span className="whitespace-nowrap">{compactDateLabel}</span>
            <input
              aria-label="Queue date"
              type="date"
              value={date}
              onChange={(e) => onDateChange(e.target.value)}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </div>

          {!isToday ? (
            <button
              type="button"
              onClick={() => onDateChange(todayIso)}
              title="Back to Today"
              aria-label="Reset date to Today"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-mintborder bg-tint text-brand-text transition hover:bg-brand hover:text-white"
            >
              <RotateCcw size={12} />
            </button>
          ) : null}
        </div>
      </div>

      {/* Tablet & Desktop Full Filter Bar */}
      <div className="hidden min-w-0 w-full space-y-2.5 overflow-hidden rounded-2xl border border-hairline bg-surface p-3 shadow-2xs sm:block">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <input
            aria-label="Queue date"
            type="date"
            value={date}
            onChange={(e) => onDateChange(e.target.value)}
            className="h-9 rounded-xl border border-hairline bg-canvas px-3 text-xs font-bold text-ink outline-none focus:border-brand"
          />

          {!isToday ? (
            <button
              type="button"
              onClick={() => onDateChange(todayIso)}
              className="h-9 shrink-0 rounded-xl border border-mintborder bg-tint px-2.5 text-[11px] font-extrabold text-brand-text transition hover:bg-brand hover:text-white"
            >
              Today
            </button>
          ) : null}

          <div className="relative min-w-0 w-[190px]">
            <select
              aria-label="Filter by stylist"
              value={stylistId}
              onChange={(e) => onStylistChange(e.target.value)}
              className="h-9 w-full min-w-0 appearance-none rounded-xl border border-hairline bg-canvas pl-3 pr-7 text-xs font-semibold text-ink outline-none focus:border-brand"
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

        <div className="flex flex-wrap gap-1.5">
          {QUEUE_STATUS_FILTERS.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onStatusChange(tab.key)}
                className={`inline-flex h-8 items-center justify-center rounded-xl border px-3 text-xs font-bold transition ${
                  active
                    ? `${tab.activeClass} shadow-xs`
                    : 'border-hairline bg-canvas text-ink-secondary hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
