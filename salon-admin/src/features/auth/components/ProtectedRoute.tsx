import { Navigate, Outlet, useParams } from 'react-router-dom';
import { RefreshCw, WifiOff } from 'lucide-react';
import { useAuth } from '@/features/auth/hooks';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FullScreenLoader } from '@/components/ui/Spinner';
import { AppShell } from '@/components/layout/AppShell';

export function SessionRecoveryScreen({
  message,
  onRetry,
  onSignOut,
}: {
  message: string;
  onRetry: () => void;
  onSignOut: () => void;
}) {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-canvas px-4">
      <Card className="w-full max-w-md space-y-4 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300">
          <WifiOff size={22} />
        </div>
        <div>
          <h1 className="text-lg font-extrabold text-ink">
            Connection Interrupted
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
            {message}
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="button" onClick={onRetry} className="flex-1">
            <RefreshCw size={14} /> Retry Workspace
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={onSignOut}
            className="flex-1"
          >
            Sign Out
          </Button>
        </div>
      </Card>
    </div>
  );
}

export function ProtectedAdminRoute() {
  const { user, isLoading, isAuthenticated, sessionError, refreshProfile, logout } =
    useAuth();
  const { salonSlug } = useParams<{ salonSlug: string }>();

  if (isLoading) {
    return <FullScreenLoader label="Restoring Salon Workspace..." />;
  }

  if (!isAuthenticated && sessionError) {
    return (
      <SessionRecoveryScreen
        message={sessionError}
        onRetry={() => void refreshProfile()}
        onSignOut={() => void logout()}
      />
    );
  }

  if (!isAuthenticated || !user?.salon?.slug) {
    return <Navigate to="/login" replace />;
  }

  // Enforce strict tenant isolation: if URL slug mismatches owner's salon, redirect cleanly
  if (salonSlug && salonSlug !== user.salon.slug) {
    return <Navigate to={`/admin/${user.salon.slug}/desk`} replace />;
  }

  return (
    <AppShell salonSlug={user.salon.slug}>
      <Outlet />
    </AppShell>
  );
}
