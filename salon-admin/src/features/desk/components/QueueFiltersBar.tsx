import { CalendarDays, ChevronDown } from 'lucide-react';
import type { StaffMember } from '@/features/desk/types';
import { getLocalIsoDate } from '@/lib/utils/date-time';
import type { BookingsTimeScope } from '@/features/bookings/components/BookingsFilterHeader';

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
    label: 'Booked',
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

export interface QueueFiltersBarProps {
  scope: BookingsTimeScope;
  onScopeChange: (nextScope: BookingsTimeScope) => void;
  date: string;
  onDateChange: (nextDate: string) => void;
  todayCount: number;
  upcomingCount: number;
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
  scope,
  onScopeChange,
  date,
  onDateChange,
  todayCount,
  upcomingCount,
  statusFilter,
  onStatusChange,
  stylistId,
  onStylistChange,
  staff,
}: QueueFiltersBarProps) {
  const todayIso = getLocalIsoDate();
  const compactDateLabel = formatCompactDateLabel(date, todayIso);
  const activeMeta =
    QUEUE_STATUS_FILTERS.find((f) => f.key === statusFilter) ??
    QUEUE_STATUS_FILTERS[0];

  return (
    <>
      {/* Mobile 2-Row Compact Filter Bar (Today · Upcoming · Pick Date + Status/Staff) */}
      <div className="space-y-1.5 rounded-2xl border border-hairline bg-surface p-2 shadow-2xs sm:hidden">
        <div
          role="tablist"
          aria-label="Chair queue time scope"
          className="grid h-9 grid-cols-3 items-center gap-1 rounded-xl border border-hairline bg-canvas p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={scope === 'today'}
            onClick={() => onScopeChange('today')}
            className={`flex h-full items-center justify-center gap-1 rounded-[9px] border px-1.5 text-[11px] font-bold transition ${
              scope === 'today'
                ? 'border-emerald-500/45 bg-emerald-500/14 text-emerald-800 shadow-2xs dark:border-emerald-400/40 dark:bg-emerald-500/18 dark:text-emerald-200'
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
            className={`flex h-full items-center justify-center gap-1 rounded-[9px] border px-1.5 text-[11px] font-bold transition ${
              scope === 'upcoming'
                ? 'border-amber-400/60 bg-amber-500/16 text-amber-900 shadow-2xs dark:border-amber-400/45 dark:bg-amber-500/18 dark:text-amber-200'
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

          <div
            className={`relative flex h-full cursor-pointer items-center justify-center gap-1 rounded-[9px] border px-1.5 text-[11px] font-bold transition ${
              scope === 'date'
                ? 'border-hairline bg-surface text-ink shadow-2xs'
                : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            <CalendarDays size={11.5} className="shrink-0 text-brand" />
            <span className="truncate">
              {scope === 'date' ? compactDateLabel : 'Pick Date'}
            </span>
            <input
              aria-label="Pick queue date"
              type="date"
              value={date}
              onClick={() => onScopeChange('date')}
              onChange={(e) => {
                if (e.target.value) {
                  onDateChange(e.target.value);
                  onScopeChange('date');
                }
              }}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-1.5">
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
        </div>
      </div>

      {/* Tablet & Desktop Full Filter Bar */}
      <div className="hidden min-w-0 w-full space-y-2.5 overflow-hidden rounded-2xl border border-hairline bg-surface p-3 shadow-2xs sm:block">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Chair queue time scope"
            className="grid h-9 min-w-[280px] flex-1 grid-cols-3 items-center gap-1 rounded-xl border border-hairline bg-canvas p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'today'}
              onClick={() => onScopeChange('today')}
              className={`flex h-full items-center justify-center gap-1.5 rounded-[10px] border px-2 text-xs font-bold transition ${
                scope === 'today'
                  ? 'border-emerald-500/45 bg-emerald-500/14 text-emerald-800 shadow-2xs dark:border-emerald-400/40 dark:bg-emerald-500/18 dark:text-emerald-200'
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
                  ? 'border-amber-400/60 bg-amber-500/16 text-amber-900 shadow-2xs dark:border-amber-400/45 dark:bg-amber-500/18 dark:text-amber-200'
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
                  ? 'border-hairline bg-surface text-ink shadow-2xs'
                  : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              <CalendarDays size={13} className="shrink-0 text-brand" />
              <span className="truncate">
                {scope === 'date' ? compactDateLabel : 'Pick Date'}
              </span>
            </button>
          </div>

          {scope === 'date' ? (
            <input
              aria-label="Queue date"
              type="date"
              value={date}
              onChange={(e) => onDateChange(e.target.value)}
              className="h-9 w-[138px] shrink-0 rounded-xl border border-mintborder bg-tint/50 px-2.5 text-xs font-bold tabular-nums text-ink outline-none focus:border-brand"
            />
          ) : null}

          <div className="relative w-[176px] min-w-0 shrink-0">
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
