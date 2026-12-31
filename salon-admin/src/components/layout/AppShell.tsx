import { useRef, type ReactNode } from 'react';
import { useAuth } from '@/features/auth/hooks';
import { InstallPwaBanner } from '@/components/ui/InstallPwaBanner';
import { PullToRefresh } from '@/components/ui/PullToRefresh';
import { DesktopSidebar } from '@/components/layout/DesktopSidebar';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { MobileTopBar } from '@/components/layout/MobileTopBar';
import { NotificationsProvider } from '@/features/notifications/context/NotificationsContext';
import { NotificationDrawer } from '@/features/notifications/components/NotificationDrawer';
import { GoogleReviewSetupPrompt } from '@/features/reviews/components/GoogleReviewSetupPrompt';

interface AppShellProps {
  salonSlug: string;
  children: ReactNode;
}

export function AppShell({ salonSlug, children }: AppShellProps) {
  const { user, logout, isLoggingOut } = useAuth();
  const mainScrollRef = useRef<HTMLElement | null>(null);

  if (!user) return null;

  return (
    <NotificationsProvider>
      <div className="flex h-[100dvh] flex-col overflow-hidden bg-canvas text-ink md:h-auto md:min-h-[100dvh] md:flex-row md:overflow-visible">
        <DesktopSidebar
          salonSlug={salonSlug}
          user={user}
          onLogout={logout}
          loggingOut={isLoggingOut}
        />

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <MobileTopBar
            salonSlug={salonSlug}
            user={user}
            onLogout={logout}
            loggingOut={isLoggingOut}
          />

          <main
            ref={mainScrollRef}
            className="no-scrollbar mx-auto w-full max-w-6xl flex-1 overflow-y-auto overscroll-y-contain px-3.5 pb-5 pt-3.5 sm:px-6 sm:pt-5 md:overflow-visible md:pb-10 lg:px-8"
          >
            <PullToRefresh scrollContainerRef={mainScrollRef}>
              <InstallPwaBanner />
              <GoogleReviewSetupPrompt variant="mobile" />
              {children}
            </PullToRefresh>
          </main>

          <MobileBottomNav salonSlug={salonSlug} />
        </div>
      </div>

      <GoogleReviewSetupPrompt variant="desktop" />
      <NotificationDrawer />
    </NotificationsProvider>
  );
}
