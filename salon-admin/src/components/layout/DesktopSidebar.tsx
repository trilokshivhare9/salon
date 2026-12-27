import { NavLink } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { ADMIN_NAV_GROUPS, ADMIN_NAV_ITEMS } from '@/config/navigation';
import type { AuthAdminUser } from '@/lib/auth/session-storage';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { WorkspaceCard } from '@/components/layout/WorkspaceCard';
import { NotificationBellButton } from '@/features/notifications/components/NotificationBellButton';
import { useNotifications } from '@/features/notifications/context/NotificationsContext';
import {
  NavBadgeIndicator,
  getNavItemBadge,
} from '@/components/layout/NavIndicator';

interface DesktopSidebarProps {
  salonSlug: string;
  user: AuthAdminUser;
  onLogout: () => void;
  loggingOut: boolean;
}

export function DesktopSidebar({
  salonSlug,
  user,
  onLogout,
  loggingOut,
}: DesktopSidebarProps) {
  const { totalBadgeCount, actionRequired, sectionAlerts } = useNotifications();
  const hasUrgentAlerts = actionRequired.length > 0;

  return (
    <aside className="hidden shrink-0 flex-col border-r border-hairline bg-surface p-2.5 md:sticky md:top-0 md:flex md:h-[100dvh] md:w-20 lg:w-64 lg:p-3.5">
      {/* Pinned Top Brand & Store Header (Never clipped by nav scroll container) */}
      <div className="shrink-0 space-y-3 pb-3">
        <div className="flex flex-col items-center gap-2 pt-0.5 lg:flex-row lg:justify-between lg:px-1">
          <div className="lg:hidden">
            <img
              src="/brand-mark.png"
              alt="StyleSlot"
              width={32}
              height={32}
              className="h-8 w-8 object-contain dark:rounded-lg dark:bg-white/95 dark:p-0.5"
            />
          </div>
          <div className="hidden lg:block">
            <BrandLogo compact />
          </div>
          <div className="flex items-center gap-1.5 pr-0.5">
            <NotificationBellButton compact />
            <ThemeToggle />
          </div>
        </div>

        <div className="hidden lg:block">
          <WorkspaceCard
            salonSlug={salonSlug}
            user={user}
            isClosedToday={sectionAlerts.isClosedToday}
          />
        </div>
      </div>

      {/* Scrollable Grouped Navigation */}
      <div className="min-h-0 flex-1 overflow-y-auto no-scrollbar">
        <nav className="space-y-4 pb-3" aria-label="Salon admin navigation">
          {ADMIN_NAV_GROUPS.map((group) => {
            const items = ADMIN_NAV_ITEMS.filter((i) => i.group === group.key);
            return (
              <div key={group.key} className="space-y-1">
                <div className="hidden px-2.5 text-[10px] font-extrabold uppercase tracking-wider text-ink-muted/80 lg:block">
                  {group.label}
                </div>
                {items.map((item) => {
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
                      title={item.label}
                      className={({ isActive }) =>
                        `group relative flex flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-[10.5px] font-bold transition lg:flex-row lg:justify-between lg:px-3 lg:py-2 lg:text-[13px] lg:font-semibold ${
                          isActive
                            ? 'border border-mintborder bg-tint text-brand-text shadow-2xs'
                            : 'border border-transparent text-ink-secondary hover:bg-canvas hover:text-ink'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {/* Tablet Compact Badge */}
                          <span className="relative flex flex-col items-center gap-1 lg:hidden">
                            <Icon size={18} />
                            <NavBadgeIndicator spec={badge} variant="icon" />
                            <span className="max-w-full truncate">{item.shortLabel}</span>
                          </span>

                          {/* Desktop Single-Line Row */}
                          <span className="hidden min-w-0 items-center gap-2.5 lg:flex">
                            <Icon
                              size={16}
                              className={`shrink-0 ${
                                isActive
                                  ? 'text-brand'
                                  : 'text-ink-muted group-hover:text-ink'
                              }`}
                            />
                            <span className="truncate whitespace-nowrap">
                              {item.label}
                            </span>
                          </span>

                          <span className="hidden lg:inline-flex">
                            <NavBadgeIndicator spec={badge} variant="row" />
                          </span>
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            );
          })}
        </nav>
      </div>

      {/* Account + Sign Out Footer */}
      <div className="shrink-0 space-y-2 border-t border-hairline pt-2.5">
        <div className="hidden truncate px-1 text-[11px] font-medium text-ink-muted lg:block">
          {user.email}
        </div>
        <button
          type="button"
          onClick={onLogout}
          disabled={loggingOut}
          title="Sign Out"
          className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-hairline bg-canvas px-2 py-2 text-xs font-bold text-ink-secondary transition hover:border-red-500/40 hover:text-red-600 disabled:opacity-50 lg:justify-start lg:px-3 lg:text-sm lg:font-semibold"
        >
          <LogOut size={15} />
          <span className="hidden lg:inline">
            {loggingOut ? 'Signing out...' : 'Sign Out'}
          </span>
        </button>
      </div>
    </aside>
  );
}
