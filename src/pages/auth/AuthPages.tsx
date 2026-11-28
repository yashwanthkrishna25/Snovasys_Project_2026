import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Briefcase, Eye, EyeOff, Ticket } from 'lucide-react';
import { SeaturaLogo } from '@/components/branding/SeaturaLogo';
import { ErrorBanner } from '@/components/ui/UIPrimitives';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
} from '@/schemas/validation';
import {
  formatAuthError,
  loginWithEmail,
  loginWithGoogle,
  registerWithEmail,
  sendPasswordReset,
} from '@/services/auth/authService';
import { callCloudFunction, isEmulatorMode } from '@/services/firebase/config';

const DEMO_ACCOUNTS = [
  {
    label: 'Attendee',
    email: 'guest@seatura.demo',
    pass: 'GuestPass123!',
  },
  {
    label: 'Organizer',
    email: 'organizer@seatura.demo',
    pass: 'OrgPass123!',
  },
  {
    label: 'Admin (Yash)',
    email: 'Yash',
    pass: 'yash@1234',
  },
] as const;

type LoginForm = { email: string; password: string };
type RegisterForm = {
  displayName: string;
  email: string;
  password: string;
  confirmPassword: string;
};
type ForgotForm = { email: string };

const GoogleButton: React.FC<{ label: string; onClick: () => void; disabled?: boolean }> = ({
  label,
  onClick,
  disabled,
}) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className="btn-secondary w-full py-3 text-xs font-semibold"
  >
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
    <span>{label}</span>
  </button>
);

export const LoginPage: React.FC = () => {
  const { user, role } = useAuth();
  const { theme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleSignedIn, setGoogleSignedIn] = useState(false);

  const {
    register,
    setValue,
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
    // Always open Home directly after login so returning sessions never stall on /login
    if (googleSignedIn || typeof window !== 'undefined') {
      navigate('/', { replace: true });
    }
  }, [user, role, navigate, location.state, googleSignedIn]);

  const resolveLoginEmail = async (rawInput: string) => {
    const trimmed = rawInput.trim();
    if (trimmed.toLowerCase() === 'yash') {
      await callCloudFunction('ensureAdminAccount').catch(() => undefined);
      return 'yash@seatura.admin';
    }
    return trimmed;
  };

  const onSubmit = async (data: LoginForm) => {
    setServerError(null);
    setGoogleSignedIn(false);
    try {
      const targetEmail = await resolveLoginEmail(data.email);
      await loginWithEmail(targetEmail, data.password);
    } catch (err: unknown) {
      setServerError(formatAuthError(err, 'Unable to sign in.'));
    }
  };

  const handleQuickDemoLogin = async (email: string, password: string) => {
    setServerError(null);
    setGoogleSignedIn(false);
    setValue('email', email);
    setValue('password', password);
    try {
      const targetEmail = await resolveLoginEmail(email);
      await loginWithEmail(targetEmail, password);
    } catch (err: unknown) {
      setServerError(formatAuthError(err, 'Demo account sign-in failed. Run seed script or create an account.'));
    }
  };

  const handleGoogle = async () => {
    setServerError(null);
    setGoogleBusy(true);
    try {
      await loginWithGoogle('user');
      setGoogleSignedIn(true);
      navigate('/', { replace: true });
    } catch (err: unknown) {
      setServerError(
        formatAuthError(
          err,
          'Google sign-in failed. Ensure Google provider is enabled in Firebase Authentication.'
        )
      );
    } finally {
      setGoogleBusy(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[80vh] max-w-md flex-col justify-center px-4 py-10 pb-24">
      <div className="card-editorial p-7 sm:p-9">
        <div className="mb-6 flex justify-center">
          <SeaturaLogo variant="full" theme={theme} />
        </div>
        <h1 className="text-center font-serif text-2xl font-semibold text-moss dark:text-stone-100">
          Welcome Back
        </h1>
        <p className="mt-1 text-center text-xs text-stone-600 dark:text-stone-400">
          Sign in with email or pick a Google account to continue.
        </p>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
          {serverError && <ErrorBanner message={serverError} />}

          <div>
            <label
              htmlFor="login-email"
              className="block text-xs font-medium text-moss dark:text-stone-200"
            >
              Email or Username
            </label>
            <input
              id="login-email"
              type="text"
              autoComplete="username"
              {...register('email')}
              className="input-editorial mt-1.5"
              placeholder="you@example.com or Yash"
            />
            {errors.email && (
              <p className="mt-1 text-xs text-status-error">{errors.email.message}</p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="login-password"
                className="block text-xs font-medium text-moss dark:text-stone-200"
              >
                Password
              </label>
              <Link to="/forgot-password" className="text-xs font-medium text-coral hover:underline">
                Forgot password?
              </Link>
            </div>
            <div className="relative mt-1.5">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                {...register('password')}
                className="input-editorial pr-11"
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-500 hover:text-moss dark:hover:text-white"
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            {errors.password && (
              <p className="mt-1 text-xs text-status-error">{errors.password.message}</p>
            )}
          </div>

          <button type="submit" disabled={isSubmitting} className="btn-coral w-full py-3">
            {isSubmitting ? 'Signing in…' : 'Sign In'}
          </button>
        </form>

        <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-wider text-stone-500">
          <span className="h-px flex-1 bg-stone-200 dark:bg-moss-700" />
          <span>or</span>
          <span className="h-px flex-1 bg-stone-200 dark:bg-moss-700" />
        </div>

        <GoogleButton
          label={googleBusy ? 'Opening Google Accounts…' : 'Continue with Google'}
          onClick={handleGoogle}
          disabled={googleBusy}
        />

        {isEmulatorMode && (
          <div className="mt-5 rounded-2xl border border-stone-200 bg-stone-50 p-3.5 dark:border-moss-700 dark:bg-moss-900/70">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-300">
              Local Emulator Quick Sign-In
            </p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.label}
                  type="button"
                  onClick={() => handleQuickDemoLogin(acc.email, acc.pass)}
                  className="rounded-xl border border-stone-200 bg-white px-2.5 py-2 text-[11px] font-semibold text-moss transition-colors hover:border-coral hover:text-coral dark:border-moss-700 dark:bg-moss-950 dark:text-stone-100"
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <p className="mt-6 text-center text-xs text-stone-600 dark:text-stone-400">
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
  const { theme } = useTheme();
  const { refreshProfile } = useAuth();
  const [selectedRole, setSelectedRole] = useState<'user' | 'organizer'>('user');
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({ resolver: zodResolver(registerSchema) });

  const onSubmit = async (data: RegisterForm) => {
    setServerError(null);
    try {
      const profile = await registerWithEmail({
        displayName: data.displayName,
        email: data.email,
        password: data.password,
        requestedRole: selectedRole,
      });
      await refreshProfile();
      navigate(profile.role === 'organizer' ? '/organizer/dashboard' : '/dashboard', {
        replace: true,
      });
    } catch (err: unknown) {
      setServerError(formatAuthError(err, 'Registration failed.'));
    }
  };

  const handleGoogleSignup = async () => {
    setServerError(null);
    setGoogleBusy(true);
    try {
      const profile = await loginWithGoogle(selectedRole);
      await refreshProfile();
      navigate(profile.role === 'organizer' ? '/organizer/dashboard' : '/dashboard', {
        replace: true,
      });
    } catch (err: unknown) {
      setServerError(
        formatAuthError(
          err,
          'Google sign-up failed. Ensure Google provider is enabled in Firebase Authentication.'
        )
      );
    } finally {
      setGoogleBusy(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[80vh] max-w-md flex-col justify-center px-4 py-10 pb-24">
      <div className="card-editorial p-7 sm:p-9">
        <div className="mb-6 flex justify-center">
          <SeaturaLogo variant="full" theme={theme} />
        </div>
        <h1 className="text-center font-serif text-2xl font-semibold text-moss dark:text-stone-100">
          Create Your Account
        </h1>
        <p className="mt-1 text-center text-xs text-stone-600 dark:text-stone-400">
          Choose your account type to get started immediately.
        </p>

        {/* 2-Role Selector: Attendee (user) or Event Organizer (organizer) */}
        <div className="mt-5 grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Account role">
          <button
            type="button"
            onClick={() => setSelectedRole('user')}
            className={`flex flex-col items-start gap-1 rounded-2xl border p-3 text-left transition-all ${
              selectedRole === 'user'
                ? 'border-coral bg-coral-50 text-moss dark:bg-coral/15 dark:text-white'
                : 'border-stone-200 bg-stone-50 text-stone-600 hover:border-moss dark:border-moss-700 dark:bg-moss-900 dark:text-stone-300'
            }`}
          >
            <Ticket size={16} className="text-coral" />
            <span className="text-xs font-semibold">Attendee (User)</span>
            <span className="text-[10px] opacity-80">Discover &amp; reserve seats</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedRole('organizer')}
            className={`flex flex-col items-start gap-1 rounded-2xl border p-3 text-left transition-all ${
              selectedRole === 'organizer'
                ? 'border-coral bg-coral-50 text-moss dark:bg-coral/15 dark:text-white'
                : 'border-stone-200 bg-stone-50 text-stone-600 hover:border-moss dark:border-moss-700 dark:bg-moss-900 dark:text-stone-300'
            }`}
          >
            <Briefcase size={16} className="text-coral" />
            <span className="text-xs font-semibold">Organizer</span>
            <span className="text-[10px] opacity-80">Create &amp; manage events</span>
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4">
          {serverError && <ErrorBanner message={serverError} />}

          <div>
            <label
              htmlFor="reg-name"
              className="block text-xs font-medium text-moss dark:text-stone-200"
            >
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
            <label
              htmlFor="reg-email"
              className="block text-xs font-medium text-moss dark:text-stone-200"
            >
              Email Address
            </label>
            <input
              id="reg-email"
              type="email"
              {...register('email')}
              className="input-editorial mt-1.5"
              placeholder="you@example.com"
            />
            {errors.email && (
              <p className="mt-1 text-xs text-status-error">{errors.email.message}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="reg-pass"
              className="block text-xs font-medium text-moss dark:text-stone-200"
            >
              Password
            </label>
            <div className="relative mt-1.5">
              <input
                id="reg-pass"
                type={showPass ? 'text' : 'password'}
                {...register('password')}
                className="input-editorial pr-11"
                placeholder="Min 8 chars, 1 uppercase, 1 number"
              />
              <button
                type="button"
                onClick={() => setShowPass((p) => !p)}
                aria-label={showPass ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-500 hover:text-moss dark:hover:text-white"
              >
                {showPass ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            {errors.password && (
              <p className="mt-1 text-xs text-status-error">{errors.password.message}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="reg-confirm"
              className="block text-xs font-medium text-moss dark:text-stone-200"
            >
              Confirm Password
            </label>
            <div className="relative mt-1.5">
              <input
                id="reg-confirm"
                type={showConfirm ? 'text' : 'password'}
                {...register('confirmPassword')}
                className="input-editorial pr-11"
                placeholder="Repeat password"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((p) => !p)}
                aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-500 hover:text-moss dark:hover:text-white"
              >
                {showConfirm ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            {errors.confirmPassword && (
              <p className="mt-1 text-xs text-status-error">{errors.confirmPassword.message}</p>
            )}
          </div>

          <button type="submit" disabled={isSubmitting} className="btn-coral w-full py-3">
            {isSubmitting
              ? 'Creating account…'
              : `Create ${selectedRole === 'organizer' ? 'Organizer' : 'Attendee'} Account`}
          </button>
        </form>

        <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-wider text-stone-500">
          <span className="h-px flex-1 bg-stone-200 dark:bg-moss-700" />
          <span>or</span>
          <span className="h-px flex-1 bg-stone-200 dark:bg-moss-700" />
        </div>

        <GoogleButton
          label={
            googleBusy
              ? 'Opening Google Accounts…'
              : `Sign up with Google as ${selectedRole === 'organizer' ? 'Organizer' : 'User'}`
          }
          onClick={handleGoogleSignup}
          disabled={googleBusy}
        />

        <p className="mt-6 text-center text-xs text-stone-600 dark:text-stone-400">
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
      setServerError(formatAuthError(err, 'Unable to send reset email.'));
    }
  };

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-md flex-col justify-center px-4 py-12">
      <div className="card-editorial p-7 sm:p-9">
        <h1 className="font-serif text-2xl font-semibold text-moss dark:text-stone-100">
          Reset Your Password
        </h1>
        <p className="mt-1 text-xs text-stone-600 dark:text-stone-400">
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
              <label
                htmlFor="fp-email"
                className="block text-xs font-medium text-moss dark:text-stone-200"
              >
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
