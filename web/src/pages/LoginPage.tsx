import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ApiError, apiPost } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import type { LoginResponse } from '../types';

/** Intended destination preserved by RequireAuth, as a path string. */
function intendedPath(state: unknown): string {
  if (typeof state === 'string' && state.startsWith('/')) {
    return state;
  }
  if (state !== null && typeof state === 'object' && 'pathname' in state) {
    const from = state as { pathname?: unknown; search?: unknown; hash?: unknown };
    if (typeof from.pathname === 'string' && from.pathname.startsWith('/')) {
      const search = typeof from.search === 'string' ? from.search : '';
      const hash = typeof from.hash === 'string' ? from.hash : '';
      return `${from.pathname}${search}${hash}`;
    }
  }
  return '/queue';
}

interface FieldErrors {
  phone?: string;
  password?: string;
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { refresh } = useAuth();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const phoneRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const formErrorRef = useRef<HTMLParagraphElement>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextErrors: FieldErrors = {};
    if (phone.trim() === '') {
      nextErrors.phone = 'Enter your phone number.';
    }
    if (password === '') {
      nextErrors.password = 'Enter your password.';
    }
    setErrors(nextErrors);
    setFormError(null);

    if (nextErrors.phone !== undefined || nextErrors.password !== undefined) {
      if (nextErrors.phone !== undefined) {
        phoneRef.current?.focus();
      } else {
        passwordRef.current?.focus();
      }
      return;
    }

    setIsSubmitting(true);
    try {
      await apiPost<LoginResponse>('/api/auth/login', {
        schoolId: import.meta.env.VITE_SCHOOL_ID ?? '1',
        phone: phone.trim(),
        password,
      });
      await refresh();
      const state = location.state as { from?: unknown } | null;
      navigate(intendedPath(state?.from), { replace: true });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setFormError('Invalid credentials');
      } else if (error instanceof ApiError) {
        setFormError(error.message);
      } else {
        setFormError('Sign-in failed. Please try again.');
      }
      requestAnimationFrame(() => formErrorRef.current?.focus());
    } finally {
      setIsSubmitting(false);
    }
  }

  const inputClasses = (hasError: boolean) =>
    `w-full border bg-white px-3 py-2.5 text-base text-stone-950 ${
      hasError ? 'border-red-700' : 'border-stone-400'
    } focus:outline-none focus:ring-2 focus:ring-emerald-700`;

  return (
    <section aria-labelledby="login-heading" className="mx-auto w-full max-w-sm">
      <h1 id="login-heading" className="text-xl font-bold text-stone-950">
        Sign in
      </h1>
      <p className="mt-1 text-sm text-stone-800">
        For school bursars. Use the phone number registered with the school.
      </p>

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
        {formError !== null && (
          <p
            ref={formErrorRef}
            tabIndex={-1}
            role="alert"
            className="border border-red-800 bg-red-50 px-3 py-2 text-sm font-semibold text-red-950 focus:outline-none focus:ring-2 focus:ring-red-700"
          >
            {formError}
          </p>
        )}

        <div>
          <label htmlFor="phone" className="block text-sm font-semibold text-stone-900">
            Phone number
          </label>
          <input
            ref={phoneRef}
            id="phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            aria-invalid={errors.phone !== undefined}
            aria-describedby={errors.phone !== undefined ? 'phone-error' : undefined}
            className={`${inputClasses(errors.phone !== undefined)} mt-1`}
          />
          {errors.phone !== undefined && (
            <p id="phone-error" className="mt-1 text-sm font-semibold text-red-800">
              {errors.phone}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="password" className="block text-sm font-semibold text-stone-900">
            Password
          </label>
          <input
            ref={passwordRef}
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={errors.password !== undefined}
            aria-describedby={errors.password !== undefined ? 'password-error' : undefined}
            className={`${inputClasses(errors.password !== undefined)} mt-1`}
          />
          {errors.password !== undefined && (
            <p id="password-error" className="mt-1 text-sm font-semibold text-red-800">
              {errors.password}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full bg-emerald-800 px-4 py-3 text-base font-bold text-white disabled:cursor-not-allowed disabled:bg-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-900 focus:ring-offset-2"
        >
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </section>
  );
}
