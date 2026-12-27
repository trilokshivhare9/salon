import { NavLink } from 'react-router-dom';
import { ADMIN_MOBILE_TABS } from '@/config/navigation';
import { useNotifications } from '@/features/notifications/context/NotificationsContext';
import {
  NavBadgeIndicator,
  getNavItemBadge,
} from '@/components/layout/NavIndicator';

interface MobileBottomNavProps {
  salonSlug: string;
}

export function MobileBottomNav({ salonSlug }: MobileBottomNavProps) {
  const { totalBadgeCount, actionRequired, sectionAlerts } = useNotifications();
  const hasUrgentAlerts = actionRequired.length > 0;

  return (
    <nav
      aria-label="Mobile navigation"
      className="safe-pb grid shrink-0 grid-cols-5 border-t border-hairline bg-surface/95 px-1.5 pt-1.5 shadow-[0_-4px_20px_rgba(15,23,42,0.06)] backdrop-blur-md md:hidden"
    >
      {ADMIN_MOBILE_TABS.map((item) => {
        const Icon = item.icon;
        const badge = getNavItemBadge(item.key, {
          totalBadgeCount,
          hasUrgentAlerts,
          sectionAlerts,
        });

        return (
          <NavLink
            key={item.key}
            to={`/admin/${salonSlug}/${item.path}`}
            className={({ isActive }) =>
              `flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 text-[10.5px] font-bold leading-none transition active:scale-95 ${
                isActive ? 'text-brand' : 'text-ink-muted hover:text-ink'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={`relative flex h-7 w-11 items-center justify-center rounded-full transition ${
                    isActive ? 'bg-tint text-brand-text' : ''
                  }`}
                >
                  <Icon size={18} />
                  <NavBadgeIndicator spec={badge} variant="icon" />
                </span>
                <span className="truncate leading-tight">{item.shortLabel}</span>
              </>
            )}
          </NavLink>
        );
      })}
    </nav>
  );
}
