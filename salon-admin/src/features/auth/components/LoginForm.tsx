import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@/features/auth/hooks';
import { loginSchema, type LoginFormValues } from '@/features/auth/schemas';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';

export function LoginForm() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    mode: 'onBlur',
    defaultValues: {
      identifier: '',
      password: '',
    },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError('');
    try {
      const user = await login(values.identifier, values.password);
      showToast(`Welcome back, ${user.name}!`, 'success');
      navigate(`/admin/${user.salon!.slug}/desk`, { replace: true });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unable to sign in. Please verify your credentials.';
      setServerError(message);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      {serverError ? (
        <div
          role="alert"
          className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs font-semibold text-red-600 dark:text-red-400"
        >
          {serverError}
        </div>
      ) : null}

      <Input
        id="login-identifier"
        label="Owner Email *"
        type="email"
        inputMode="email"
        autoComplete="email"
        placeholder="owner@yoursalon.com"
        error={errors.identifier?.message}
        {...register('identifier')}
      />

      <Input
        id="login-password"
        label="Password *"
        type={showPassword ? 'text' : 'password'}
        autoComplete="current-password"
        placeholder="Enter your password"
        error={errors.password?.message}
        rightSlot={
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="p-1 text-ink-muted hover:text-ink"
          >
            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        }
        {...register('password')}
      />

      <div className="flex justify-end">
        <Link
          to="/forgot-password"
          className="text-xs font-bold text-brand hover:underline"
        >
          Forgot password?
        </Link>
      </div>

      <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
        Sign In to Salon Command <ArrowRight size={17} />
      </Button>
    </form>
  );
}
