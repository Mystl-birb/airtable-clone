'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { PasswordMeter } from './PasswordMeter';

// Step 2, "Create your profile": full name + password. Both are `required`, so the browser itself says
// "Please fill out this field" on an empty submit (Airtable does the same). Sending it to the API is lesson 14b.
export function SignupProfileStep({ email }: { email: string }) {
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // 14b: useMutation → POST /api/auth/signup with { email, name: fullName, password }
  }

  return (
    <form className="auth-profile" onSubmit={handleSubmit}>
      <h1 className="auth-title">Create your profile</h1>
      {/* Hidden copy of the email, so password managers save "email + password" together (Airtable has one too) */}
      <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />

      <div className="auth-profile__field">
        <div className="auth-profile__box">
          <label className="auth-label" htmlFor="fullName">
            <span className="auth-label__text">Full name</span>
          </label>
          <input
            id="fullName"
            className="auth-input"
            type="text"
            name="fullName"
            autoComplete="name"
            spellCheck={false}
            placeholder="First and last"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
        </div>
      </div>

      <div className="auth-profile__field">
        <label className="auth-label" htmlFor="password">
          <span className="auth-label__text">Password</span>
        </label>
        <div className="auth-profile__box">
          <input
            id="password"
            className="auth-input"
            type="password"
            name="password"
            autoComplete="new-password"
            placeholder="*****************"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
      </div>

      <button type="submit" className="auth-submit">
        <span className="auth-submit__label">Sign up</span>
      </button>

      <div className="auth-signing-as">
        Signing up as <strong>{email}</strong>.{' '}
        <Link href="/login" className="auth-not-you">
          Not you?
        </Link>
      </div>

      <PasswordMeter password={password} />
    </form>
  );
}