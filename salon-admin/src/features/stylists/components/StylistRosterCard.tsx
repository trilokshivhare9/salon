import {
  AlertTriangle,
  CalendarOff,
  ChevronRight,
  Clock,
  Phone,
  Scissors,
  Sparkles,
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
  busy = false,
  onOpenProfile,
  onApplyLeave,
  onToggleStatus,
}: StylistRosterCardProps) {
  const overview = computeStylistScheduleOverview(stylist, salonHours);
  const isActive = stylist.status === 'ACTIVE';
  const missingServices = isActive && stylist.assignedServiceIds.length === 0;

  const opUpper = String(stylist.operationalStatus || '').toUpperCase();

  let statusPill = {
    label: 'Working Today',
    cls: 'border-emerald-500/45 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200',
    dot: 'bg-emerald-500',
    surface:
      'border-emerald-500/40 bg-gradient-to-br from-emerald-500/12 via-surface to-surface ring-1 ring-emerald-500/10 hover:border-emerald-500/65',
  };

  if (!isActive) {
    statusPill = {
      label: 'Inactive',
      cls: 'border-slate-400/40 bg-slate-500/12 text-slate-700 dark:text-slate-300',
      dot: 'bg-slate-400',
      surface:
        'border-slate-400/35 bg-gradient-to-br from-slate-500/10 via-surface to-surface opacity-85',
    };
  } else if (overview.isOnLeaveToday) {
    statusPill = {
      label: 'On Leave',
      cls: 'border-rose-500/45 bg-rose-600 text-white shadow-2xs',
      dot: 'bg-rose-500',
      surface:
        'border-rose-500/45 bg-gradient-to-br from-rose-500/14 via-surface to-surface ring-1 ring-rose-500/15 hover:border-rose-500/70',
    };
  } else if (overview.isSalonClosedToday) {
    statusPill = {
      label: 'Salon Closed',
      cls: 'border-slate-400/35 bg-slate-500/10 text-ink-muted',
      dot: 'bg-slate-400',
      surface:
        'border-hairline bg-gradient-to-br from-slate-500/8 via-surface to-surface',
    };
  } else if (!overview.isScheduledToday) {
    statusPill = {
      label: 'Weekly Off',
      cls: 'border-indigo-500/35 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
      dot: 'bg-indigo-400',
      surface:
        'border-indigo-500/30 bg-gradient-to-br from-indigo-500/10 via-surface to-surface hover:border-indigo-500/50',
    };
  } else if (opUpper === 'IN_CHAIR' || opUpper === 'BUSY' || opUpper === 'WORKING') {
    statusPill = {
      label: 'In Chair',
      cls: 'border-violet-500/45 bg-violet-600 text-white shadow-2xs',
      dot: 'bg-violet-500',
      surface:
        'border-violet-500/45 bg-gradient-to-br from-violet-500/14 via-surface to-surface ring-1 ring-violet-500/15 hover:border-violet-500/70',
    };
  } else if (opUpper === 'ON_BREAK' || opUpper === 'BREAK') {
    statusPill = {
      label: 'On Break',
      cls: 'border-amber-500/45 bg-amber-500 text-white shadow-2xs',
      dot: 'bg-amber-500',
      surface:
        'border-amber-500/45 bg-gradient-to-br from-amber-500/14 via-surface to-surface ring-1 ring-amber-500/15 hover:border-amber-500/70',
    };
  }

  const cardSurfaceClass = missingServices
    ? 'border-amber-500/55 bg-gradient-to-br from-amber-500/15 via-surface to-surface ring-1 ring-amber-500/20 hover:border-amber-500'
    : statusPill.surface;

  const isOnLeaveBadge = isActive && overview.isOnLeaveToday;

  return (
    <article
      className={`group flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border p-3.5 shadow-sm transition-all hover:shadow-md sm:p-4 ${cardSurfaceClass}`}
    >
      {/* Main Clickable Area -> Profile Hub */}
      <button
        type="button"
        onClick={() => onOpenProfile(stylist)}
        className="block w-full min-w-0 text-left focus:outline-none"
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
            <StylistAvatar
              name={stylist.name}
              imageUrl={stylist.profileImageUrl}
              indexHint={index}
              size="md"
              statusDotClass={statusPill.dot}
            />

            <div className="min-w-0 flex-1">
              <h3 className="truncate text-[15px] font-extrabold text-ink transition-colors group-hover:text-brand-text">
                {stylist.name}
              </h3>
              <div className="mt-0.5 flex items-center gap-2 text-[11.5px] font-medium text-ink-secondary">
                {stylist.phone ? (
                  <span className="inline-flex items-center gap-1 truncate font-mono text-[11px] text-ink-muted">
                    <Phone size={10} className="text-brand" />
                    {stylist.phone}
                  </span>
                ) : (
                  <span className="text-ink-muted">No phone added</span>
                )}
              </div>
              {stylist.bio ? (
                <p className="mt-0.5 line-clamp-1 text-[11px] text-ink-muted">
                  {stylist.bio}
                </p>
              ) : null}
            </div>
          </div>

          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-extrabold ${statusPill.cls}`}
          >
            {statusPill.label}
          </span>
        </div>

        {/* Vibrant Pill Summary Row (Matches Clients card visual hierarchy) */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
          <span
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 ${
              isOnLeaveBadge
                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
            }`}
          >
            <Clock size={11} />
            {overview.todayShiftLabel}
          </span>

          <span
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 ${
              stylist.followsSalonSchedule
                ? 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300'
                : 'bg-violet-500/15 text-violet-700 dark:text-violet-300'
            }`}
          >
            <Sparkles size={10} />
            {stylist.followsSalonSchedule ? 'Salon hours' : 'Custom hours'}
          </span>

          {missingServices ? (
            <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/18 px-2 py-0.5 text-amber-800 dark:text-amber-300">
              <AlertTriangle size={11} />
              0 services
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-0.5 text-emerald-800 dark:text-emerald-300">
              <Scissors size={11} />
              {stylist.assignedServiceIds.length}/
              {Math.max(totalSalonServicesCount, stylist.assignedServiceIds.length)}{' '}
              skills
            </span>
          )}
        </div>

        {/* 7-Day M T W T F S S Schedule Strip */}
        <div className="mt-2.5 grid grid-cols-7 gap-1 rounded-xl border border-hairline/70 bg-surface/80 p-1.5">
          {overview.dayPills.map((d) => (
            <div
              key={d.dayOfWeek}
              title={`${d.shortLabel}: ${d.hoursLabel}`}
              className={`flex flex-col items-center rounded-lg border py-1 text-center text-[10px] font-extrabold transition ${
                d.salonIsClosed
                  ? 'border-rose-500/20 bg-rose-500/8 text-rose-400 line-through'
                  : d.isToday && isOnLeaveBadge
                    ? 'border-rose-600 bg-rose-600 text-white shadow-xs'
                    : d.isWorking
                      ? d.isToday
                        ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                        : 'border-emerald-500/30 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200'
                      : 'border-hairline/60 bg-canvas text-ink-muted'
              }`}
            >
              <span>{d.letter}</span>
            </div>
          ))}
        </div>
      </button>

      {/* Footer Actions */}
      <div className="mt-3 flex items-center justify-between gap-1.5 border-t border-hairline/65 pt-2.5">
        <div className="flex items-center gap-1.5">
          {isActive ? (
            <button
              type="button"
              onClick={() => onApplyLeave(stylist)}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/12 px-2.5 text-[11px] font-bold text-rose-700 transition hover:bg-rose-600 hover:text-white dark:text-rose-300"
            >
              <CalendarOff size={11} />
              <span>Mark Leave</span>
            </button>
          ) : null}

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

        <button
          type="button"
          onClick={() => onOpenProfile(stylist)}
          className="inline-flex h-7 items-center gap-0.5 rounded-lg bg-brand px-2.5 text-[11px] font-bold text-white shadow-2xs transition hover:bg-brand-hover"
        >
          <span>Manage</span>
          <ChevronRight size={13} />
        </button>
      </div>
    </article>
  );
}
