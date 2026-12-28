import {
  AlertTriangle,
  CalendarOff,
  ChevronRight,
  Clock,
  Flame,
  Phone,
  Scissors,
  TrendingUp,
} from 'lucide-react';
import { StatusToggleSwitch } from '@/components/ui/StatusToggleSwitch';
import type {
  SalonDayWorkingHour,
  StylistProfileRecord,
} from '@/features/stylists/types';
import { computeStylistScheduleOverview } from '@/features/stylists/utils/schedule-summary';
import { StylistAvatar } from '@/features/stylists/components/StylistAvatar';

interface StylistRosterCardProps {
  stylist: StylistProfileRecord;
  index: number;
  salonHours: SalonDayWorkingHour[];
  totalSalonServicesCount: number;
  isMostBusy?: boolean;
  busy?: boolean;
  onOpenProfile: (stylist: StylistProfileRecord) => void;
  onApplyLeave: (stylist: StylistProfileRecord) => void;
  onToggleStatus: (stylist: StylistProfileRecord) => void;
}

export function StylistRosterCard({
  stylist,
  index,
  salonHours,
  totalSalonServicesCount,
  isMostBusy = false,
  busy = false,
  onOpenProfile,
  onApplyLeave,
  onToggleStatus,
}: StylistRosterCardProps) {
  const overview = computeStylistScheduleOverview(stylist, salonHours);
  const isActive = stylist.status === 'ACTIVE';
  const missingServices = isActive && stylist.assignedServiceIds.length === 0;
  const bookingsCount = stylist.bookingsCount ?? 0;

  const opUpper = String(stylist.operationalStatus || '').toUpperCase();
  const isLiveBusy =
    opUpper === 'IN_CHAIR' || opUpper === 'BUSY' || opUpper === 'WORKING';
  const highlightGold = isActive && (isMostBusy || isLiveBusy);

  let statusPill = {
    label: 'Working Today',
    cls: 'border-emerald-500/45 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200',
    dot: 'bg-emerald-500',
  };

  if (!isActive) {
    statusPill = {
      label: 'Inactive',
      cls: 'border-rose-400/45 bg-rose-500/12 text-rose-700 dark:text-rose-300',
      dot: 'bg-rose-500',
    };
  } else if (overview.isOnLeaveToday) {
    statusPill = {
      label: 'On Leave',
      cls: 'border-rose-500/45 bg-rose-600 text-white shadow-2xs',
      dot: 'bg-rose-500',
    };
  } else if (overview.isSalonClosedToday) {
    statusPill = {
      label: 'Salon Closed',
      cls: 'border-hairline bg-canvas text-ink-muted',
      dot: 'bg-slate-400',
    };
  } else if (!overview.isScheduledToday) {
    statusPill = {
      label: 'Weekly Off',
      cls: 'border-indigo-500/35 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
      dot: 'bg-indigo-400',
    };
  } else if (isLiveBusy) {
    statusPill = {
      label: 'In Chair',
      cls: 'border-amber-500/45 bg-amber-500/15 text-amber-900 dark:text-amber-200',
      dot: 'bg-amber-500',
    };
  } else if (opUpper === 'ON_BREAK' || opUpper === 'BREAK') {
    statusPill = {
      label: 'On Break',
      cls: 'border-amber-500/45 bg-amber-500 text-white shadow-2xs',
      dot: 'bg-amber-500',
    };
  }

  // Matches ServiceMenuCard depth & glow: red (inactive/leave), gold (most busy), emerald green (active)
  const cardSurfaceClass = !isActive
    ? 'border-rose-400/55 bg-gradient-to-br from-rose-500/[0.07] via-surface to-surface ring-1 ring-rose-400/20 shadow-[0_3px_14px_-4px_rgba(244,63,94,0.22)] hover:border-rose-500/75 hover:shadow-[0_4px_16px_-3px_rgba(244,63,94,0.28)]'
    : overview.isOnLeaveToday
      ? 'border-rose-500/50 bg-gradient-to-br from-rose-500/[0.08] via-surface to-surface ring-1 ring-rose-500/20 shadow-[0_3px_14px_-4px_rgba(244,63,94,0.22)] hover:border-rose-500/75'
      : missingServices
        ? 'border-amber-500/55 bg-gradient-to-br from-amber-500/[0.08] via-surface to-surface ring-1 ring-amber-500/20 shadow-[0_3px_14px_-4px_rgba(245,158,11,0.20)] hover:border-amber-500'
        : highlightGold
          ? 'border-amber-400/60 bg-gradient-to-br from-amber-500/[0.08] via-surface to-emerald-500/[0.03] ring-1 ring-amber-400/25 shadow-[0_3px_14px_-4px_rgba(245,158,11,0.24)] hover:border-amber-500 hover:shadow-md'
          : 'border-emerald-500/50 bg-gradient-to-br from-emerald-500/[0.07] via-surface to-surface ring-1 ring-emerald-500/20 shadow-[0_3px_14px_-4px_rgba(16,150,72,0.24)] hover:border-emerald-500/80 hover:shadow-[0_4px_16px_-3px_rgba(16,150,72,0.32)]';

  const isOnLeaveBadge = isActive && overview.isOnLeaveToday;
  const hideDuplicateShift = overview.todayShiftLabel === statusPill.label;

  return (
    <article
      className={`group flex min-w-0 flex-col justify-between overflow-hidden rounded-[20px] border p-2.5 transition-all sm:rounded-2xl sm:p-4 ${cardSurfaceClass}`}
    >
      {/* Main Clickable Area -> Profile Hub */}
      <button
        type="button"
        onClick={() => onOpenProfile(stylist)}
        className="block w-full min-w-0 text-left focus:outline-none"
      >
        <div className="flex items-start justify-between gap-2 sm:gap-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <StylistAvatar
              name={stylist.name}
              imageUrl={stylist.profileImageUrl}
              indexHint={index}
              size="md"
              statusDotClass={statusPill.dot}
              className="h-9 w-9 sm:h-11 sm:w-11"
            />

            <div className="min-w-0 flex-1">
              <h3 className="truncate text-[13.5px] font-extrabold leading-tight text-ink transition-colors group-hover:text-brand-text sm:text-[15px]">
                {stylist.name}
              </h3>

              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10.5px] font-medium text-ink-secondary sm:text-[11px]">
                {stylist.phone ? (
                  <span className="inline-flex items-center gap-1 truncate font-mono text-ink-muted">
                    <Phone size={9} className="text-brand" />
                    {stylist.phone}
                  </span>
                ) : (
                  <span className="text-ink-muted">No phone</span>
                )}

                {highlightGold ? (
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-amber-500/40 bg-gradient-to-r from-amber-500/20 to-orange-500/15 px-1.5 py-0 text-[9px] font-extrabold text-amber-900 dark:text-amber-200 sm:text-[9.5px]">
                    <Flame
                      size={8}
                      className="fill-amber-500 text-amber-600 dark:text-amber-400"
                    />
                    {isLiveBusy ? 'Busy' : 'Top Busy'}
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <span
              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-extrabold sm:px-2.5 sm:text-[10.5px] ${statusPill.cls}`}
            >
              {statusPill.label}
            </span>
            <ChevronRight size={14} className="text-ink-muted sm:hidden" />
          </div>
        </div>

        {/* Compact Meta Row: Shift / Skills / Booked + Small Fixed-Width Cut-Day Letters */}
        <div className="mt-2 flex items-center justify-between gap-2 text-[10.5px] font-semibold sm:mt-2.5 sm:text-[11px] sm:font-bold">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            {!hideDuplicateShift ? (
              <span
                className={`inline-flex items-center gap-1 ${
                  isOnLeaveBadge
                    ? 'text-rose-700 dark:text-rose-300'
                    : 'text-sky-800 dark:text-sky-300'
                }`}
              >
                <Clock size={10} />
                {overview.todayShiftLabel}
              </span>
            ) : null}

            {missingServices ? (
              <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-300">
                <AlertTriangle size={10} />
                0 skills
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 tabular-nums text-emerald-800 dark:text-emerald-300">
                <Scissors size={10} />
                {stylist.assignedServiceIds.length}/
                {Math.max(
                  totalSalonServicesCount,
                  stylist.assignedServiceIds.length,
                )}{' '}
                skills
              </span>
            )}

            {bookingsCount > 0 ? (
              <span className="inline-flex items-center gap-1 tabular-nums text-ink-muted">
                <TrendingUp size={10} className="text-amber-500" />
                {bookingsCount} booked
              </span>
            ) : null}
          </div>

          {/* Fixed-Width Small Letter Strip (M T W T F S S) — cut letters show weekly off without breaking layout even if 6 days are off */}
          <div
            aria-label="Weekly schedule days"
            className="flex shrink-0 items-center gap-0.5"
          >
            {overview.dayPills.map((d) => {
              const isOff = d.salonIsClosed || !d.isWorking;
              return (
                <span
                  key={d.dayOfWeek}
                  title={`${d.shortLabel}: ${d.hoursLabel}`}
                  className={`inline-flex h-[18px] w-[18px] items-center justify-center rounded-[5px] border text-[9.5px] font-extrabold leading-none sm:h-5 sm:w-5 sm:text-[10px] ${
                    isOff
                      ? 'border-rose-400/35 bg-rose-500/8 text-rose-500 line-through decoration-rose-500 decoration-[1.6px] dark:text-rose-400'
                      : d.isToday && isOnLeaveBadge
                        ? 'border-rose-600 bg-rose-600 text-white'
                        : d.isToday
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                  }`}
                >
                  {d.letter}
                </span>
              );
            })}
          </div>
        </div>
      </button>

      {/* Compact Footer Actions */}
      <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-hairline/45 pt-1.5 sm:mt-2.5 sm:border-hairline/65 sm:pt-2.5">
        <div className="flex items-center gap-1.5">
          <StatusToggleSwitch
            size="sm"
            active={isActive}
            loading={busy}
            onToggle={() => onToggleStatus(stylist)}
            ariaLabel={`${stylist.name} status: ${isActive ? 'Active' : 'Inactive'}`}
            title={
              isActive
                ? 'Active on WhatsApp — click to set Inactive'
                : 'Inactive — click to set Active'
            }
          />
        </div>

        <div className="flex items-center gap-1.5">
          {isActive ? (
            <button
              type="button"
              onClick={() => onApplyLeave(stylist)}
              className="inline-flex h-[26px] items-center gap-1 rounded-full border border-rose-500/35 bg-rose-500/10 px-2.5 text-[10.5px] font-bold text-rose-700 transition hover:bg-rose-600 hover:text-white dark:text-rose-300 sm:h-7 sm:rounded-lg sm:text-[11px]"
            >
              <CalendarOff size={10} />
              <span>Mark Leave</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => onOpenProfile(stylist)}
            className="hidden h-7 items-center gap-0.5 rounded-lg bg-brand px-2.5 text-[11px] font-bold text-white shadow-2xs transition hover:bg-brand-hover sm:inline-flex"
          >
            <span>Manage</span>
            <ChevronRight size={13} />
          </button>
        </div>
      </div>
    </article>
  );
}
