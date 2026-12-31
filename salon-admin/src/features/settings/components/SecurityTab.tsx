import { useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '@/features/auth/hooks';
import { strongPasswordSchema } from '@/lib/validation/common';
import { evaluatePasswordStrength } from '@/features/settings/utils/settings-helpers';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { useToast } from '@/components/ui/Toast';

interface SecurityTabProps {
  isChangingPassword: boolean;
  onChangePassword: (payload: {
    currentPassword: string;
    newPassword: string;
  }) => Promise<unknown>;
}

export function SecurityTab({
  isChangingPassword,
  onChangePassword,
}: SecurityTabProps) {
  const { user, logout, logoutAll, isLoggingOut } = useAuth();
  const { showToast } = useToast();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [inlineError, setInlineError] = useState('');
  const [inlineSuccess, setInlineSuccess] = useState('');

  const strength = useMemo(
    () => evaluatePasswordStrength(newPassword),
    [newPassword],
  );

  const passwordsMatch =
    confirmPassword.length > 0 && newPassword === confirmPassword;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setInlineError('');
    setInlineSuccess('');

    if (!currentPassword) {
      setInlineError('Enter your current password.');
      return;
    }
    const pwdCheck = strongPasswordSchema.safeParse(newPassword);
    if (!pwdCheck.success) {
      setInlineError(
        pwdCheck.error.issues[0]?.message ||
          'New password must be 8–72 characters long.',
      );
      return;
    }
    if (!/(?=.*[A-Za-z])(?=.*\d)/.test(newPassword)) {
      setInlineError(
        'New password must include at least one letter and one number.',
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setInlineError('New password and confirmation do not match.');
      return;
    }

    try {
      await onChangePassword({
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setInlineSuccess('Password updated cleanly! Use your new password next login.');
      showToast('Account password updated!', 'success');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to update password.';
      setInlineError(msg);
      showToast(msg, 'error');
    }
  };

  return (
    <div className="grid min-w-0 gap-3.5 sm:gap-4 lg:grid-cols-12">
      {/* Compact Session Strip First on Mobile so Sign Out & Account Status are immediately visible */}
      <Card className="min-w-0 p-4 sm:p-6 lg:order-2 lg:col-span-5">
        <div className="flex items-center justify-between gap-2 border-b border-hairline pb-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-200/80 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
              <ShieldCheck size={16} />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-extrabold text-ink sm:text-base">
                Signed-In Session
              </h2>
              <p className="hidden truncate text-[11px] text-ink-muted sm:block">
                Active salon admin credentials
              </p>
            </div>
          </div>
          <Badge tone="brand">Active</Badge>
        </div>

        <div className="mt-3 divide-y divide-hairline rounded-2xl border border-hairline bg-canvas px-3 text-xs sm:mt-4 sm:px-3.5">
          <div className="flex items-center justify-between gap-3 py-2 sm:py-2.5">
            <span className="text-ink-muted">Signed In As</span>
            <span className="truncate font-bold text-ink">{user?.name || 'Owner'}</span>
          </div>
          <div className="flex items-center justify-between gap-3 py-2 sm:py-2.5">
            <span className="text-ink-muted">Email</span>
            <span className="truncate font-medium text-ink-secondary">
              {user?.email || '—'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 py-2 sm:py-2.5">
            <span className="text-ink-muted">Role</span>
            <span className="font-semibold text-brand-text">
              {user?.role === 'SALON_OWNER' ? 'Salon Owner' : user?.role || 'Admin'}
            </span>
          </div>
        </div>

        <div className="mt-3.5 space-y-2 sm:mt-5">
          <Button
            type="button"
            variant="danger"
            onClick={() => void logout()}
            disabled={isLoggingOut}
            className="w-full"
          >
            <LogOut size={15} />
            {isLoggingOut ? 'Signing Out...' : 'Sign Out of This Device'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => void logoutAll()}
            disabled={isLoggingOut}
            className="w-full text-xs"
          >
            Sign Out From All Devices
          </Button>
        </div>
      </Card>

      <Card className="min-w-0 p-4 sm:p-6 lg:order-1 lg:col-span-7">
        <div className="flex items-center gap-2.5 border-b border-hairline pb-3">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-violet-200/80 bg-violet-50 text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/15 dark:text-violet-300">
            <KeyRound size={16} />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-extrabold text-ink sm:text-base">
              Change Login Password
            </h2>
            <p className="hidden truncate text-[11px] text-ink-muted sm:block">
              Keep your salon workspace secure with a strong 8+ character password
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-3.5 space-y-3 sm:mt-5 sm:space-y-4">
          {inlineError ? (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-200">
              {inlineError}
            </div>
          ) : null}
          {inlineSuccess ? (
            <div className="flex items-center gap-2 rounded-xl border border-mintborder bg-tint px-3.5 py-2.5 text-xs font-semibold text-brand-text">
              <CheckCircle2 size={15} />
              <span>{inlineSuccess}</span>
            </div>
          ) : null}

          <div>
            <label
              htmlFor="sec-current-password"
              className="mb-1 block text-xs font-bold text-ink-secondary"
            >
              Current Password *
            </label>
            <div className="relative">
              <input
                id="sec-current-password"
                type={showCurrent ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                className="h-10 w-full rounded-xl border border-hairline bg-canvas pl-3 pr-10 text-sm text-ink outline-none transition focus:border-brand"
              />
              <button
                type="button"
                aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                onClick={() => setShowCurrent((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
              >
                {showCurrent ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="sec-new-password"
              className="mb-1 block text-xs font-bold text-ink-secondary"
            >
              New Password *
            </label>
            <div className="relative">
              <input
                id="sec-new-password"
                type={showNew ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="h-10 w-full rounded-xl border border-hairline bg-canvas pl-3 pr-10 text-sm text-ink outline-none transition focus:border-brand"
              />
              <button
                type="button"
                aria-label={showNew ? 'Hide new password' : 'Show new password'}
                onClick={() => setShowNew((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
              >
                {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>

            {newPassword ? (
              <div className="mt-2">
                <div className="grid grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4].map((bar) => (
                    <span
                      key={bar}
                      className={`h-1.5 rounded-full transition ${
                        bar <= strength.score
                          ? strength.tone === 'rose'
                            ? 'bg-rose-500'
                            : strength.tone === 'amber'
                              ? 'bg-amber-500'
                              : 'bg-brand'
                          : 'bg-hairline'
                      }`}
                    />
                  ))}
                </div>
                <div className="mt-1 text-[11px] font-semibold text-ink-muted">
                  {strength.label}
                </div>
              </div>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="sec-confirm-password"
              className="mb-1 block text-xs font-bold text-ink-secondary"
            >
              Confirm New Password *
            </label>
            <div className="relative">
              <input
                id="sec-confirm-password"
                type={showConfirm ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="h-10 w-full rounded-xl border border-hairline bg-canvas pl-3 pr-10 text-sm text-ink outline-none transition focus:border-brand"
              />
              <button
                type="button"
                aria-label={
                  showConfirm ? 'Hide confirm password' : 'Show confirm password'
                }
                onClick={() => setShowConfirm((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
              >
                {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {confirmPassword ? (
              <p
                className={`mt-1 text-[11px] font-semibold ${
                  passwordsMatch
                    ? 'text-brand-text'
                    : 'text-rose-600 dark:text-rose-300'
                }`}
              >
                {passwordsMatch
                  ? 'Passwords match'
                  : 'Passwords do not match yet'}
              </p>
            ) : null}
          </div>

          <Button
            type="submit"
            disabled={isChangingPassword}
            className="w-full sm:w-auto"
          >
            <KeyRound size={15} />
            {isChangingPassword ? 'Updating...' : 'Update Password'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
