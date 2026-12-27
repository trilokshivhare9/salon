import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { LogOut, Menu, X } from 'lucide-react';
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

interface MobileTopBarProps {
  salonSlug: string;
  user: AuthAdminUser;
  onLogout: () => void;
  loggingOut: boolean;
}

export function MobileTopBar({
  salonSlug,
  user,
  onLogout,
  loggingOut,
}: MobileTopBarProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { totalBadgeCount, actionRequired, sectionAlerts } = useNotifications();
  const isLive = user.salon?.status === 'ACTIVE' || user.salon?.status === 'LIVE';
  const hasUrgentAlerts = actionRequired.length > 0;
  const totalSectionAttention =
    totalBadgeCount +
    sectionAlerts.urgentBookingsCount +
    (sectionAlerts.needsServiceSetup ? 1 : 0) +
    (sectionAlerts.needsStaffSetup ? 1 : 0);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  return (
    <>
      <header className="safe-pt shrink-0 border-b border-hairline bg-surface/95 px-3.5 pb-2.5 pt-3 backdrop-blur-md md:hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              aria-label="Open menu drawer"
              onClick={() => setDrawerOpen(true)}
              className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-hairline bg-canvas text-ink transition hover:border-brand hover:text-brand active:scale-95"
            >
              <Menu size={17} />
              {totalSectionAttention > 0 ? (
                <span
                  className={`absolute right-1 top-1 h-2 w-2 rounded-full ring-2 ring-surface ${
                    hasUrgentAlerts || sectionAlerts.urgentBookingsCount > 0
                      ? 'bg-rose-500'
                      : 'bg-amber-500'
                  }`}
                />
              ) : null}
            </button>

            <img
              src="/brand-mark.png"
              alt="StyleSlot"
              width={26}
              height={26}
              className="h-6.5 w-6.5 shrink-0 object-contain dark:rounded-lg dark:bg-white/95 dark:p-0.5"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-sm font-extrabold text-ink">
                  {user.salon?.name || 'Salon Command'}
                </span>
                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[9.5px] font-extrabold ${
                    sectionAlerts.isClosedToday
                      ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                      : isLive
                        ? 'bg-tint text-brand-text'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      sectionAlerts.isClosedToday
                        ? 'bg-rose-500'
                        : isLive
                          ? 'bg-brand'
                          : 'bg-amber-500'
                    }`}
                  />
                  {sectionAlerts.isClosedToday ? 'CLOSED' : isLive ? 'LIVE' : 'SETUP'}
                </span>
              </div>
              <div className="truncate text-[11px] text-ink-muted">{user.name}</div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <NotificationBellButton compact />
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Compact Mobile App Navigation Drawer (Fits cleanly on 667px screens) */}
      {drawerOpen ? (
        <div
          className="fixed inset-0 z-50 flex justify-start bg-slate-950/55 backdrop-blur-sm md:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <aside
            aria-label="Salon navigation menu"
            className="safe-pt safe-pb flex h-full w-[82%] max-w-[310px] flex-col justify-between rounded-r-3xl border-r border-hairline bg-surface px-3.5 pb-3 pt-3 shadow-2xl"
          >
            {/* Compact Fixed Header */}
            <div className="shrink-0 space-y-2.5 pb-2.5">
              <div className="flex items-center justify-between px-0.5">
                <BrandLogo compact />
                <button
                  type="button"
                  aria-label="Close drawer"
                  onClick={() => setDrawerOpen(false)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-hairline bg-canvas text-ink-muted hover:text-ink active:scale-95"
                >
                  <X size={15} />
                </button>
              </div>

              <WorkspaceCard
                compact
                salonSlug={salonSlug}
                user={user}
                isClosedToday={sectionAlerts.isClosedToday}
                onNavigate={() => setDrawerOpen(false)}
              />
            </div>

            {/* Compact Grouped Menu (No row clipping on standard phones) */}
            <div className="min-h-0 flex-1 overflow-y-auto no-scrollbar">
              <nav className="space-y-2.5 pb-1" aria-label="Mobile drawer menu">
                {ADMIN_NAV_GROUPS.map((group) => {
                  const items = ADMIN_NAV_ITEMS.filter((i) => i.group === group.key);
                  return (
                    <div key={group.key} className="space-y-1">
                      <div className="px-1 text-[9.5px] font-extrabold uppercase tracking-wider text-ink-muted/85">
                        {group.label}
                      </div>
                      <div className="divide-y divide-hairline/60 overflow-hidden rounded-xl border border-hairline bg-canvas/55">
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
                              onClick={() => setDrawerOpen(false)}
                              className={({ isActive }) =>
                                `flex items-center justify-between gap-2 px-2.5 py-2 text-[12.5px] font-semibold transition active:bg-tint/60 ${
                                  isActive
                                    ? 'bg-tint/85 font-bold text-brand-text'
                                    : 'text-ink-secondary hover:bg-surface hover:text-ink'
                                }`
                              }
                            >
                              {({ isActive }) => (
                                <>
                                  <span className="flex min-w-0 items-center gap-2">
                                    <span
                                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
                                        isActive
                                          ? 'bg-brand text-white'
                                          : 'bg-surface text-ink-muted'
                                      }`}
                                    >
                                      <Icon size={13.5} />
                                    </span>
                                    <span className="truncate whitespace-nowrap">
                                      {item.label}
                                    </span>
                                  </span>
                                  <NavBadgeIndicator spec={badge} variant="row" />
                                </>
                              )}
                            </NavLink>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </nav>
            </div>

            {/* Single-Row Compact Footer: Email + Sign Out */}
            <div className="mt-2 flex shrink-0 items-center justify-between gap-2 border-t border-hairline pt-2.5">
              <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-ink-muted">
                {user.email}
              </span>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onLogout();
                }}
                disabled={loggingOut}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-hairline bg-canvas px-3 text-xs font-bold text-ink-secondary transition hover:border-red-500/40 hover:text-red-600 active:scale-95 disabled:opacity-50"
              >
                <LogOut size={13} />
                <span>{loggingOut ? '...' : 'Sign Out'}</span>
              </button>
            </div>
          </aside>
        </div>
      ) : null}
    </>
  );
}
