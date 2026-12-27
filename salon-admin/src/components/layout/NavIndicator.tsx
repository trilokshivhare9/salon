import type { AdminNavItem } from '@/config/navigation';
import type { SectionAlertCounts } from '@/features/notifications/context/NotificationsContext';

export interface NavBadgeSpec {
  count?: number;
  dotOnly?: boolean;
  label?: string;
  tone: 'danger' | 'warning' | 'brand';
  pulse?: boolean;
}

export function getNavItemBadge(
  key: AdminNavItem['key'],
  opts: {
    totalBadgeCount: number;
    hasUrgentAlerts: boolean;
    sectionAlerts: SectionAlertCounts;
  },
): NavBadgeSpec | null {
  const { totalBadgeCount, hasUrgentAlerts, sectionAlerts } = opts;

  switch (key) {
    case 'desk':
      if (sectionAlerts.deskPendingCount > 0) {
        return {
          count: sectionAlerts.deskPendingCount,
          tone: 'danger',
          pulse: true,
        };
      }
      return null;

    case 'bookings':
      if (sectionAlerts.urgentBookingsCount > 0) {
        return {
          count: sectionAlerts.urgentBookingsCount,
          tone: 'danger',
          pulse: true,
        };
      }
      return null;

    case 'notifications':
      if (totalBadgeCount > 0) {
        return {
          count: totalBadgeCount,
          tone: hasUrgentAlerts ? 'danger' : 'brand',
          pulse: hasUrgentAlerts,
        };
      }
      return null;

    case 'closures':
      if (sectionAlerts.isClosedToday) {
        return {
          dotOnly: true,
          label: 'Closed',
          tone: 'danger',
        };
      }
      return null;

    case 'services':
      if (sectionAlerts.needsServiceSetup) {
        return {
          dotOnly: true,
          label: 'Setup',
          tone: 'warning',
          pulse: true,
        };
      }
      return null;

    case 'team':
      if (sectionAlerts.needsStaffSetup) {
        return {
          dotOnly: true,
          label: 'Setup',
          tone: 'warning',
          pulse: true,
        };
      }
      return null;

    case 'settings':
      if (sectionAlerts.needsStoreSetup) {
        return {
          dotOnly: true,
          tone: 'warning',
        };
      }
      return null;

    default:
      return null;
  }
}

interface NavBadgeIndicatorProps {
  spec: NavBadgeSpec | null;
  variant?: 'row' | 'icon';
}

const DOT_COLOR: Record<NavBadgeSpec['tone'], string> = {
  danger: 'bg-rose-500',
  warning: 'bg-amber-500',
  brand: 'bg-brand',
};

const PILL_COLOR: Record<NavBadgeSpec['tone'], string> = {
  danger: 'bg-rose-600 text-white',
  warning: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30',
  brand: 'bg-brand text-white',
};

export function NavBadgeIndicator({
  spec,
  variant = 'row',
}: NavBadgeIndicatorProps) {
  if (!spec) return null;

  if (variant === 'icon') {
    if (spec.count && spec.count > 0) {
      return (
        <span
          className={`absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9.5px] font-extrabold leading-none ring-2 ring-surface ${PILL_COLOR[spec.tone]}`}
        >
          {spec.count > 9 ? '9+' : spec.count}
        </span>
      );
    }

    return (
      <span className="absolute right-1.5 top-0.5 flex h-2 w-2">
        {spec.pulse ? (
          <span
            className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${DOT_COLOR[spec.tone]}`}
          />
        ) : null}
        <span
          className={`relative inline-flex h-2 w-2 rounded-full ring-2 ring-surface ${DOT_COLOR[spec.tone]}`}
        />
      </span>
    );
  }

  return (
    <span className="inline-flex shrink-0 items-center gap-1.5">
      {spec.pulse ? (
        <span className="relative flex h-2 w-2">
          <span
            className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${DOT_COLOR[spec.tone]}`}
          />
          <span
            className={`relative inline-flex h-2 w-2 rounded-full ${DOT_COLOR[spec.tone]}`}
          />
        </span>
      ) : spec.dotOnly && !spec.label ? (
        <span className={`inline-flex h-2 w-2 rounded-full ${DOT_COLOR[spec.tone]}`} />
      ) : null}

      {spec.count && spec.count > 0 ? (
        <span
          className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-extrabold ${PILL_COLOR[spec.tone]}`}
        >
          {spec.count > 9 ? '9+' : spec.count}
        </span>
      ) : spec.label ? (
        <span
          className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[9.5px] font-extrabold ${
            spec.tone === 'danger'
              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
              : PILL_COLOR[spec.tone]
          }`}
        >
          {spec.label}
        </span>
      ) : null}
    </span>
  );
}
