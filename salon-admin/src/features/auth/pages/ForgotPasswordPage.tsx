import { Navigate } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import { useAuth } from '@/features/auth/hooks';
import { ForgotPasswordFlow } from '@/features/auth/components/ForgotPasswordFlow';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { Card } from '@/components/ui/Card';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

export function ForgotPasswordPage() {
  const { user, isAuthenticated } = useAuth();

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
              <KeyRound size={13} /> Password Recovery
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-ink">
              Reset your password
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary sm:text-sm">
              Verify via 6-digit email OTP to set a fresh password safely.
            </p>
          </div>

          <ForgotPasswordFlow />
        </Card>
      </main>

      <footer className="text-center text-xs text-ink-muted">
        StyleSlot Salon Command • Account Security
      </footer>
    </div>
  );
}
