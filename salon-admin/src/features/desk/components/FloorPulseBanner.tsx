import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Clock,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  isTerminalAppointmentStatus,
  normalizeAppointmentStatus,
} from '@/config/booking-enums';
import type { QueueItem } from '@/features/desk/types';
import { formatTime12h } from '@/lib/utils/date-time';

interface FloorPulseBannerProps {
  salonSlug: string;
  activeItems: QueueItem[];
  urgentCount: number;
  isClosedToday?: boolean;
}

/**
 * Shows a single plain-English live highlight ONLY when there is an urgent action,
 * a client currently on chair, or an upcoming appointment today.
 */
export function FloorPulseBanner({
  salonSlug,
  activeItems,
  urgentCount,
  isClosedToday = false,
}: FloorPulseBannerProps) {
  const inChairItem = activeItems.find(
    (item) => normalizeAppointmentStatus(item.status) === 'SEATED_IN_CHAIR',
  );
  const nextUpcoming = activeItems.find(
    (item) =>
      normalizeAppointmentStatus(item.status) !== 'SEATED_IN_CHAIR' &&
      !isTerminalAppointmentStatus(item.status),
  );

  // Avoid noisy placeholder banners when nothing is scheduled or waiting right now
  if (isClosedToday || (urgentCount === 0 && !inChairItem && !nextUpcoming)) {
    return null;
  }

  const expectedRevenue = activeItems.reduce(
    (sum, item) => sum + (Number(item.totalPrice) || 0),
    0,
  );

  let headline = '';
  let subline = '';
  let toneClass = 'border-mintborder bg-tint/60';
  let iconBg = 'bg-tint text-brand';
  let Icon = Clock;

  if (urgentCount > 0) {
    headline = `${urgentCount} booking${urgentCount === 1 ? '' : 's'} waiting for your confirmation`;
    subline = 'Tap Review below to accept or call the client';
    toneClass = 'border-amber-500/40 bg-gradient-to-r from-amber-500/12 via-surface to-surface';
    iconBg = 'bg-amber-500/15 text-amber-600 dark:text-amber-300';
    Icon = AlertCircle;
  } else if (inChairItem) {
    const stylistName = inChairItem.stylist?.name || 'Stylist';
    const service = inChairItem.services[0]?.name || 'Service';
    headline = `${inChairItem.customer.name} is on chair with ${stylistName}`;
    subline = `${service} • Started at ${formatTime12h(inChairItem.startAt)}`;
    toneClass = 'border-violet-500/35 bg-gradient-to-r from-violet-500/10 via-surface to-surface';
    iconBg = 'bg-violet-500/15 text-violet-600 dark:text-violet-300';
    Icon = Sparkles;
  } else if (nextUpcoming) {
    const stylistName = nextUpcoming.stylist?.name || 'your team';
    headline = `Next client: ${nextUpcoming.customer.name} at ${formatTime12h(nextUpcoming.startAt)}`;
    subline = `${nextUpcoming.services[0]?.name || 'Appointment'} with ${stylistName}`;
    toneClass = 'border-sky-500/35 bg-gradient-to-r from-sky-500/10 via-surface to-surface';
    iconBg = 'bg-sky-500/15 text-sky-600 dark:text-sky-400';
  }

  return (
    <div
      className={`flex items-center justify-between gap-2.5 rounded-2xl border px-3 py-2.5 shadow-2xs sm:px-4 ${toneClass}`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl sm:h-8 sm:w-8 ${iconBg}`}
        >
          <Icon size={15} />
        </span>
        <div className="min-w-0">
          <div className="truncate text-xs font-extrabold text-ink sm:text-sm">
            {headline}
          </div>
          <p className="truncate text-[10.5px] text-ink-secondary sm:text-xs">
            {subline}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {expectedRevenue > 0 ? (
          <span className="hidden items-center gap-1 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 sm:inline-flex">
            <TrendingUp size={12} />
            ₹{expectedRevenue.toLocaleString('en-IN')} expected
          </span>
        ) : null}
        <Link
          to={`/admin/${salonSlug}/bookings`}
          className="inline-flex h-8 items-center rounded-xl border border-hairline bg-surface px-2.5 text-[11px] font-bold text-ink transition hover:border-brand"
        >
          See All →
        </Link>
      </div>
    </div>
  );
}
