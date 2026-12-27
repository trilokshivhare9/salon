import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, MailCheck, RefreshCw } from 'lucide-react';
import { authApi } from '@/features/auth/api';
import {
  lookupMobileSchema,
  resetPasswordSchema,
  verifyOtpSchema,
} from '@/features/auth/schemas';
import { sanitizeOtpInput } from '@/lib/validation/common';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';

type ResetStep = 'identify' | 'otp' | 'password' | 'done';

export function ForgotPasswordFlow() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [step, setStep] = useState<ResetStep>('identify');
  const [identifier, setIdentifier] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = window.setTimeout(() => setResendCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [resendCooldown]);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const parsed = lookupMobileSchema.safeParse({ identifier });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message || 'Enter your registered email address.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authApi.requestPasswordResetOtp(parsed.data.identifier);
      setMaskedEmail(res.maskedEmail || 'your registered email');
      setStep('otp');
      setResendCooldown(30);
      showToast('Verification code sent to your email.', 'success');
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to send verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (resending || resendCooldown > 0) return;
    setErrorMessage('');
    setResending(true);
    try {
      const res = await authApi.requestPasswordResetOtp(identifier.trim());
      setMaskedEmail(res.maskedEmail || maskedEmail || 'your registered email');
      setResendCooldown(30);
      showToast('A fresh verification code has been sent.', 'success');
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to resend verification code.');
    } finally {
      setResending(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const parsed = verifyOtpSchema.safeParse({ otp });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message || 'Enter the 6-digit OTP.');
      return;
    }

    setSubmitting(true);
    try {
      await authApi.verifyResetOtp(identifier.trim(), parsed.data.otp);
      setStep('password');
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Invalid or expired 6-digit code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const parsed = resetPasswordSchema.safeParse({ newPassword, confirmPassword });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message || 'Invalid password input.');
      return;
    }

    setSubmitting(true);
    try {
      await authApi.resetPasswordWithOtp({
        identifier: identifier.trim(),
        otp: otp.trim(),
        newPassword: parsed.data.newPassword,
      });
      setStep('done');
      showToast('Password updated! You can sign in now.', 'success');
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {errorMessage ? (
        <div
          role="alert"
          className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs font-semibold text-red-600 dark:text-red-400"
        >
          {errorMessage}
        </div>
      ) : null}

      {step === 'identify' ? (
        <form onSubmit={handleSendOtp} noValidate className="space-y-4">
          <Input
            id="reset-identifier"
            label="Registered Email *"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="owner@yoursalon.com"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            hint="We will dispatch a 6-digit StyleSlot security code to this email."
          />

          <Button type="submit" size="lg" loading={submitting} className="w-full">
            Send 6-Digit Reset Code
          </Button>
        </form>
      ) : null}

      {step === 'otp' ? (
        <form onSubmit={handleVerifyOtp} noValidate className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-mintborder bg-tint p-3.5 text-xs text-brand-text">
            <MailCheck size={16} className="mt-0.5 shrink-0" />
            <span>
              Check <strong>{maskedEmail}</strong> for a 6-digit StyleSlot security code. Valid for 10 minutes.
            </span>
          </div>

          <Input
            id="reset-otp"
            label="6-Digit Verification Code *"
            type="text"
            inputMode="numeric"
            maxLength={6}
            placeholder="123456"
            value={otp}
            onChange={(e) => setOtp(sanitizeOtpInput(e.target.value))}
            className="font-mono tracking-[0.28em]"
          />

          <div className="flex gap-2.5">
            <Button
              variant="secondary"
              onClick={() => setStep('identify')}
              className="shrink-0"
            >
              <ArrowLeft size={15} /> Back
            </Button>
            <Button type="submit" loading={submitting} className="flex-1">
              Verify Code
            </Button>
          </div>

          <div className="flex items-center justify-between pt-1 text-xs text-ink-muted">
            <span>Didn&apos;t receive the email?</span>
            <button
              type="button"
              disabled={resendCooldown > 0 || resending}
              onClick={() => void handleResendOtp()}
              className="inline-flex items-center gap-1 font-bold text-brand hover:underline disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw size={12} className={resending ? 'animate-spin' : ''} />
              {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend code'}
            </button>
          </div>
        </form>
      ) : null}

      {step === 'password' ? (
        <form onSubmit={handleResetPassword} noValidate className="space-y-4">
          <Input
            id="new-password"
            label="New Password *"
            type={showPassword ? 'text' : 'password'}
            placeholder="Minimum 8 characters"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            rightSlot={
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="p-1 text-ink-muted hover:text-ink"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            }
          />

          <Input
            id="confirm-new-password"
            label="Confirm New Password *"
            type={showPassword ? 'text' : 'password'}
            placeholder="Re-enter new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />

          <Button type="submit" size="lg" loading={submitting} className="w-full">
            <KeyRound size={16} /> Save New Password
          </Button>
        </form>
      ) : null}

      {step === 'done' ? (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-mintborder bg-tint text-brand">
            <CheckCircle2 size={26} />
          </div>
          <div>
            <h2 className="text-lg font-bold text-ink">Password Reset Complete</h2>
            <p className="mt-1 text-xs text-ink-secondary">
              Your new password is active. Sign in to continue to your salon workspace.
            </p>
          </div>
          <Button size="lg" onClick={() => navigate('/login')} className="w-full">
            Continue to Login
          </Button>
        </div>
      ) : null}

      <div className="border-t border-hairline pt-4 text-center">
        <Link to="/login" className="text-xs font-bold text-brand hover:underline">
          ← Back to Sign In
        </Link>
      </div>
    </div>
  );
}
