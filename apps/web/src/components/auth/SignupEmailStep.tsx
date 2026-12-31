'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { looksLikeEmail } from '@/lib/format/email';
import { AuthProviders } from './AuthProviders';


// Step 1, "Welcome to Airtable": a work email, then Continue. Continue moves to step 2 by putting the email in
// the URL (/signup?email=…#name_and_password, Airtable's own URL); the page reads it and shows the profile step.
export function SignupEmailStep() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const trimmed = email.trim();
  const ready = looksLikeEmail(trimmed); // worked out from state on every render: no extra state

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); // stop the browser's own form submit (a full page reload)
    if (!ready) return;
    router.push(`/signup?email=${encodeURIComponent(trimmed)}#name_and_password`);
  }

  return (
    <>
      <h1 className="auth-title">Welcome to Airtable</h1>
      <form className="auth-form" onSubmit={handleSubmit}>
        <div>
          <label className="auth-label" htmlFor="emailSignup">
            <span className="auth-label__text">Work email</span>
          </label>
          <input
            id="emailSignup"
            className="auth-input"
            type="email"
            name="email"
            autoComplete="email"
            placeholder="name@company.com"
            autoFocus // Airtable puts the cursor here when the page opens
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <button type="submit" className="auth-submit" disabled={!ready}>
          <span className="auth-submit__label">Continue</span>
        </button>
      </form>

      <div className="auth-or">
        <p className="auth-or__text">or</p>
      </div>

      <AuthProviders className="auth-providers" appleName="Apple" />

      <div className="auth-legal">
        By using Airtable, you agree to the{' '}
        <a className="auth-legal__link" href="#">
          Terms of Service
        </a>{' '}
        and{' '}
        <a className="auth-legal__link" href="#">
          Privacy Policy
        </a>
        .
        <p className="auth-legal__cookie">
          Manage your cookie preferences{' '}
          <button type="button" className="auth-legal__here">
            here
          </button>
        </p>
      </div>
    </>
  );
}