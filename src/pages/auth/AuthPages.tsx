import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { SeaturaLogo } from '@/components/branding/SeaturaLogo';
import { ErrorBanner } from '@/components/ui/UIPrimitives';
import { useAuth } from '@/contexts/AuthContext';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
} from '@/schemas/validation';
import {
  loginWithEmail,
  loginWithGoogle,
  registerWithEmail,
  sendPasswordReset,
} from '@/services/auth/authService';
import { isGoogleAuthEnabled } from '@/services/firebase/config';

type LoginForm = { email: string; password: string };
type RegisterForm = {
  displayName: string;
  email: string;
  password: string;
  confirmPassword: string;
};
type ForgotForm = { email: string };

export const LoginPage: React.FC = () => {
  const { user, role } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema) });

  useEffect(() => {
    if (!user) return;
    const from = (location.state as { from?: string } | null)?.from;
    if (from) {
      navigate(from, { replace: true });
      return;
    }
    const target =
      role === 'admin'
        ? '/admin/dashboard'
        : role === 'organizer'
          ? '/organizer/dashboard'
          : '/dashboard';
    navigate(target, { replace: true });
  }, [user, role, navigate, location.state]);

  const onSubmit = async (data: LoginForm) => {
    setServerError(null);
    try {
      await loginWithEmail(data.email, data.password);
    } catch (err: unknown) {
      setServerError(err instanceof Error ? err.message : 'Unable to sign in.');
    }
  };

  const handleGoogle = async () => {
    setServerError(null);
    try {
      await loginWithGoogle();
    } catch (err: unknown) {
      setServerError(err instanceof Error ? err.message : 'Google sign-in failed.');
    }
  };

  return (
    <div className="mx-auto flex min-h-[80vh] max-w-md flex-col justify-center px-4 py-12">
      <div className="card-editorial p-7 sm:p-9">
        <div className="mb-6 flex justify-center">
          <SeaturaLogo variant="full" theme="light" />
        </div>
        <h1 className="text-center font-serif text-2xl font-semibold text-moss">Welcome Back</h1>
        <p className="mt-1 text-center text-xs text-stone-600">
          Sign in to manage your holds, bookings, or events.
        </p>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
          {serverError && <ErrorBanner message={serverError} />}

          <div>
            <label htmlFor="login-email" className="block text-xs font-medium text-moss">
              Email Address
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              {...register('email')}
              className="input-editorial mt-1.5"
              placeholder="you@example.com"
            />
            {errors.email && <p className="mt-1 text-xs text-status-error">{errors.email.message}</p>}
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="login-password" className="block text-xs font-medium text-moss">
                Password
              </label>
              <Link to="/forgot-password" className="text-xs font-medium text-coral hover:underline">
                Forgot password?
              </Link>
            </div>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              {...register('password')}
              className="input-editorial mt-1.5"
              placeholder="••••••••"
            />
            {errors.password && (
              <p className="mt-1 text-xs text-status-error">{errors.password.message}</p>
            )}
          </div>

          <button type="submit" disabled={isSubmitting} className="btn-coral w-full py-3">
            {isSubmitting ? 'Signing in…' : 'Sign In'}
          </button>
        </form>

        {isGoogleAuthEnabled && (
          <button
            type="button"
            onClick={handleGoogle}
            className="btn-secondary mt-3 w-full py-3 text-xs"
          >
            Continue with Google
          </button>
        )}

        <p className="mt-6 text-center text-xs text-stone-600">
          New to SEATURA?{' '}
          <Link to="/register" className="font-semibold text-coral hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
};

export const RegisterPage: React.FC = () => {
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({ resolver: zodResolver(registerSchema) });

  const onSubmit = async (data: RegisterForm) => {
    setServerError(null);
    try {
      await registerWithEmail({
        displayName: data.displayName,
        email: data.email,
        password: data.password,
      });
      navigate('/dashboard', { replace: true });
    } catch (err: unknown) {
      setServerError(err instanceof Error ? err.message : 'Registration failed.');
    }
  };

  return (
    <div className="mx-auto flex min-h-[80vh] max-w-md flex-col justify-center px-4 py-12">
      <div className="card-editorial p-7 sm:p-9">
        <div className="mb-6 flex justify-center">
          <SeaturaLogo variant="full" theme="light" />
        </div>
        <h1 className="text-center font-serif text-2xl font-semibold text-moss">
          Create Your Account
        </h1>
        <p className="mt-1 text-center text-xs text-stone-600">
          Reserve seats in seconds with zero oversell guarantees.
        </p>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
          {serverError && <ErrorBanner message={serverError} />}

          <div>
            <label htmlFor="reg-name" className="block text-xs font-medium text-moss">
              Full Name
            </label>
            <input
              id="reg-name"
              type="text"
              {...register('displayName')}
              className="input-editorial mt-1.5"
              placeholder="Aarav Mehta"
            />
            {errors.displayName && (
              <p className="mt-1 text-xs text-status-error">{errors.displayName.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-xs font-medium text-moss">
              Email Address
            </label>
            <input
              id="reg-email"
              type="email"
              {...register('email')}
              className="input-editorial mt-1.5"
              placeholder="you@example.com"
            />
            {errors.email && <p className="mt-1 text-xs text-status-error">{errors.email.message}</p>}
          </div>

          <div>
            <label htmlFor="reg-pass" className="block text-xs font-medium text-moss">
              Password
            </label>
            <input
              id="reg-pass"
              type="password"
              {...register('password')}
              className="input-editorial mt-1.5"
              placeholder="Min 8 chars, 1 uppercase, 1 number"
            />
            {errors.password && (
              <p className="mt-1 text-xs text-status-error">{errors.password.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="reg-confirm" className="block text-xs font-medium text-moss">
              Confirm Password
            </label>
            <input
              id="reg-confirm"
              type="password"
              {...register('confirmPassword')}
              className="input-editorial mt-1.5"
              placeholder="Repeat password"
            />
            {errors.confirmPassword && (
              <p className="mt-1 text-xs text-status-error">{errors.confirmPassword.message}</p>
            )}
          </div>

          <button type="submit" disabled={isSubmitting} className="btn-coral w-full py-3">
            {isSubmitting ? 'Creating account…' : 'Create Account'}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-stone-600">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-coral hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
};

export const ForgotPasswordPage: React.FC = () => {
  const [sent, setSent] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotForm>({ resolver: zodResolver(forgotPasswordSchema) });

  const onSubmit = async (data: ForgotForm) => {
    setServerError(null);
    try {
      await sendPasswordReset(data.email);
      setSent(true);
    } catch (err: unknown) {
      setServerError(err instanceof Error ? err.message : 'Unable to send reset email.');
    }
  };

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-md flex-col justify-center px-4 py-12">
      <div className="card-editorial p-7 sm:p-9">
        <h1 className="font-serif text-2xl font-semibold text-moss">Reset Your Password</h1>
        <p className="mt-1 text-xs text-stone-600">
          Enter your registered email address to receive a password recovery link.
        </p>

        {sent ? (
          <div className="mt-6 rounded-2xl bg-status-success/10 p-4 text-sm text-status-success">
            Password reset link sent. Check your inbox and return to{' '}
            <Link to="/login" className="font-semibold underline">
              login
            </Link>
            .
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
            {serverError && <ErrorBanner message={serverError} />}
            <div>
              <label htmlFor="fp-email" className="block text-xs font-medium text-moss">
                Email Address
              </label>
              <input
                id="fp-email"
                type="email"
                {...register('email')}
                className="input-editorial mt-1.5"
                placeholder="you@example.com"
              />
              {errors.email && (
                <p className="mt-1 text-xs text-status-error">{errors.email.message}</p>
              )}
            </div>
            <button type="submit" disabled={isSubmitting} className="btn-coral w-full py-3">
              {isSubmitting ? 'Sending…' : 'Send Reset Link'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

