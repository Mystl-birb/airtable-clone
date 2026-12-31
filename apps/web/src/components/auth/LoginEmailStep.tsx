'use client';

import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { browserApi } from '@/lib/api';
import { looksLikeEmail } from '@/lib/format/email';
import { AuthProviders } from './AuthProviders';


// Login step 1: email, then Continue. Continue asks the API whether the email has an account:
// yes → /login?email=… (password step), no → sign-up step 2, exactly like airtable.com.
export function LoginEmailStep() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const trimmed = email.trim();
  const ready = looksLikeEmail(trimmed); // Continue stays disabled until the email looks like a@b.c

  const lookup = useMutation({
    mutationFn: async (value: string) => {
      const res = await browserApi.auth.loginLookup({ body: { email: value } });
      if (res.status !== 200) throw new Error('Something went wrong. Please try again.');
      return res.body.hasAccount;
    },
    // onSuccess gets (what mutationFn returned, what mutate() was called with)
    onSuccess: (hasAccount, value) => {
      const q = encodeURIComponent(value);
      router.push(hasAccount ? `/login?email=${q}` : `/signup?email=${q}#name_and_password`);
    },
  });

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!ready) return; // Enter with a bad email does nothing (same on airtable.com)
    lookup.mutate(trimmed);
  }

  return (
    <>
      <h1 className="login-title">Welcome to Airtable</h1>
      <form onSubmit={handleSubmit}>
        <div className="login-field">
          <label className="login-label" htmlFor="emailLogin">
            Email
            <span className="login-required" aria-hidden="true">
              *
            </span>
          </label>
          <input
            id="emailLogin"
            className="auth-input"
            type="email"
            name="email"
            autoComplete="username" // password managers pair this with the password on the next step
            placeholder="Email address"
            aria-required="true"
            autoFocus // airtable.com puts the cursor here too
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <button type="submit" className="auth-submit login-submit" disabled={!ready || lookup.isPending}>
          <span className="auth-submit__label">Continue</span>
        </button>
      </form>
      {lookup.isError && (
        <p className="auth-error" role="alert">
          {lookup.error.message}
        </p>
      )}

      <div className="login-or">
        <p>or</p>
      </div>

    <AuthProviders className="login-providers" appleName="Apple ID" />
    </>
  );
}