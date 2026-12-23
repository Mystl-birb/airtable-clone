'use client';

import { contract } from '@airtable/contract';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { z } from 'zod';
import { browserApi } from '../lib/api';

type LoginBody = z.infer<typeof contract.auth.login.body>;

// Login step 2 (/login?email=…): password, then Sign in. PROVISIONAL look: airtable.com only shows this step
// for an email that has an account, so it's built from step 1's pieces until we measure it.
export function LoginPasswordStep({ email }: { email: string }) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null); // caught before sending

  const login = useMutation({
    mutationFn: async (body: LoginBody) => {
      const res = await browserApi.auth.login({ body });
      if (res.status === 200) return res.body;
      if (res.status === 401) throw new Error(res.body.message);
      throw new Error('Something went wrong. Please try again.');
    },
    onSuccess: () => {
      router.push('/'); // logged in (the home page with your bases is lesson 18)
      router.refresh(); // re-render server components, which can now read the cookie
    },
  });

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // The contract's own zod schema: the same rules the API checks
    const parsed = contract.auth.login.body.safeParse({ email, password });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0].message);
      return;
    }
    setFormError(null);
    login.mutate(parsed.data);
  }

  const error = formError ?? login.error?.message ?? null;

  return (
    <>
      <h1 className="login-title">Welcome to Airtable</h1>
      <form onSubmit={handleSubmit}>
        {/* Hidden copy of the email, so password managers know whose password this is */}
        <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
        <div className="login-field">
          <label className="login-label" htmlFor="passwordLogin">
            Password
            <span className="login-required" aria-hidden="true">
              *
            </span>
          </label>
          <input
            id="passwordLogin"
            className="auth-input"
            type="password"
            name="password"
            autoComplete="current-password" // "current" (log in) vs "new" (sign up): tells the password manager which
            aria-required="true"
            autoFocus
            maxLength={3000}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <button type="submit" className="auth-submit login-submit" disabled={login.isPending}>
          <span className="auth-submit__label">Sign in</span>
        </button>
      </form>
      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
      <p className="login-signing-as">
        Signing in as <strong>{email}</strong>.{' '}
        <Link href="/login" className="auth-not-you">
          Not you?
        </Link>
      </p>
    </>
  );
}