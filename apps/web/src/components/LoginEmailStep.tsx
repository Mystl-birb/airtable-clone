'use client';

import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { browserApi } from '../lib/api';
import { looksLikeEmail } from '../lib/email';

type Provider = { name: string; icon?: string; iconHeight?: number };

// Decorative until lesson 16 (Google). Same buttons as /signup, but airtable.com/login says "Apple ID".
const PROVIDERS: Provider[] = [
  { name: 'Single Sign On' },
  { name: 'Google', icon: '/auth/google.svg' },
  { name: 'Apple ID', icon: '/auth/apple.svg', iconHeight: 56 },
  { name: 'ChatGPT', icon: '/auth/chatgpt.svg' },
  { name: 'Claude', icon: '/auth/claude.svg' },
];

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

      <div className="login-providers">
        {PROVIDERS.map((provider) => (
          <button key={provider.name} type="button" className="auth-provider">
            <span className="auth-provider__inner">
              {provider.icon && (
                <span className="auth-provider__icon">
                  <img src={provider.icon} width={16} height={provider.iconHeight ?? 16} alt="" />
                </span>
              )}
              <p className="auth-provider__text">
                Continue with <strong>{provider.name}</strong>
              </p>
            </span>
          </button>
        ))}
      </div>
    </>
  );
}