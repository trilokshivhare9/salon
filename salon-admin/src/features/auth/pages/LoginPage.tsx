import { Navigate } from 'react-router-dom';
import { ExternalLink, ShieldCheck } from 'lucide-react';
import { ENV } from '@/config/env';
import { useAuth } from '@/features/auth/hooks';
import { LoginForm } from '@/features/auth/components/LoginForm';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { Card } from '@/components/ui/Card';
import { FullScreenLoader } from '@/components/ui/Spinner';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

export function LoginPage() {
  const { user, isLoading, isAuthenticated } = useAuth();

  if (isLoading) {
    return <FullScreenLoader label="Checking active session..." />;
  }

  if (isAuthenticated && user?.salon?.slug) {
    return <Navigate to={`/admin/${user.salon.slug}/desk`} replace />;
  }

  return (
    <div className="flex min-h-[100dvh] flex-col justify-between bg-canvas px-4 py-6 sm:px-6">
      <header className="mx-auto flex w-full max-w-md items-center justify-between">
        <BrandLogo />
        <ThemeToggle />
      </header>

      <main className="mx-auto my-8 w-full max-w-md">
        <Card>
          <div className="mb-6">
            <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-mintborder bg-tint px-3 py-1 text-[11px] font-bold text-brand-text">
              <ShieldCheck size={13} /> Salon Command Login
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-ink">
              Sign in to your salon
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary sm:text-sm">
              Manage walk-in chairs, live appointments, services, and WhatsApp alerts from mobile or desk.
            </p>
          </div>

          <LoginForm />

          <div className="mt-6 border-t border-hairline pt-4 text-center text-xs text-ink-muted">
            New salon on StyleSlot?{' '}
            <a
              href={`${ENV.landingUrl}/register`}
              className="inline-flex items-center gap-1 font-bold text-brand hover:underline"
            >
              Register free <ExternalLink size={11} />
            </a>
          </div>
        </Card>
      </main>

      <footer className="text-center text-xs text-ink-muted">
        StyleSlot Salon Command • Secure Multi-Tenant Workspace
      </footer>
    </div>
  );
}
